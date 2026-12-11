package com.insurewise.ocr;

import com.insurewise.model.Agency;
import com.insurewise.model.Client;
import com.insurewise.model.Policy;
import com.insurewise.repo.AgencyRepository;
import com.insurewise.repo.ClientRepository;
import com.insurewise.repo.PolicyRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.util.*;

/**
 * Reads a policy copy (PDF / photo), extracts fields, maps the insurer to an Agency, and looks for an
 * existing client / policy it belongs to, returning a field-by-field diff for review. Never saves anything.
 */
@Service
public class PolicyReader {
    private static final Logger log = LoggerFactory.getLogger(PolicyReader.class);
    public static final String METHOD_GEMINI_PDF_TEXT = "GEMINI_PDF_TEXT";
    public static final String METHOD_GEMINI_PDF_IMAGE = "GEMINI_PDF_IMAGE";
    public static final String METHOD_GEMINI_IMAGE = "GEMINI_IMAGE";

    private final TextExtractor extractor;
    private final GeminiClient gemini;
    private final AgencyRepository agencies;
    private final ClientRepository clients;
    private final PolicyRepository policies;

    public PolicyReader(TextExtractor extractor, GeminiClient gemini, AgencyRepository agencies, ClientRepository clients, PolicyRepository policies) {
        this.extractor = extractor; this.gemini = gemini; this.agencies = agencies; this.clients = clients; this.policies = policies;
    }

    public Map<String, Object> read(MultipartFile file, Long userId) throws IOException {
        if (file == null || file.isEmpty()) throw new IllegalArgumentException("Choose a PDF or photo of the policy");
        long t0 = System.currentTimeMillis();
        byte[] bytes = file.getBytes();
        String fileName = file.getOriginalFilename();
        String contentType = file.getContentType();

        TextExtractor.Prepared prep = extractor.prepare(bytes, fileName, contentType);
        List<String> warnings = new ArrayList<>(prep.warnings());
        PolicyParser.Parsed parsed;
        String method;
        String rawText = prep.text() == null ? "" : prep.text();

        Extracted ai = tryGemini(prep, warnings);
        if (ai != null) {
            parsed = ai.parsed;
            method = ai.method;
            if (ai.rawText != null) rawText = ai.rawText;
        } else {
            TextExtractor.Result tr = extractor.extract(bytes, fileName, contentType);
            boolean ocr = tr.method() == TextExtractor.Method.OCR_IMAGE || tr.method() == TextExtractor.Method.OCR_PDF;
            parsed = PolicyParser.parse(tr.text(), ocr);
            method = tr.method().name();
            rawText = tr.text() == null ? "" : tr.text();
            warnings = new ArrayList<>(tr.warnings());
            if (!gemini.available()) warnings.add(0, "AI reader is not configured, so the basic reader was used. Please check every field.");
            else if (!containsAiFallback(warnings)) warnings.add(0, "AI reader was unavailable, so the basic reader was used. Please check every field.");
        }

        Map<String, PolicyParser.Field> fields = new LinkedHashMap<>(parsed.fields());

        Agency agency = mapAgency(parsed.insurer(), fields);
        if (agency != null) {
            double c = fields.containsKey("insurer") ? fields.get("insurer").confidence() : 0.9;
            fields.put("agencyId", new PolicyParser.Field(agency.id, c, "insurer name"));
        }

        if (rawText.replaceAll("\\s", "").length() < 40 && (prep.jpegs() == null || prep.jpegs().isEmpty()) && aiFailed(method))
            warnings.add("Very little text could be read. Try a sharper, well-lit photo or the original PDF.");
        if (fields.isEmpty()) {
            warnings.add("Very little text could be read. Try a sharper, well-lit photo or the original PDF.");
        }
        for (String k : List.of("fullName", "policyNumber", "agencyId", "expiryDate"))
            if (!fields.containsKey(k)) warnings.add("Couldn't find " + LABELS.getOrDefault(k, k) + ". Please fill it in.");

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("method", method);
        out.put("pages", prep.pages());
        out.put("millis", System.currentTimeMillis() - t0);
        out.put("fields", fields);
        out.put("members", parsed.members());
        out.put("warnings", warnings);
        out.put("match", match(fields, userId));
        out.put("text", rawText.length() > 20000 ? rawText.substring(0, 20000) : rawText);
        return out;
    }

    private record Extracted(PolicyParser.Parsed parsed, String method, String rawText) {}

