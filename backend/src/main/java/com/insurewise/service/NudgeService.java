package com.insurewise.service;

import com.insurewise.messaging.MessagingProvider;
import com.insurewise.model.*;
import com.insurewise.repo.NudgeRepository;
import com.insurewise.repo.PolicyRepository;
import com.insurewise.repo.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.NumberFormat;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Builds renewal nudge messages from the agent's template and logs each nudge.
 *
 * Placeholders: {clientName} {clientFirstName} {product} {policyType} {insurer} {policyNumber}
 * {premium} {sumInsured} {dueDate} {daysLeft} {agentName} {agentPhone}.
 * Text inside [[ ... ]] is dropped when any placeholder inside it is empty, so optional bits
 * like the premium disappear cleanly when unknown.
 */
@Service
public class NudgeService {
    public static final String DEFAULT_TEMPLATE =
            "Hi {clientFirstName}, your {product} policy with {insurer}[[ (No. {policyNumber})]] is due for renewal on {dueDate}."
            + "[[ Renewal premium: {premium}.]] Shall I go ahead and renew it for you? – {agentName}[[, {agentPhone}]]";
    public static final List<String> PLACEHOLDERS = List.of("clientName", "clientFirstName", "product", "policyType", "insurer",
            "policyNumber", "premium", "sumInsured", "dueDate", "daysLeft", "agentName", "agentPhone");

    private static final Pattern OPTIONAL = Pattern.compile("\\[\\[(.*?)]]", Pattern.DOTALL);
    private static final Pattern VAR = Pattern.compile("\\{(\\w+)}");
    private static final DateTimeFormatter DMY = DateTimeFormatter.ofPattern("dd MMM yyyy", Locale.ENGLISH);

    private final SettingsService settings;
    private final UserRepository users;
    private final NudgeRepository nudges;
    private final PolicyRepository policies;
    private final Map<String, MessagingProvider> providers = new HashMap<>();
    private final String providerName;

    public NudgeService(SettingsService settings, UserRepository users, NudgeRepository nudges, PolicyRepository policies,
                        List<MessagingProvider> providers, @Value("${app.messaging.provider:none}") String providerName) {
        this.settings = settings; this.users = users; this.nudges = nudges; this.policies = policies;
        providers.forEach(p -> this.providers.put(p.name(), p));
        this.providerName = providerName == null ? "none" : providerName.trim().toLowerCase(Locale.ROOT);
    }

    public Optional<MessagingProvider> provider() { return Optional.ofNullable(providers.get(providerName)); }

    public String template(Long userId) {
        String t = settings.get(userId).nudgeTemplate;
        return t == null || t.isBlank() ? DEFAULT_TEMPLATE : t;
    }

    public static Map<String, String> values(Policy p, User agent) {
        Map<String, String> v = new HashMap<>();
        String name = p.client.fullName.trim();
        v.put("clientName", name);
        v.put("clientFirstName", name.split("\\s+")[0]);
        v.put("product", p.productName != null && !p.productName.isBlank() ? p.productName : label(p.policyType));
        v.put("policyType", label(p.policyType));
        v.put("insurer", p.agency.shortName != null ? p.agency.shortName : p.agency.name);
        v.put("policyNumber", nz(p.policyNumber));
        v.put("premium", p.premium == null ? "" : money(p.premium.doubleValue()));
        v.put("sumInsured", p.sumInsured == null ? "" : money(p.sumInsured.doubleValue()));
        v.put("dueDate", p.expiryDate == null ? "" : DMY.format(p.expiryDate));
        v.put("daysLeft", p.expiryDate == null ? "" : String.valueOf(java.time.temporal.ChronoUnit.DAYS.between(LocalDate.now(), p.expiryDate)));
        v.put("agentName", agent == null ? "" : nz(agent.fullName));
        v.put("agentPhone", agent == null || agent.mobile == null ? "" : formatPhone(agent.mobile));
        return v;
    }

