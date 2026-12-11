package com.insurewise.service;

import com.insurewise.model.*;
import com.insurewise.repo.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.SmartInitializingSingleton;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.*;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Seeds carriers and a realistic demo book of business on first start. */
@Component
@Order(1)
public class DataSeeder implements SmartInitializingSingleton {
    @org.springframework.beans.factory.annotation.Autowired private PlatformTransactionManager txManager;
    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

    private final AgencyRepository agencies;
    private final UserRepository users;
    private final SettingsService settings;
    private final AgentAgencyRepository agentAgencies;
    private final ClientRepository clients;
    private final PolicyRepository policies;
    private final ResourceRepository resources;
    private final ReminderRepository reminders;
    private final StorageService storage;
    @org.springframework.beans.factory.annotation.Autowired private FamilyRepository families;
    @org.springframework.beans.factory.annotation.Autowired private PolicyRenewalRepository renewalHistory;
    @org.springframework.beans.factory.annotation.Autowired private NudgeRepository nudges;
    private final boolean enabled;
    private final String ownerEmail;
    private final String ownerName;

    public DataSeeder(AgencyRepository agencies, UserRepository users, SettingsService settings,
                      AgentAgencyRepository agentAgencies, ClientRepository clients, PolicyRepository policies,
                      ResourceRepository resources, ReminderRepository reminders, StorageService storage,
                      @Value("${app.seed.enabled}") boolean enabled,
                      @Value("${app.seed.owner-email}") String ownerEmail,
                      @Value("${app.seed.owner-name}") String ownerName) {
        this.agencies = agencies; this.users = users; this.settings = settings; this.agentAgencies = agentAgencies;
        this.clients = clients; this.policies = policies; this.resources = resources; this.reminders = reminders;
        this.storage = storage; this.enabled = enabled; this.ownerEmail = ownerEmail; this.ownerName = ownerName;
    }

    /** Runs before the web server starts accepting requests, so a first login can't race the seed. */
    @Override
    public void afterSingletonsInstantiated() {
        new TransactionTemplate(txManager).executeWithoutResult(st -> run());
    }

    public void run() {
        if (agencies.count() == 0) seedAgencies();
        upgradeLogos();
        if (!enabled || users.findByEmailIgnoreCase(ownerEmail).isPresent()) return;
        seedDemoBook();
        log.info("Seeded demo data for {}", ownerEmail);
    }

    private final Map<String, Agency> a = new HashMap<>();

    /** Old 36px PNG logos -> crisp SVG logos (existing databases created before the SVGs were added). */
    static final Map<String, String> LOGO_UPGRADES = Map.of(
            "/assets/agency-care-health.png", "/assets/agencies/care-health.svg",
            "/assets/agency-national-insurance-1.png", "/assets/agencies/national-insurance.svg",
            "/assets/agency-national-insurance-2.png", "/assets/agencies/national-insurance.svg",
            "/assets/agency-hdfc-ergo.png", "/assets/agencies/hdfc-ergo.svg",
            "/assets/agency-bajaj-allianz.png", "/assets/agencies/bajaj-allianz.svg",
            "/assets/agency-generali-central.png", "/assets/agencies/generali-central.svg",
            "/assets/agency-tata-aig.png", "/assets/agencies/tata-aig.svg");

    private void upgradeLogos() {
        int n = 0;
        for (Agency x : agencies.findAll()) {
            String to = x.logoUrl == null ? null : LOGO_UPGRADES.get(x.logoUrl);
            if (to != null) { x.logoUrl = to; agencies.save(x); n++; }
        }
        if (n > 0) log.info("Upgraded {} agency logo(s) to SVG", n);
    }

    private void seedAgencies() {
        add("care", "Care Health Insurance", "Care Health", "/assets/agencies/care-health.svg", "#FFE000");
        add("nic", "National Insurance Co. Ltd.", "National Insurance", "/assets/agencies/national-insurance.svg", "#2E2A6B");
        add("hdfc", "HDFC ERGO General Insurance", "HDFC ERGO", "/assets/agencies/hdfc-ergo.svg", "#E3262B");
        add("bajaj", "Bajaj Allianz General Insurance", "Bajaj Allianz", "/assets/agencies/bajaj-allianz.svg", "#0B5FA5");
        add("generali", "Generali Central Insurance", "Generali Central", "/assets/agencies/generali-central.svg", "#C2271F");
        add("tata", "Tata AIG General Insurance", "Tata AIG", "/assets/agencies/tata-aig.svg", "#0A4D8C");
        add("icici", "ICICI Lombard General Insurance", "ICICI Lombard", null, "#F37021");
        add("star", "Star Health and Allied Insurance", "Star Health", null, "#1B4F9C");
        add("niva", "Niva Bupa Health Insurance", "Niva Bupa", null, "#2C2E83");
        add("newindia", "The New India Assurance Co. Ltd.", "New India Assurance", null, "#1F5AA6");
    }