    private Extracted tryGemini(TextExtractor.Prepared prep, List<String> warnings) {
        if (gemini == null || !gemini.available()) return null;
        try {
            com.fasterxml.jackson.databind.JsonNode json = gemini.extractFields(
                    prep.textSufficient() || (prep.text() != null && !prep.text().isBlank()) ? prep.text() : null,
                    prep.jpegs());
            PolicyParser.Parsed parsed = GeminiPolicyMapper.map(json);
            if (parsed.fields().isEmpty() && parsed.members().isEmpty()) {
                log.warn("Gemini returned no policy fields; falling back to the basic reader.");
                warnings.add("AI reader was unavailable, so the basic reader was used. Please check every field.");
                return null;
            }
            String method;
            if (prep.pdf() && prep.textSufficient()) method = METHOD_GEMINI_PDF_TEXT;
            else if (prep.pdf()) method = METHOD_GEMINI_PDF_IMAGE;
            else method = METHOD_GEMINI_IMAGE;
            return new Extracted(parsed, method, prep.text());
        } catch (Exception e) {
            log.warn("Gemini extraction failed, falling back to the basic reader: {}", GeminiClient.safeMessage(e));
            warnings.add("AI reader was unavailable, so the basic reader was used. Please check every field.");
            return null;
        }
    }

    private static boolean containsAiFallback(List<String> warnings) {
        return warnings.stream().anyMatch(w -> w != null && w.startsWith("AI reader"));
    }

    private static boolean aiFailed(String method) {
        return method == null || !method.startsWith("GEMINI");
    }

    /** Back-compat flat map used by the quick extract on the policy form. */
    public Map<String, Object> flat(MultipartFile file, Long userId) throws IOException {
        @SuppressWarnings("unchecked") Map<String, PolicyParser.Field> f = (Map<String, PolicyParser.Field>) read(file, userId).get("fields");
        Map<String, Object> m = new LinkedHashMap<>();
        f.forEach((k, v) -> m.put(k, v.value() instanceof BigDecimal b ? b.toPlainString() : v.value()));
        if (m.containsKey("insurer")) m.put("agencyName", m.get("insurer"));
        m.put("fieldsFound", f.size());
        return m;
    }

    Agency mapAgency(InsurerProfile p, Map<String, PolicyParser.Field> fields) {
        if (p == null) return null;
        List<Agency> all = agencies.findAll();
        for (Agency a : all) if (a.shortName != null && a.shortName.equalsIgnoreCase(p.shortName())) return a;
        for (Agency a : all) {
            String n = (a.name + " " + (a.shortName == null ? "" : a.shortName)).toLowerCase(Locale.ROOT);
            for (String alias : p.aliases()) if (n.contains(alias)) return a;
        }
        return null;
    }

    static final Map<String, String> LABELS = Map.ofEntries(
            Map.entry("fullName", "the insured's name"), Map.entry("policyNumber", "the policy number"), Map.entry("agencyId", "the insurer"),
            Map.entry("expiryDate", "the expiry date"), Map.entry("mobile", "Mobile"), Map.entry("email", "Email"), Map.entry("dob", "Date of birth"),
            Map.entry("address", "Address"), Map.entry("productName", "Policy name"), Map.entry("policyType", "Category"),
            Map.entry("sumInsured", "Sum insured"), Map.entry("premium", "Premium"), Map.entry("startDate", "Start date"),
            Map.entry("membersCovered", "Members covered"), Map.entry("vehicleNumber", "Vehicle number"));

