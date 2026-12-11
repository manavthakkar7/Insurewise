package com.insurewise.web;

import com.insurewise.model.*;
import com.insurewise.repo.*;
import com.insurewise.security.CurrentUser;
import com.insurewise.service.*;
import jakarta.validation.Valid;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api")
public class PolicyController {
    private final PolicyRepository policies;
    private final ClientRepository clients;
    private final ClientController clientController;
    private final PolicyViews views;
    private final StorageService storage;
    private final com.insurewise.ocr.PolicyReader extractor;
    private final NotificationJob job;
    private final SettingsService settings;
    @org.springframework.beans.factory.annotation.Autowired
    private com.insurewise.repo.PolicyRenewalRepository renewals;

    public PolicyController(PolicyRepository policies, ClientRepository clients, ClientController clientController,
                            PolicyViews views, StorageService storage, com.insurewise.ocr.PolicyReader extractor, NotificationJob job,
                            SettingsService settings) {
        this.policies = policies; this.clients = clients; this.clientController = clientController; this.views = views;
        this.storage = storage; this.extractor = extractor; this.job = job; this.settings = settings;
    }

    @GetMapping("/clients/{clientId}/policies")
    public List<Policy> forClient(@PathVariable Long clientId) {
        Long uid = CurrentUser.id();
        Client c = clients.findByIdAndUserId(clientId, uid).orElseThrow(() -> ApiErrors.notFound("Client"));
        return views.decorate(new ArrayList<>(c.policies), uid);
    }

    @PostMapping("/clients/{clientId}/policies")
    @Transactional
    public Policy add(@PathVariable Long clientId, @RequestBody @Valid ClientController.PolicyBody b) {
        Long uid = CurrentUser.id();
        Client c = clients.findByIdAndUserId(clientId, uid).orElseThrow(() -> ApiErrors.notFound("Client"));
        Policy p = policies.save(clientController.newPolicy(uid, c, b));
        c.policies.add(p);
        job.runRenewalsFor(uid);
        return views.decorate(p, uid);
    }

    @GetMapping("/policies/{id}")
    public Policy get(@PathVariable Long id) {
        Long uid = CurrentUser.id();
        return views.decorate(policies.findByIdAndUserId(id, uid).orElseThrow(() -> ApiErrors.notFound("Policy")), uid);
    }

    @PutMapping("/policies/{id}")
    @Transactional
    public Policy update(@PathVariable Long id, @RequestBody @Valid ClientController.PolicyBody b) {
        Long uid = CurrentUser.id();
        Policy p = policies.findByIdAndUserId(id, uid).orElseThrow(() -> ApiErrors.notFound("Policy"));
        clientController.applyPolicy(p, b);
        p.awaitingDetails = false;
        policies.save(p);
        job.runRenewalsFor(uid);
        return views.decorate(p, uid);
    }

    @DeleteMapping("/policies/{id}")
    @Transactional
    public Map<String, Object> delete(@PathVariable Long id) {
        Policy p = policies.findByIdAndUserId(id, CurrentUser.id()).orElseThrow(() -> ApiErrors.notFound("Policy"));
        storage.delete(p.documentPath);
        p.client.policies.remove(p);
        policies.delete(p);
        return Map.of("deleted", true);
    }

    public record RenewBody(LocalDate newExpiryDate) {}
    public record RenewResult(Policy previous, Policy next) {}

    /**
     * Mark a policy renewed: keeps the current term's dates, records history, and creates an empty
     * next-year policy (year pill) for the agent to upload or type in.
     */
    @PostMapping("/policies/{id}/renew")
    @Transactional
    public RenewResult renew(@PathVariable Long id, @RequestBody(required = false) RenewBody b) {
        Long uid = CurrentUser.id();
        Policy p = policies.findByIdAndUserId(id, uid).orElseThrow(() -> ApiErrors.notFound("Policy"));
        if (p.awaitingDetails) throw ApiErrors.badRequest("This policy is still waiting for details");
        if (p.successorPolicyId != null) {
            Policy existing = policies.findByIdAndUserId(p.successorPolicyId, uid)
                    .orElseThrow(() -> ApiErrors.notFound("Renewed policy"));
            return new RenewResult(views.decorate(p, uid), views.decorate(existing, uid));
        }
        LocalDate base = p.expiryDate == null ? LocalDate.now() : p.expiryDate;
        com.insurewise.model.PolicyRenewal h = new com.insurewise.model.PolicyRenewal();
        h.userId = uid; h.policyId = p.id; h.clientId = p.client.id; h.agencyId = p.agency.id; h.policyType = p.policyType.name();
        h.previousExpiry = p.expiryDate; h.renewedOn = LocalDate.now(); h.premium = p.premium;
        h.newExpiry = b != null && b.newExpiryDate() != null ? b.newExpiryDate() : base.plusYears(1);
        p.renewedOn = LocalDate.now();
        p.lapsed = false;

        Policy next = new Policy();
        next.userId = uid;
        next.client = p.client;
        next.agency = p.agency;
        next.policyType = p.policyType;
        next.productName = p.productName;
        next.awaitingDetails = true;
        next.termYear = (p.termYear != null ? p.termYear : base.getYear()) + 1;
        next.renewedFromId = p.id;
        if (b != null && b.newExpiryDate() != null) {
            next.expiryDate = b.newExpiryDate();
            next.startDate = p.expiryDate != null ? p.expiryDate.plusDays(1) : b.newExpiryDate().minusYears(1).plusDays(1);
        }
        next = policies.save(next);
        p.successorPolicyId = next.id;
        policies.save(p);
        if (p.client.policies != null) p.client.policies.add(next);
        renewals.save(h);
        job.runRenewalsFor(uid);
        return new RenewResult(views.decorate(p, uid), views.decorate(next, uid));
    }

