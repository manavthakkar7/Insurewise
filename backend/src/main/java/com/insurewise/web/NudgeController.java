package com.insurewise.web;

import com.insurewise.model.Nudge;
import com.insurewise.model.Policy;
import com.insurewise.repo.NudgeRepository;
import com.insurewise.repo.PolicyRepository;
import com.insurewise.security.CurrentUser;
import com.insurewise.service.NudgeService;
import com.insurewise.service.SettingsService;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class NudgeController {
    private final PolicyRepository policies;
    private final NudgeService nudgeService;
    private final NudgeRepository nudges;
    private final SettingsService settings;
    @org.springframework.beans.factory.annotation.Autowired private com.insurewise.repo.UserRepository users;

    public NudgeController(PolicyRepository policies, NudgeService nudgeService, NudgeRepository nudges, SettingsService settings) {
        this.policies = policies; this.nudgeService = nudgeService; this.nudges = nudges; this.settings = settings;
    }

    private Policy find(Long id) {
        return policies.findByIdAndUserId(id, CurrentUser.id()).orElseThrow(() -> ApiErrors.notFound("Policy"));
    }

    /** Rendered message + wa.me / sms: deep links + last-nudged info. */
    @GetMapping("/policies/{id}/nudge")
    public Map<String, Object> preview(@PathVariable Long id) { return nudgeService.preview(find(id), CurrentUser.id()); }

    public record NudgeBody(String channel, String message) {}

    /** Log a nudge (WHATSAPP / SMS after the deep link opens), or send via provider (API). */
    @PostMapping("/policies/{id}/nudges")
    @Transactional
    public Nudge log(@PathVariable Long id, @RequestBody NudgeBody b) {
        return nudgeService.log(find(id), CurrentUser.id(), b.channel(), b.message());
    }

    @GetMapping("/nudges")
    public List<Nudge> recent() { return nudges.findByUserIdOrderBySentAtDesc(CurrentUser.id()).stream().limit(200).toList(); }

    @GetMapping("/nudge-template")
    public Map<String, Object> template() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("template", nudgeService.template(CurrentUser.id()));
        m.put("defaultTemplate", NudgeService.DEFAULT_TEMPLATE);
        m.put("placeholders", NudgeService.PLACEHOLDERS);
        m.put("providerEnabled", nudgeService.provider().isPresent());
        return m;
    }

    public record TemplateBody(String template) {}

    /** Render a draft template against the agent's next renewal (or a sample) for the live preview. */
    @PostMapping("/nudge-template/preview")
    public Map<String, Object> previewTemplate(@RequestBody TemplateBody b) {
        Long uid = CurrentUser.id();
        String t = b.template() == null || b.template().isBlank() ? NudgeService.DEFAULT_TEMPLATE : b.template();
        var today = java.time.LocalDate.now();
        Policy p = policies.findByUserId(uid).stream().filter(x -> x.expiryDate != null && !x.expiryDate.isBefore(today))
                .min(java.util.Comparator.comparing((Policy x) -> x.expiryDate)).orElse(null);
        Map<String, String> vals;
        if (p != null) vals = NudgeService.values(p, users.findById(uid).orElse(null));
        else {
            vals = new java.util.HashMap<>();
            vals.put("clientName", "Priya Sharma"); vals.put("clientFirstName", "Priya"); vals.put("product", "Health Plus");
            vals.put("policyType", "Health"); vals.put("insurer", "Care Health"); vals.put("policyNumber", "CS-12345678");
            vals.put("premium", "₹18,500"); vals.put("sumInsured", "₹10,00,000"); vals.put("dueDate", "15 Jan 2027"); vals.put("daysLeft", "12");
            vals.put("agentName", "Your name"); vals.put("agentPhone", "98200 00000");
        }
        return Map.of("message", NudgeService.render(t, vals), "sampleClient", vals.get("clientName"));
    }

    @PutMapping("/nudge-template")
    public Map<String, Object> saveTemplate(@RequestBody TemplateBody b) {
        var s = settings.get(CurrentUser.id());
        String t = b.template() == null ? null : b.template().trim();
        if (t != null && t.length() > 1500) throw new IllegalArgumentException("Template is too long (max 1500 characters)");
        s.nudgeTemplate = t == null || t.isEmpty() || t.equals(NudgeService.DEFAULT_TEMPLATE) ? null : t;
        settings.save(s);
        return template();
    }
}
