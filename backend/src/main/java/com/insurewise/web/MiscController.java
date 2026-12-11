package com.insurewise.web;

import com.insurewise.model.Agency;
import com.insurewise.model.Feedback;
import com.insurewise.model.Policy;
import com.insurewise.repo.*;
import com.insurewise.security.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api")
public class MiscController {
    private final FeedbackRepository feedback;
    private final ClientRepository clients;
    private final AgencyRepository agencies;
    private final PolicyRepository policies;
    private final String version;

    public MiscController(FeedbackRepository feedback, ClientRepository clients, AgencyRepository agencies,
                          PolicyRepository policies, @Value("${app.version}") String version) {
        this.feedback = feedback; this.clients = clients; this.agencies = agencies; this.policies = policies;
        this.version = version;
    }

    @GetMapping("/health")
    public Map<String, Object> health() { return Map.of("status", "UP", "time", Instant.now().toString(), "version", version); }

    @GetMapping("/app/version")
    public Map<String, Object> version() { return Map.of("version", version); }

    public record FeedbackBody(@Min(1) @Max(5) int rating, String comment) {}

    @PostMapping("/feedback")
    public Map<String, Object> feedback(@RequestBody @Valid FeedbackBody b) {
        Feedback f = new Feedback();
        f.userId = CurrentUser.id(); f.rating = b.rating(); f.comment = b.comment();
        feedback.save(f);
        return Map.of("ok", true, "id", f.id);
    }

    @GetMapping("/search")
    public Map<String, Object> search(@RequestParam String q) {
        Long uid = CurrentUser.id();
        String s = q.trim().toLowerCase(Locale.ROOT);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("clients", clients.findByUserId(uid).stream().filter(c -> ClientController.matches(c, s)).limit(20).toList());
        m.put("agencies", agencies.findAll().stream().filter(a -> a.name.toLowerCase(Locale.ROOT).contains(s)).toList());
        m.put("policies", policies.findByUserId(uid).stream()
                .filter(p -> p.policyNumber != null && p.policyNumber.toLowerCase(Locale.ROOT).contains(s)).limit(20).toList());
        return m;
    }
}