    /** Mark a policy lapsed: the client stays, the policy remains in history, but it leaves renewals. */
    @PostMapping("/policies/{id}/lapse")
    @Transactional
    public Policy lapse(@PathVariable Long id) {
        Long uid = CurrentUser.id();
        Policy p = policies.findByIdAndUserId(id, uid).orElseThrow(() -> ApiErrors.notFound("Policy"));
        if (p.awaitingDetails) throw ApiErrors.badRequest("This policy is still waiting for details");
        p.lapsed = true;
        policies.save(p);
        job.runRenewalsFor(uid);
        return views.decorate(p, uid);
    }

    @PostMapping(value = "/policies/{id}/document", consumes = "multipart/form-data")
    @Transactional
    public Policy upload(@PathVariable Long id, @RequestParam("file") MultipartFile file) {
        Long uid = CurrentUser.id();
        Policy p = policies.findByIdAndUserId(id, uid).orElseThrow(() -> ApiErrors.notFound("Policy"));
        storage.delete(p.documentPath);
        p.documentPath = storage.save("policies", file);
        p.documentName = file.getOriginalFilename();
        p.documentContentType = file.getContentType();
        policies.save(p);
        return views.decorate(p, uid);
    }

    @GetMapping("/policies/{id}/document")
    public ResponseEntity<FileSystemResource> download(@PathVariable Long id) {
        Policy p = policies.findByIdAndUserId(id, CurrentUser.id()).orElseThrow(() -> ApiErrors.notFound("Policy"));
        if (p.documentPath == null) throw ApiErrors.notFound("Policy document");
        return storage.download(p.documentPath, p.documentName, p.documentContentType);
    }

    @PostMapping(value = "/policies/extract", consumes = "multipart/form-data")
    public Map<String, Object> extract(@RequestParam("file") MultipartFile file) throws IOException {
        return extractor.flat(file, CurrentUser.id());
    }

    /**
     * bucket = TODAY | D7 | LEAD (agent's renewalLeadDays) | EXPIRED | LAPSED | RENEWED | ALL.
     * EXPIRED only holds policies that expired within app.renewals.expired-window-days (default 30);
     * older ones are LAPSED and are left out of every bucket except LAPSED.
     */
    @GetMapping("/renewals")
    public List<Policy> renewals(@RequestParam(defaultValue = "LEAD") String bucket,
                                 @RequestParam(required = false) String query,
                                 @RequestParam(required = false) String policyType) {
        Long uid = CurrentUser.id();
        int lead = settings.get(uid).renewalLeadDays;
        String q = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        List<Policy> list = views.decorate(new ArrayList<>(policies.findByUserId(uid)), uid);
        LocalDate today = LocalDate.now();
        return list.stream()
                .filter(p -> !p.awaitingDetails)
                .filter(p -> p.expiryDate != null)
                .filter(p -> switch (bucket) {
                    case "TODAY" -> p.daysLeft != null && p.daysLeft == 0 && !"RENEWED".equals(p.status) && !"LAPSED".equals(p.status);
                    case "D7" -> p.daysLeft != null && p.daysLeft >= 0 && p.daysLeft <= 7 && !"RENEWED".equals(p.status) && !"LAPSED".equals(p.status);
                    case "EXPIRED" -> "EXPIRED".equals(p.status);
                    case "LAPSED" -> "LAPSED".equals(p.status);
                    case "RENEWED" -> "RENEWED".equals(p.status) && p.renewedOn != null
                            && !p.renewedOn.isBefore(today.minusDays(PolicyStatus.RENEWED_WINDOW_DAYS));
                    case "ALL" -> !"LAPSED".equals(p.status);
                    default -> p.daysLeft != null && p.daysLeft >= 0 && p.daysLeft <= lead && !"RENEWED".equals(p.status) && !"LAPSED".equals(p.status);
                })
                .filter(p -> policyType == null || policyType.isBlank() || p.policyType.name().equalsIgnoreCase(policyType))
                .filter(p -> q.isEmpty() || ClientController.matches(p.client, q))
                .sorted(Comparator.comparing((Policy p) -> p.expiryDate))
                .toList();
    }

    @GetMapping("/renewals/summary")
    public Map<String, Object> summary() {
        Long uid = CurrentUser.id();
        int lead = settings.get(uid).renewalLeadDays;
        long today = 0, d7 = 0, inLead = 0, expired = 0, lapsed = 0;
        for (Policy p : views.decorate(new ArrayList<>(policies.findByUserId(uid)), uid)) {
            if (p.daysLeft == null || "RENEWED".equals(p.status)) continue;
            if (p.daysLeft == 0) today++;
            if (p.daysLeft >= 0 && p.daysLeft <= 7) d7++;
            if (p.daysLeft >= 0 && p.daysLeft <= lead) inLead++;
            if ("EXPIRED".equals(p.status)) expired++;
            if ("LAPSED".equals(p.status)) lapsed++;
        }
        return Map.of("dueToday", today, "dueIn7d", d7, "dueInLeadWindow", inLead, "expired", expired, "lapsed", lapsed,
                "leadDays", lead, "expiredWindowDays", views.expiredWindowDays());
    }
}
