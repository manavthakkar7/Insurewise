package com.insurewise.web;

import com.insurewise.model.*;
import com.insurewise.repo.*;
import com.insurewise.security.CurrentUser;
import com.insurewise.service.NotificationJob;
import com.insurewise.service.PolicyViews;
import com.insurewise.service.StorageService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api")
public class ClientController {
    private final ClientRepository clients;
    private final PolicyRepository policies;
    private final AgencyRepository agencies;
    private final PolicyViews views;
    private final NotificationJob job;
    private final StorageService storage;

    public ClientController(ClientRepository clients, PolicyRepository policies, AgencyRepository agencies,
                            PolicyViews views, NotificationJob job, StorageService storage) {
        this.clients = clients; this.policies = policies; this.agencies = agencies; this.views = views;
        this.job = job; this.storage = storage;
    }

    /**
     * month (1-12) + year filter on onboarding date; fy = FY_25_26 | FY_24_25; from/to (ISO) for custom;
     * sort = CLIENT_NAME_ASC | CLIENT_NAME_DESC | POLICY_LATEST | POLICY_OLDEST
     */
    /**
     * Parses the Policy Type filter: one or more comma-separated types, case-insensitive,
     * '-' or '_' separated (e.g. "health,motor", "HEALTH_TOP_UP", "health-top-up"). Unknown values are rejected.
     */
    static Set<PolicyType> parseTypes(String raw) {
        Set<PolicyType> out = EnumSet.noneOf(PolicyType.class);
        if (raw == null || raw.isBlank()) return out;
        for (String part : raw.split(",")) {
            String t = part.trim().toUpperCase(Locale.ROOT).replace('-', '_').replace(' ', '_');
            if (t.isEmpty()) continue;
            try { out.add(PolicyType.valueOf(t)); }
            catch (IllegalArgumentException e) { throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, "Unknown policy type: " + part.trim()); }
        }
        return out;
    }

    /** Every insurance category with how many of the agent's clients hold at least one policy of it. */
    @GetMapping("/clients/policy-types")
    public List<Map<String, Object>> policyTypes() {
        Long uid = CurrentUser.id();
        Map<PolicyType, Long> counts = new EnumMap<>(PolicyType.class);
        for (Client c : clients.findByUserId(uid))
            c.policies.stream().map(p -> p.policyType).distinct().forEach(t -> counts.merge(t, 1L, Long::sum));
        List<Map<String, Object>> out = new ArrayList<>();
        for (PolicyType t : PolicyType.values()) out.add(Map.of("type", t.name(), "clients", counts.getOrDefault(t, 0L)));
        return out;
    }

    @GetMapping("/clients")
    public List<Client> list(@RequestParam(required = false) String query,
                             @RequestParam(required = false) Integer month,
                             @RequestParam(required = false) Integer year,
                             @RequestParam(required = false) String fy,
                             @RequestParam(required = false) String from,
                             @RequestParam(required = false) String to,
                             @RequestParam(required = false) String policyType,
                             @RequestParam(required = false) Long familyId,
                             @RequestParam(required = false, defaultValue = "POLICY_LATEST") String sort) {
        Long uid = CurrentUser.id();
        ZoneId z = ZoneId.systemDefault();
        LocalDate[] range = null;
        if (fy != null && fy.matches("FY_\\d{2}_\\d{2}")) {
            int start = 2000 + Integer.parseInt(fy.substring(3, 5));
            range = new LocalDate[]{LocalDate.of(start, 4, 1), LocalDate.of(start + 1, 3, 31)};
        } else if (from != null || to != null) {
            range = new LocalDate[]{from == null ? LocalDate.MIN : LocalDate.parse(from), to == null ? LocalDate.MAX : LocalDate.parse(to)};
        }
        final LocalDate[] r = range;
        String q = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        Set<PolicyType> types = parseTypes(policyType);
        var stream = clients.findByUserId(uid).stream()
                .filter(c -> q.isEmpty() || matches(c, q))
                .filter(c -> {
                    LocalDate d = LocalDate.ofInstant(c.createdAt, z);
                    if (month != null && d.getMonthValue() != month) return false;
                    if (year != null && d.getYear() != year) return false;
                    return r == null || (!d.isBefore(r[0]) && !d.isAfter(r[1]));
                })
                .filter(c -> familyId == null || (c.family != null && c.family.id.equals(familyId)))
                .filter(c -> types.isEmpty() || c.policies.stream().anyMatch(p -> types.contains(p.policyType)));
        Comparator<Client> cmp = switch (sort) {
            case "CLIENT_NAME_ASC" -> Comparator.comparing(c -> c.fullName.toLowerCase(Locale.ROOT));
            case "CLIENT_NAME_DESC" -> Comparator.comparing((Client c) -> c.fullName.toLowerCase(Locale.ROOT)).reversed();
            case "POLICY_OLDEST" -> Comparator.comparing(c -> c.createdAt);
            default -> Comparator.comparing((Client c) -> c.createdAt).reversed();
        };
        return stream.sorted(cmp).collect(Collectors.toList());
    }

    static boolean matches(Client c, String q) {
        if (c.fullName.toLowerCase(Locale.ROOT).contains(q)) return true;
        if (c.family != null && c.family.name.toLowerCase(Locale.ROOT).contains(q)) return true;
        if (c.mobile != null && c.mobile.contains(q.replaceAll("\\s", ""))) return true;
        for (Policy p : c.policies) {
            if (p.policyNumber != null && p.policyNumber.toLowerCase(Locale.ROOT).contains(q)) return true;
            if (p.productName != null && p.productName.toLowerCase(Locale.ROOT).contains(q)) return true;
            if (p.agency.name.toLowerCase(Locale.ROOT).contains(q)) return true;
            if (p.agency.shortName != null && p.agency.shortName.toLowerCase(Locale.ROOT).contains(q)) return true;
        }
        return false;
    }

    @GetMapping("/clients/{id}")
    public Map<String, Object> get(@PathVariable Long id) {
        Long uid = CurrentUser.id();
        Client c = clients.findByIdAndUserId(id, uid).orElseThrow(() -> ApiErrors.notFound("Client"));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("client", c);
        m.put("policies", views.decorate(new ArrayList<>(c.policies), uid));
        if (c.family != null) {
            Map<String, Object> fam = new LinkedHashMap<>();
            fam.put("id", c.family.id);
            fam.put("name", c.family.name);
            fam.put("headClientId", c.family.headClientId);
            List<Client> members = clients.findByFamily_Id(c.family.id);
            fam.put("members", members);
            BigDecimal total = BigDecimal.ZERO;
            for (Client mem : members) for (Policy p : mem.policies) if (p.premium != null) total = total.add(p.premium);
            fam.put("totalPremium", total);
            m.put("family", fam);
        }
        return m;
    }

    public record PolicyBody(@NotNull PolicyType policyType, @NotNull Long agencyId, String productName,
                             String policyNumber, LocalDate startDate, LocalDate expiryDate,
                             BigDecimal premium, BigDecimal sumInsured, String membersCovered) {}

    public record ClientBody(@NotBlank String fullName, String mobile, String email, String city, String notes,
                             LocalDate dob, String address, List<@Valid PolicyBody> policies) {}

    @PostMapping("/clients")
    @Transactional
    public Map<String, Object> create(@RequestBody @Valid ClientBody b) {
        Long uid = CurrentUser.id();
        Client c = new Client();
        c.userId = uid;
        apply(c, b);
        c = clients.save(c);
        if (b.policies() != null) for (PolicyBody pb : b.policies()) c.policies.add(policies.save(newPolicy(uid, c, pb)));
        job.runRenewalsFor(uid);
        return get(c.id);
    }

    @PutMapping("/clients/{id}")
    @Transactional
    public Map<String, Object> update(@PathVariable Long id, @RequestBody @Valid ClientBody b) {
        Client c = clients.findByIdAndUserId(id, CurrentUser.id()).orElseThrow(() -> ApiErrors.notFound("Client"));
        apply(c, b);
        c.updatedAt = Instant.now();
        clients.save(c);
        return get(id);
    }

    @DeleteMapping("/clients/{id}")
    @Transactional
    public Map<String, Object> delete(@PathVariable Long id) {
        Client c = clients.findByIdAndUserId(id, CurrentUser.id()).orElseThrow(() -> ApiErrors.notFound("Client"));
        c.policies.forEach(p -> storage.delete(p.documentPath));
        if (c.family != null && c.id.equals(c.family.headClientId)) c.family.headClientId = null;
        clients.delete(c);
        return Map.of("deleted", true);
    }

    private void apply(Client c, ClientBody b) {
        c.fullName = b.fullName().trim();
        c.mobile = b.mobile() == null ? null : b.mobile().replaceAll("[^0-9+]", "");
        c.email = blank(b.email()); c.dob = b.dob(); c.address = blank(b.address());
        if (b.city() != null) c.city = blank(b.city());
        if (b.notes() != null) c.notes = blank(b.notes());
    }

    static String blank(String s) { return s == null || s.isBlank() ? null : s.trim();
    }

    Policy newPolicy(Long uid, Client c, PolicyBody b) {
        Policy p = new Policy();
        p.userId = uid; p.client = c;
        applyPolicy(p, b);
        return p;
    }

    void applyPolicy(Policy p, PolicyBody b) {
        p.agency = agencies.findById(b.agencyId()).orElseThrow(() -> new IllegalArgumentException("Unknown agency"));
        p.policyType = b.policyType();
        p.productName = b.productName();
        p.policyNumber = b.policyNumber();
        p.startDate = b.startDate();
        p.expiryDate = b.expiryDate() != null ? b.expiryDate() : (b.startDate() != null ? b.startDate().plusYears(1).minusDays(1) : null);
        p.premium = b.premium();
        p.sumInsured = b.sumInsured();
        p.membersCovered = b.membersCovered();
        p.updatedAt = Instant.now();
    }
}