    private void add(String key, String name, String shortName, String logo, String color) {
        Agency ag = new Agency();
        ag.name = name; ag.shortName = shortName; ag.logoUrl = logo; ag.brandColor = color;
        a.put(key, agencies.save(ag));
    }

    private Agency ag(String key) {
        if (a.isEmpty()) {
            for (Agency x : agencies.findAll()) {
                String s = x.shortName == null ? x.name : x.shortName;
                String k = s.startsWith("Care") ? "care" : s.startsWith("National") ? "nic" : s.startsWith("HDFC") ? "hdfc"
                        : s.startsWith("Bajaj") ? "bajaj" : s.startsWith("Generali") ? "generali" : s.startsWith("Tata") ? "tata"
                        : s.toLowerCase().replaceAll("[^a-z]", "");
                a.put(k, x);
            }
        }
        return a.get(key);
    }

    private void seedDemoBook() {
        User u = new User();
        u.email = ownerEmail; u.fullName = ownerName; u.emailVerified = true;
        u.mobile = "9920456789"; u.mobileVerified = true; u.onboardingComplete = true;
        u = users.save(u);
        Long uid = u.id;
        settings.get(uid); // defaults: all notifications on, 30 day lead time

        String[][] rel = {{"care", "Jagdish Thakkar"}, {"nic", "Jagdish Thakkar"}, {"nic", "Manisha Thakkar"},
                {"hdfc", "Manav Thakkar"}, {"bajaj", "Prashant Thakkar"}, {"generali", "Sameer Thakkar"}, {"tata", "Parth Thakkar"}};
        for (String[] r : rel) {
            AgentAgency x = new AgentAgency();
            x.userId = uid; x.agency = ag(r[0]); x.ownedByName = r[1];
            agentAgencies.save(x);
        }

        LocalDate t = LocalDate.now();
        Client cb = client(uid, "Chandrakant Tadoba Bamane", "9920456789", LocalDate.of(2026, 1, 8));
        Policy cs = policy(uid, cb, "care", PolicyType.HEALTH, "Care Supreme", "CS-1029384756", t.plusDays(1), 18500);
        policy(uid, cb, "hdfc", PolicyType.HEALTH_TOP_UP, "Medisure Super Top Up", "HE-2231-8890-11", t.plusDays(18), 6200);
        Policy mot = policy(uid, cb, "tata", PolicyType.MOTOR, "Comprehensive Motor Policy", "TA-MOT-5566778", t.plusDays(210), 9400);
        attachDoc(cs, "Care-Supreme-Policy.pdf", "Care Supreme - Policy Schedule", cb.fullName);
        attachDoc(mot, "Tata-AIG-Motor-Policy.pdf", "Comprehensive Motor Policy - Schedule", cb.fullName);

        Client ac = client(uid, "Aniket Chavan", "9820011223", LocalDate.of(2026, 1, 14));
        Policy hs = policy(uid, ac, "hdfc", PolicyType.HOME, "Home Shield", "HE-HOME-778812", t.plusDays(1), 4300);
        attachDoc(hs, "HDFC-Home-Shield.pdf", "HDFC ERGO Home Shield - Policy Schedule", ac.fullName);

        Client eu = client(uid, "Eknath Ulvekar", "9867012345", LocalDate.of(2026, 1, 22));
        policy(uid, eu, "tata", PolicyType.MOTOR, "Auto Secure Private Car", "TA-MOT-1100223", t, 11200);

        Client ns = client(uid, "Narendra Sanghani", "9930098765", LocalDate.of(2025, 12, 3));
        policy(uid, ns, "hdfc", PolicyType.HEALTH, "Optima Secure", "HE-OPT-4455667", t.plusDays(3), 24600);
        policy(uid, ns, "nic", PolicyType.FIRE, "Bharat Sookshma Udyam Suraksha", "NIC-FIRE-90812", t.plusDays(45), 15800);

        Client sa = client(uid, "Shubh Asha", "9821234567", LocalDate.of(2025, 11, 19));
        policy(uid, sa, "bajaj", PolicyType.TRAVEL, "Travel Prime", "BA-TRV-330021", t.plusDays(6), 2900);
        policy(uid, sa, "generali", PolicyType.HEALTH, "Health Total", "GC-HLT-781203", t.plusDays(120), 17300);

        Client pw = client(uid, "Priya Wadhwani", "9819876543", LocalDate.of(2025, 10, 11));
        policy(uid, pw, "nic", PolicyType.WAREHOUSE, "Warehouse Package Policy", "NIC-WH-220931", t.plusDays(12), 38900);
        policy(uid, pw, "care", PolicyType.HEALTH, "Care Advantage", "CA-5521098", t.plusDays(25), 21800);

        Client rd = client(uid, "Rohit Deshmukh", "9004567890", LocalDate.of(2025, 9, 2));
        policy(uid, rd, "bajaj", PolicyType.MOTOR, "Two Wheeler Package", "BA-2W-6612009", t.plusDays(28), 1800);
        policy(uid, rd, "tata", PolicyType.PA, "Accident Guard Plus", "TA-PA-771200", t.plusDays(300), 2600);

        Client sk = client(uid, "Sneha Kulkarni", "9769123456", LocalDate.of(2026, 2, 17));
        policy(uid, sk, "care", PolicyType.HEALTH_TOP_UP, "Care Enhance", "CE-3309871", t.plusDays(5), 4100);
        policy(uid, sk, "care", PolicyType.HEALTH, "Care Supreme", "CS-1029001122", t.minusDays(4), 15600);

        Client fs = client(uid, "Farhan Shaikh", "9892233445", LocalDate.of(2026, 3, 5));
        policy(uid, fs, "generali", PolicyType.MOTOR, "Private Car Package", "GC-MOT-440921", t.plusDays(15), 13700);

        Client mi = client(uid, "Meera Iyer", "9833445566", LocalDate.of(2026, 4, 21));
        policy(uid, mi, "bajaj", PolicyType.HOME, "My Home Insurance", "BA-HOME-118823", t.plusDays(60), 3500);
        Policy ren = policy(uid, mi, "hdfc", PolicyType.HEALTH, "my:Optima Secure", "HE-OPT-9988112", t.plusDays(362), 19900);
        ren.renewedOn = t.minusDays(3); policies.save(ren);

        Client vj = client(uid, "Vikas Joshi", "9867554433", LocalDate.of(2026, 6, 9));
        policy(uid, vj, "generali", PolicyType.FIRE, "Shop Owner's Package", "GC-FIRE-551209", t.plusDays(2), 8700);

        Client kp = client(uid, "Kavita Patil", "9820998877", LocalDate.of(2026, 8, 30));
        policy(uid, kp, "icici", PolicyType.HEALTH, "Elevate", "IL-ELV-772210", t.plusDays(9), 22400);
        policy(uid, kp, "star", PolicyType.HEALTH_TOP_UP, "Super Surplus", "SH-SS-551100", t.plusDays(150), 3900);

        resource(uid, "Change Request Form", "FORM", "care", LocalDate.of(2026, 6, 14));
        resource(uid, "Portability Form", "FORM", "hdfc", LocalDate.of(2025, 10, 8));
        resource(uid, "Proposal Form - Health", "FORM", "bajaj", LocalDate.of(2026, 3, 2));
        resource(uid, "Care Supreme Brochure", "BROCHURE", "care", LocalDate.of(2026, 5, 20));
        resource(uid, "Tata AIG Auto Secure Brochure", "BROCHURE", "tata", LocalDate.of(2026, 2, 11));
        resource(uid, "Optima Secure Policy Wordings", "POLICY_COPY", "hdfc", LocalDate.of(2026, 7, 1));
        resource(uid, "Claim Form - Part A", "FORM", "generali", LocalDate.of(2026, 9, 18));

        // ---- Phase 2: contact details, families, lapsed policies, renewal history, nudges
        details(cb, "chandrakant.bamane@gmail.com", LocalDate.of(1968, 3, 14), "B-402, Shanti Niwas, Tilak Nagar, Chembur, Mumbai 400089");
        details(ns, "narendra.sanghani@yahoo.co.in", LocalDate.of(1972, 11, 2), "12 Nepean Sea Road, Malabar Hill, Mumbai 400006");
        details(pw, "priya.w@wadhwanitraders.in", LocalDate.of(1985, 6, 21), "Unit 7, Bhiwandi Logistics Park, Thane 421302");
        details(mi, "meera.iyer@outlook.com", LocalDate.of(1990, 1, 9), null);
        details(sk, null, LocalDate.of(1994, 8, 30), "Flat 11, Prabhat Road, Pune 411004");

        Client sb = client(uid, "Sunita Chandrakant Bamane", "9920456790", LocalDate.of(2026, 1, 8));
        details(sb, null, LocalDate.of(1971, 7, 5), cb.address);
        policy(uid, sb, "tata", PolicyType.PA, "Accident Guard", "TA-PA-880134", t.plusDays(95), 1900);
        Client rb = client(uid, "Rohan Bamane", null, LocalDate.of(2026, 1, 8));
        details(rb, null, LocalDate.of(2001, 12, 19), null);
        cs.membersCovered = "Chandrakant Tadoba Bamane (Self), Sunita Chandrakant Bamane (Spouse), Rohan Bamane (Son)";
        policies.save(cs);
        family(uid, "Bamane family", cb, Map.of(sb, "SPOUSE", rb, "CHILD"));

        Client hs2 = client(uid, "Hetal Sanghani", "9930098766", LocalDate.of(2025, 12, 3));
        policy(uid, hs2, "star", PolicyType.HEALTH, "Family Health Optima", "SH-FHO-662210", t.plusDays(75), 16400);
        Client js = client(uid, "Jayant Sanghani", "9930098700", LocalDate.of(2025, 12, 3));
        policy(uid, js, "niva", PolicyType.HEALTH, "ReAssure 2.0", "NB-RA2-118090", t.plusDays(170), 28900);
        family(uid, "Sanghani family", ns, Map.of(hs2, "SPOUSE", js, "PARENT"));

        // Lapsed: terms that ended in past months and were never renewed
        policy(uid, rd, "icici", PolicyType.MOTOR, "Private Car Package", "IL-MOT-330918", t.minusDays(41), 12800);
        policy(uid, fs, "bajaj", PolicyType.HEALTH, "Health Guard", "BA-HG-907711", t.minusDays(96), 14200);
        policy(uid, vj, "nic", PolicyType.PA, "Personal Accident", "NIC-PA-55120", t.minusDays(163), 1500);

        // Renewal history: last year's terms that were renewed into the current one (about 4 in 5)
        int n = 0;
        for (Policy p : policies.findByUserId(uid)) {
            LocalDate prev = p.startDate.minusDays(1);
            if (p.renewedOn != null) prev = p.expiryDate.minusYears(1);
            if (prev.isAfter(t) || prev.isBefore(t.minusMonths(12)) || (n++ % 5 == 3 && p.renewedOn == null)) continue;
            PolicyRenewal h = new PolicyRenewal();
            h.userId = uid; h.policyId = p.id; h.clientId = p.client.id; h.agencyId = p.agency.id; h.policyType = p.policyType.name();
            h.previousExpiry = prev; h.newExpiry = p.expiryDate;
            h.renewedOn = p.renewedOn != null ? p.renewedOn : prev.minusDays(p.id % 9);
            if (h.renewedOn.isAfter(t)) h.renewedOn = t;
            h.premium = p.premium;
            renewalHistory.save(h);
        }
        nudge(uid, cs, "WHATSAPP", t.minusDays(2).atTime(10, 15));
        nudge(uid, policies.findByUserId(uid).stream().filter(p -> "HE-OPT-4455667".equals(p.policyNumber)).findFirst().orElseThrow(), "SMS", t.minusDays(1).atTime(18, 40));
        nudge(uid, ren, "WHATSAPP", t.minusDays(9).atTime(12, 5));
        nudge(uid, policies.findByUserId(uid).stream().filter(p -> "IL-MOT-330918".equals(p.policyNumber)).findFirst().orElseThrow(), "WHATSAPP", t.minusDays(55).atTime(11, 0));

        reminder(uid, ns.id, "Call Narendra Sanghani for renewal", t.plusDays(1), LocalTime.of(19, 0), false);
        reminder(uid, pw.id, "Collect Wadhwani's file", t.plusDays(10), null, true);
        reminder(uid, eu.id, "Follow up with Eknath on motor renewal payment", t, LocalTime.of(9, 0), false);
    }