    /** Pure template rendering (unit-tested). */
    public static String render(String template, Map<String, String> values) {
        Matcher m = OPTIONAL.matcher(template);
        StringBuilder sb = new StringBuilder();
        while (m.find()) {
            String inner = m.group(1);
            boolean empty = false;
            Matcher vm = VAR.matcher(inner);
            while (vm.find()) if (nz(values.get(vm.group(1))).isBlank()) empty = true;
            m.appendReplacement(sb, Matcher.quoteReplacement(empty ? "" : inner));
        }
        m.appendTail(sb);
        Matcher vm = VAR.matcher(sb.toString());
        StringBuilder out = new StringBuilder();
        while (vm.find()) {
            String key = vm.group(1);
            String val = values.containsKey(key) ? nz(values.get(key)) : vm.group(0);
            vm.appendReplacement(out, Matcher.quoteReplacement(val));
        }
        vm.appendTail(out);
        return out.toString().replaceAll("[ \\t]{2,}", " ").replaceAll(" ([.,])", "$1").trim();
    }

    public Map<String, Object> preview(Policy p, Long userId) {
        User agent = users.findById(userId).orElse(null);
        String message = render(template(userId), values(p, agent));
        return links(p, message);
    }

    public Map<String, Object> links(Policy p, String message) {
        String digits = p.client.mobile == null ? "" : p.client.mobile.replaceAll("\\D", "");
        String intl = digits.length() == 10 ? "91" + digits : digits;
        String enc = URLEncoder.encode(message, StandardCharsets.UTF_8).replace("+", "%20");
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("message", message);
        m.put("phone", digits.isEmpty() ? null : "+" + intl);
        m.put("whatsappUrl", digits.isEmpty() ? null : "https://wa.me/" + intl + "?text=" + enc);
        m.put("smsUrl", digits.isEmpty() ? null : "sms:+" + intl + "?body=" + enc);
        m.put("lastNudgedAt", p.lastNudgedAt);
        m.put("lastNudgeChannel", p.lastNudgeChannel);
        m.put("nudgeCount", p.nudgeCount);
        m.put("providerEnabled", provider().isPresent());
        m.put("providerName", provider().map(MessagingProvider::name).orElse(null));
        m.put("history", nudges.findByPolicyIdOrderBySentAtDesc(p.id).stream().limit(10).toList());
        return m;
    }

    /** Record a nudge. For channel API, sends through the configured provider. */
    public Nudge log(Policy p, Long userId, String channel, String message) {
        String ch = channel == null ? "WHATSAPP" : channel.toUpperCase(Locale.ROOT);
        if (!Set.of("WHATSAPP", "SMS", "API").contains(ch)) throw new IllegalArgumentException("channel must be WHATSAPP, SMS or API");
        String msg = message == null || message.isBlank() ? (String) preview(p, userId).get("message") : message;
        Nudge n = new Nudge();
        n.userId = userId; n.policyId = p.id; n.clientId = p.client.id; n.channel = ch; n.message = msg; n.status = "OPENED";
        if (ch.equals("API")) {
            MessagingProvider prov = provider().orElseThrow(() -> new IllegalArgumentException("No messaging provider is enabled (app.messaging.provider)"));
            String digits = p.client.mobile == null ? "" : p.client.mobile.replaceAll("\\D", "");
            if (digits.isEmpty()) throw new IllegalArgumentException("Client has no mobile number");
            var r = prov.send("+" + (digits.length() == 10 ? "91" + digits : digits), msg);
            n.status = r.ok() ? "SENT" : "FAILED";
            if (!r.ok()) { nudges.save(n); throw new IllegalArgumentException("Provider error: " + r.error()); }
        }
        nudges.save(n);
        p.lastNudgedAt = n.sentAt;
        p.lastNudgeChannel = ch;
        p.nudgeCount++;
        policies.save(p);
        return n;
    }

    static String label(PolicyType t) {
        return switch (t) {
            case HEALTH_TOP_UP -> "Health Top-up"; case PA -> "Personal Accident";
            default -> t.name().charAt(0) + t.name().substring(1).toLowerCase(Locale.ROOT);
        };
    }

    static String money(double v) {
        NumberFormat f = NumberFormat.getNumberInstance(new Locale("en", "IN"));
        f.setMaximumFractionDigits(0);
        return "₹" + f.format(v);
    }

    static String formatPhone(String m) {
        String d = m.replaceAll("\\D", "");
        return d.length() == 10 ? d.substring(0, 5) + " " + d.substring(5) : m;
    }

    private static String nz(String s) { return s == null ? "" : s; }
}