    // ------------------------------------------------------------ matching
    Map<String, Object> match(Map<String, PolicyParser.Field> f, Long userId) {
        String pn = str(f, "policyNumber");
        String mobile = str(f, "mobile");
        String name = str(f, "fullName");
        Client client = null; Policy policy = null; String by = null; double conf = 0;
        if (pn != null) {
            String key = norm(pn);
            for (Policy p : policies.findByUserId(userId)) if (p.policyNumber != null && norm(p.policyNumber).equals(key)) { policy = p; client = p.client; by = "policy number"; conf = 0.99; break; }
        }
        List<Client> mine = clients.findByUserId(userId);
        if (client == null && mobile != null) {
            String d = last10(mobile);
            for (Client c : mine) if (c.mobile != null && last10(c.mobile).equals(d)) { client = c; by = "mobile number"; conf = 0.9; break; }
        }
        if (client == null && name != null) {
            double best = 0; Client bc = null;
            for (Client c : mine) { double s = similarity(name, c.fullName); if (s > best) { best = s; bc = c; } }
            if (bc != null && best >= 0.75) { client = bc; by = "name"; conf = Math.round(best * 0.85 * 100) / 100.0; }
        }
        if (client == null) return null;
        if (policy == null) {
            // same insurer + same category on this client = likely the same policy (renewal copy)
            Object agencyId = f.containsKey("agencyId") ? f.get("agencyId").value() : null;
            String type = str(f, "policyType");
            for (Policy p : client.policies)
                if (agencyId != null && p.agency.id.equals(agencyId) && type != null && p.policyType.name().equals(type)) { policy = p; break; }
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("clientId", client.id);
        m.put("clientName", client.fullName);
        m.put("matchedBy", by);
        m.put("confidence", conf);
        m.put("policyId", policy == null ? null : policy.id);
        m.put("policyName", policy == null ? null : (policy.productName != null ? policy.productName : policy.policyType.name()));
        List<Map<String, Object>> diff = new ArrayList<>();
        addDiff(diff, "CLIENT", "fullName", client.fullName, f);
        addDiff(diff, "CLIENT", "mobile", client.mobile, f);
        addDiff(diff, "CLIENT", "email", client.email, f);
        addDiff(diff, "CLIENT", "dob", client.dob == null ? null : client.dob.toString(), f);
        addDiff(diff, "CLIENT", "address", client.address, f);
        if (policy != null) {
            addDiff(diff, "POLICY", "policyNumber", policy.policyNumber, f);
            addDiff(diff, "POLICY", "agencyId", policy.agency.id, f);
            addDiff(diff, "POLICY", "productName", policy.productName, f);
            addDiff(diff, "POLICY", "policyType", policy.policyType.name(), f);
            addDiff(diff, "POLICY", "sumInsured", policy.sumInsured, f);
            addDiff(diff, "POLICY", "premium", policy.premium, f);
            addDiff(diff, "POLICY", "startDate", policy.startDate == null ? null : policy.startDate.toString(), f);
            addDiff(diff, "POLICY", "expiryDate", policy.expiryDate == null ? null : policy.expiryDate.toString(), f);
            addDiff(diff, "POLICY", "membersCovered", policy.membersCovered, f);
        }
        m.put("diff", diff);
        return m;
    }

    static void addDiff(List<Map<String, Object>> diff, String target, String field, Object current, Map<String, PolicyParser.Field> f) {
        PolicyParser.Field e = f.get(field);
        if (e == null || e.value() == null) return;
        if (same(current, e.value(), field)) return;
        Map<String, Object> d = new LinkedHashMap<>();
        d.put("target", target);
        d.put("field", field);
        d.put("label", LABELS.getOrDefault(field, field));
        d.put("current", current instanceof BigDecimal b ? b.toPlainString() : current);
        d.put("extracted", e.value() instanceof BigDecimal b ? b.toPlainString() : e.value());
        d.put("confidence", e.confidence());
        diff.add(d);
    }

    static boolean same(Object cur, Object ext, String field) {
        if (cur == null) return false;
        if (cur instanceof BigDecimal a && ext instanceof BigDecimal b) return a.compareTo(b) == 0;
        String a = String.valueOf(cur), b = String.valueOf(ext);
        if (field.equals("mobile")) return last10(a).equals(last10(b));
        if (field.equals("policyNumber")) return norm(a).equals(norm(b));
        return a.trim().equalsIgnoreCase(b.trim()) || a.replaceAll("[^a-z0-9]", "").equalsIgnoreCase(b.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", ""));
    }

    static String str(Map<String, PolicyParser.Field> f, String k) { return f.containsKey(k) && f.get(k).value() != null ? String.valueOf(f.get(k).value()) : null; }
    static String norm(String s) { return s.toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", ""); }
    static String last10(String s) { String d = s.replaceAll("\\D", ""); return d.length() > 10 ? d.substring(d.length() - 10) : d; }

    /** Token overlap + edit-distance blend, 0..1 */
    static double similarity(String a, String b) {
        Set<String> ta = new HashSet<>(Arrays.asList(a.toLowerCase(Locale.ROOT).replaceAll("[^a-z ]", "").split("\\s+")));
        Set<String> tb = new HashSet<>(Arrays.asList(b.toLowerCase(Locale.ROOT).replaceAll("[^a-z ]", "").split("\\s+")));
        Set<String> inter = new HashSet<>(ta); inter.retainAll(tb);
        Set<String> union = new HashSet<>(ta); union.addAll(tb);
        double jac = union.isEmpty() ? 0 : (double) inter.size() / union.size();
        String x = a.toLowerCase(Locale.ROOT).replaceAll("[^a-z]", ""), y = b.toLowerCase(Locale.ROOT).replaceAll("[^a-z]", "");
        int[][] dp = new int[x.length() + 1][y.length() + 1];
        for (int i = 0; i <= x.length(); i++) dp[i][0] = i;
        for (int j = 0; j <= y.length(); j++) dp[0][j] = j;
        for (int i = 1; i <= x.length(); i++) for (int j = 1; j <= y.length(); j++)
            dp[i][j] = Math.min(Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1), dp[i - 1][j - 1] + (x.charAt(i - 1) == y.charAt(j - 1) ? 0 : 1));
        double lev = 1 - (double) dp[x.length()][y.length()] / Math.max(1, Math.max(x.length(), y.length()));
        return Math.max(jac, lev);
    }
}