    private void details(Client c, String email, LocalDate dob, String address) {
        c.email = email; c.dob = dob; c.address = address;
        clients.save(c);
    }

    private void family(Long uid, String name, Client head, Map<Client, String> members) {
        Family f = new Family();
        f.userId = uid; f.name = name;
        f = families.save(f);
        f.headClientId = head.id;
        families.save(f);
        head.family = f; head.relation = "HEAD"; clients.save(head);
        for (var e : members.entrySet()) { e.getKey().family = f; e.getKey().relation = e.getValue(); clients.save(e.getKey()); }
    }

    private void nudge(Long uid, Policy p, String channel, LocalDateTime when) {
        Nudge x = new Nudge();
        x.userId = uid; x.policyId = p.id; x.clientId = p.client.id; x.channel = channel; x.status = "OPENED";
        x.message = NudgeService.render(NudgeService.DEFAULT_TEMPLATE, NudgeService.values(p, users.findByEmailIgnoreCase(ownerEmail).orElse(null)));
        x.sentAt = when.atZone(ZoneId.systemDefault()).toInstant();
        nudges.save(x);
        p.lastNudgedAt = x.sentAt; p.lastNudgeChannel = channel; p.nudgeCount++;
        policies.save(p);
    }

    private Client client(Long uid, String name, String mobile, LocalDate created) {
        Client c = new Client();
        c.userId = uid; c.fullName = name; c.mobile = mobile;
        c.createdAt = created.atTime(11, 0).atZone(ZoneId.systemDefault()).toInstant();
        return clients.save(c);
    }

