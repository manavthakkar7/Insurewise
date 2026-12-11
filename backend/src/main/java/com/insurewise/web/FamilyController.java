package com.insurewise.web;

import com.insurewise.model.Client;
import com.insurewise.model.Family;
import com.insurewise.model.Policy;
import com.insurewise.repo.ClientRepository;
import com.insurewise.repo.FamilyRepository;
import com.insurewise.security.CurrentUser;
import com.insurewise.service.PolicyViews;
import com.insurewise.service.SettingsService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.*;

/** Households: group clients under a head with relations, and view everyone's policies together. */
@RestController
@RequestMapping("/api/families")
public class FamilyController {
    public static final Set<String> RELATIONS = Set.of("HEAD", "SPOUSE", "CHILD", "PARENT", "SIBLING", "GRANDPARENT", "IN_LAW", "OTHER");

    private final FamilyRepository families;
    private final ClientRepository clients;
    private final PolicyViews views;
    private final SettingsService settings;

    public FamilyController(FamilyRepository families, ClientRepository clients, PolicyViews views, SettingsService settings) {
        this.families = families; this.clients = clients; this.views = views; this.settings = settings;
    }

    @GetMapping
    public List<Map<String, Object>> list(@RequestParam(required = false) String query) {
        Long uid = CurrentUser.id();
        String q = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        List<Map<String, Object>> out = new ArrayList<>();
        for (Family f : families.findByUserIdOrderByNameAsc(uid)) {
            List<Client> members = clients.findByFamily_Id(f.id);
            if (!q.isEmpty() && !f.name.toLowerCase(Locale.ROOT).contains(q)
                    && members.stream().noneMatch(c -> c.fullName.toLowerCase(Locale.ROOT).contains(q))) continue;
            out.add(summary(f, members, uid, false));
        }
        return out;
    }

    @GetMapping("/{id}")
    public Map<String, Object> get(@PathVariable Long id) {
        Long uid = CurrentUser.id();
        Family f = find(id);
        return summary(f, clients.findByFamily_Id(f.id), uid, true);
    }