    private Policy policy(Long uid, Client c, String agencyKey, PolicyType type, String product, String number,
                          LocalDate expiry, int premium) {
        Policy p = new Policy();
        p.userId = uid; p.client = c; p.agency = ag(agencyKey); p.policyType = type; p.productName = product;
        p.policyNumber = number; p.expiryDate = expiry; p.startDate = expiry.minusYears(1).plusDays(1);
        p.premium = BigDecimal.valueOf(premium);
        long si = switch (type) {
            case HEALTH, HEALTH_TOP_UP -> Math.max(3, Math.round(premium * 40 / 100000.0)) * 100000L;
            case MOTOR -> Math.round(premium * 70 / 5000.0) * 5000L;
            case PA, TRAVEL -> Math.max(5, Math.round(premium * 300 / 100000.0)) * 100000L;
            default -> Math.round(premium * 900 / 100000.0) * 100000L;
        };
        p.sumInsured = BigDecimal.valueOf(si);
        p = policies.save(p);
        c.policies.add(p);
        return p;
    }

    private void attachDoc(Policy p, String fileName, String title, String clientName) {
        byte[] pdf = SimplePdf.of(title, List.of("Insured: " + clientName, "Policy No: " + p.policyNumber,
                "Insurer: " + p.agency.name, "Period: " + p.startDate + " to " + p.expiryDate,
                "Premium: INR " + p.premium, "", "Demo document generated by Insurewise seed data."));
        p.documentPath = storage.saveBytes("policies", fileName, pdf);
        p.documentName = fileName;
        p.documentContentType = "application/pdf";
        policies.save(p);
    }

    private void resource(Long uid, String title, String category, String agencyKey, LocalDate uploaded) {
        Resource r = new Resource();
        r.userId = uid; r.title = title; r.category = category; r.agency = ag(agencyKey); r.uploadedOn = uploaded;
        String fileName = title.replaceAll("[^A-Za-z0-9]+", "-") + ".pdf";
        byte[] pdf = SimplePdf.of(title, List.of("Insurer: " + r.agency.name, "Category: " + category,
                "", "Demo resource generated by Insurewise seed data."));
        r.filePath = storage.saveBytes("resources", fileName, pdf);
        r.fileName = fileName; r.fileType = "PDF"; r.contentType = "application/pdf"; r.sizeBytes = pdf.length;
        resources.save(r);
    }

    private void reminder(Long uid, Long clientId, String title, LocalDate date, LocalTime time, boolean allDay) {
        Reminder r = new Reminder();
        r.userId = uid; r.clientId = clientId; r.title = title; r.date = date; r.time = time; r.allDay = allDay;
        reminders.save(r);
    }
}