    private Map<String, Object> summary(Family f, List<Client> members, Long uid, boolean detail) {
        int lead = settings.get(uid).renewalLeadDays;
        members.sort(Comparator.comparing((Client c) -> !c.id.equals(f.headClientId)).thenComparing(c -> order(c.relation)).thenComparing(c -> c.fullName));
        List<Policy> all = new ArrayList<>();
        for (Client c : members) all.addAll(c.policies);
        views.decorate(all, uid);
        BigDecimal total = BigDecimal.ZERO, sumInsured = BigDecimal.ZERO;
        int upcoming = 0;
        for (Policy p : all) {
            if (p.premium != null && !com.insurewise.service.PolicyStatus.notInForce(p.status)) total = total.add(p.premium);
            if (p.sumInsured != null && !com.insurewise.service.PolicyStatus.notInForce(p.status)) sumInsured = sumInsured.add(p.sumInsured);
            if (p.daysLeft != null && p.daysLeft >= 0 && p.daysLeft <= lead && !"RENEWED".equals(p.status)) upcoming++;
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", f.id);
        m.put("name", f.name);
        m.put("headClientId", f.headClientId);
        m.put("headName", members.stream().filter(c -> c.id.equals(f.headClientId)).map(c -> c.fullName).findFirst().orElse(null));
        m.put("memberCount", members.size());
        m.put("policyCount", all.size());
        m.put("totalPremium", total);
        m.put("totalSumInsured", sumInsured);
        m.put("upcomingRenewals", upcoming);
        m.put("leadDays", lead);
        m.put("members", members);
        if (detail) {
            all.sort(Comparator.comparing((Policy p) -> p.expiryDate == null ? java.time.LocalDate.MAX : p.expiryDate));
            m.put("policies", all);
        }
        return m;
    }

    static int order(String rel) {
        return rel == null ? 9 : switch (rel) { case "HEAD" -> 0; case "SPOUSE" -> 1; case "CHILD" -> 2; case "PARENT" -> 3; default -> 5; };
    }

    public record FamilyBody(@NotBlank String name, Long headClientId) {}

    /** Create a family. If headClientId is given, that client joins as HEAD. */
    @PostMapping
    @Transactional
    public Map<String, Object> create(@RequestBody @Valid FamilyBody b) {
        Long uid = CurrentUser.id();
        Family f = new Family();
        f.userId = uid; f.name = b.name().trim();
        f = families.save(f);
        if (b.headClientId() != null) {
            Client head = client(b.headClientId());
            head.family = f; head.relation = "HEAD";
            clients.save(head);
            f.headClientId = head.id;
            families.save(f);
        }
        return get(f.id);
    }

    @PutMapping("/{id}")
    @Transactional
    public Map<String, Object> update(@PathVariable Long id, @RequestBody @Valid FamilyBody b) {
        Family f = find(id);
        f.name = b.name().trim();
        if (b.headClientId() != null && !b.headClientId().equals(f.headClientId)) {
            Client head = client(b.headClientId());
            if (head.family == null || !head.family.id.equals(f.id)) throw new IllegalArgumentException("Head must be a member of the family");
            if (f.headClientId != null) clients.findById(f.headClientId).ifPresent(old -> { if ("HEAD".equals(old.relation)) { old.relation = "OTHER"; clients.save(old); } });
            head.relation = "HEAD";
            clients.save(head);
            f.headClientId = head.id;
        }
        families.save(f);
        return get(id);
    }

    @DeleteMapping("/{id}")
    @Transactional
    public Map<String, Object> delete(@PathVariable Long id) {
        Family f = find(id);
        for (Client c : clients.findByFamily_Id(f.id)) { c.family = null; c.relation = null; clients.save(c); }
        families.delete(f);
        return Map.of("deleted", true);
    }

    public record NewMember(@NotBlank String fullName, String mobile, java.time.LocalDate dob) {}

    public record MemberBody(Long clientId, NewMember newClient, @NotBlank String relation) {}

    /** Add an existing client (clientId) or a new one (newClient) with a relation. */
    @PostMapping("/{id}/members")
    @Transactional
    public Map<String, Object> addMember(@PathVariable Long id, @RequestBody @Valid MemberBody b) {
        Long uid = CurrentUser.id();
        Family f = find(id);
        String rel = b.relation().toUpperCase(Locale.ROOT);
        if (!RELATIONS.contains(rel)) throw new IllegalArgumentException("Unknown relation " + b.relation());
        Client c;
        if (b.clientId() != null) c = client(b.clientId());
        else if (b.newClient() != null) {
            c = new Client();
            c.userId = uid; c.fullName = b.newClient().fullName().trim();
            c.mobile = b.newClient().mobile() == null ? null : b.newClient().mobile().replaceAll("[^0-9+]", "");
            c.dob = b.newClient().dob();
        } else throw new IllegalArgumentException("Pick a client or enter a new member");
        if (c.family != null && !c.family.id.equals(f.id)) {
            Family old = c.family;
            if (c.id != null && c.id.equals(old.headClientId)) { old.headClientId = null; families.save(old); }
        }
        c.family = f;
        c.relation = rel;
        c = clients.save(c);
        if (rel.equals("HEAD")) {
            final Long newHead = c.id;
            if (f.headClientId != null && !f.headClientId.equals(newHead))
                clients.findById(f.headClientId).ifPresent(old -> { old.relation = "OTHER"; clients.save(old); });
            f.headClientId = newHead;
            families.save(f);
        }
        return get(id);
    }

    public record RelationBody(@NotBlank String relation) {}

    @PutMapping("/{id}/members/{clientId}")
    @Transactional
    public Map<String, Object> setRelation(@PathVariable Long id, @PathVariable Long clientId, @RequestBody @Valid RelationBody b) {
        Family f = find(id);
        Client c = client(clientId);
        if (c.family == null || !c.family.id.equals(f.id)) throw ApiErrors.notFound("Member");
        String rel = b.relation().toUpperCase(Locale.ROOT);
        if (!RELATIONS.contains(rel)) throw new IllegalArgumentException("Unknown relation " + b.relation());
        if (rel.equals("HEAD")) return update(id, new FamilyBody(f.name, clientId));
        c.relation = rel;
        if (c.id.equals(f.headClientId)) { f.headClientId = null; families.save(f); }
        clients.save(c);
        return get(id);
    }

    @DeleteMapping("/{id}/members/{clientId}")
    @Transactional
    public Map<String, Object> removeMember(@PathVariable Long id, @PathVariable Long clientId) {
        Family f = find(id);
        Client c = client(clientId);
        if (c.family == null || !c.family.id.equals(f.id)) throw ApiErrors.notFound("Member");
        c.family = null; c.relation = null;
        clients.save(c);
        if (clientId.equals(f.headClientId)) { f.headClientId = null; families.save(f); }
        return get(id);
    }

    private Family find(Long id) { return families.findByIdAndUserId(id, CurrentUser.id()).orElseThrow(() -> ApiErrors.notFound("Family")); }

    private Client client(Long id) { return clients.findByIdAndUserId(id, CurrentUser.id()).orElseThrow(() -> ApiErrors.notFound("Client")); }
}
