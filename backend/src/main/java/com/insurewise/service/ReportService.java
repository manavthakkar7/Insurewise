package com.insurewise.service;

import com.insurewise.model.*;
import com.insurewise.repo.*;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Book-of-business reports for one agent over a date range.
 * <ul>
 *   <li>Renewal events: every policy term that ended (or ends) inside the range is one "due" event.
 *       RENEWED = logged in PolicyRenewal (previousExpiry in range); LAPSED = current expiry in range, before today, not renewed;
 *       UPCOMING = current expiry in range, today or later.</li>
 *   <li>Retention = renewed / (renewed + lapsed).</li>
 *   <li>Book = in-force policies (not expired) grouped by insurer and category.</li>
 * </ul>
 */
@Service
public class ReportService {
    private static final DateTimeFormatter MON = DateTimeFormatter.ofPattern("MMM yyyy");
    private static final DateTimeFormatter D = DateTimeFormatter.ofPattern("dd MMM yyyy");

    private final PolicyRepository policies;
    private final PolicyRenewalRepository renewals;
    private final NudgeRepository nudges;
    private final ClientRepository clients;
    private final AgencyRepository agencies;
    private final FamilyRepository families;
    private final PolicyViews views;

    public ReportService(PolicyRepository policies, PolicyRenewalRepository renewals, NudgeRepository nudges, ClientRepository clients,
                         AgencyRepository agencies, FamilyRepository families, PolicyViews views) {
        this.policies = policies; this.renewals = renewals; this.nudges = nudges; this.clients = clients;
        this.agencies = agencies; this.families = families; this.views = views;
    }

    public record Range(LocalDate from, LocalDate to) {
        public static Range of(LocalDate from, LocalDate to) {
            LocalDate today = LocalDate.now();
            LocalDate f = from != null ? from : today.withDayOfMonth(1).minusMonths(11);
            LocalDate t = to != null ? to : today.plusMonths(1).withDayOfMonth(1).plusMonths(1).minusDays(1);
            if (t.isBefore(f)) throw new IllegalArgumentException("'to' must be on or after 'from'");
            if (ChronoUnitMonths.between(f, t) > 60) throw new IllegalArgumentException("Pick a range of 5 years or less");
            return new Range(f, t);
        }
        boolean has(LocalDate d) { return d != null && !d.isBefore(from) && !d.isAfter(to); }
    }

    static final class ChronoUnitMonths { static long between(LocalDate a, LocalDate b) { return java.time.temporal.ChronoUnit.MONTHS.between(a, b); } }

    /** One renewal-due event row (also the CSV detail). */
    public record Event(LocalDate dueDate, String status, Long policyId, Long clientId, String clientName, String familyName,
                        String insurer, String category, String productName, String policyNumber, BigDecimal premium,
                        LocalDate renewedOn, Instant lastNudgedAt, int nudgeCount) {}

    @Transactional(readOnly = true)
    public Map<String, Object> build(Long uid, Range r) {
        LocalDate today = LocalDate.now();
        List<Policy> all = views.decorate(policies.findByUserId(uid), uid);
        Map<Long, Policy> byId = all.stream().collect(Collectors.toMap(p -> p.id, p -> p));
        Map<Long, Agency> ags = agencies.findAll().stream().collect(Collectors.toMap(a -> a.id, a -> a));
        Map<Long, Client> cl = clients.findByUserId(uid).stream().collect(Collectors.toMap(c -> c.id, c -> c));

        List<Event> events = events(uid, r, all, byId, ags, cl, today);

        // ---- monthly series
        List<Map<String, Object>> monthly = new ArrayList<>();
        YearMonth m0 = YearMonth.from(r.from()), m1 = YearMonth.from(r.to());
        List<Nudge> nudgeList = nudges.findByUserIdOrderBySentAtDesc(uid).stream()
                .filter(n -> r.has(LocalDate.ofInstant(n.sentAt, ZoneId.systemDefault()))).toList();
        for (YearMonth ym = m0; !ym.isAfter(m1); ym = ym.plusMonths(1)) {
            final YearMonth y = ym;
            List<Event> in = events.stream().filter(e -> YearMonth.from(e.dueDate()).equals(y)).toList();
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("month", ym.toString());
            row.put("label", ym.atDay(1).format(DateTimeFormatter.ofPattern("MMM yy")));
            row.put("due", in.size());
            row.put("renewed", count(in, "RENEWED"));
            row.put("lapsed", count(in, "LAPSED"));
            row.put("upcoming", count(in, "UPCOMING"));
            row.put("renewedPremium", sum(in.stream().filter(e -> e.status().equals("RENEWED")).toList()));
            row.put("nudges", nudgeList.stream().filter(n -> YearMonth.from(LocalDate.ofInstant(n.sentAt, ZoneId.systemDefault())).equals(y)).count());
            monthly.add(row);
        }

        long renewed = count(events, "RENEWED"), lapsed = count(events, "LAPSED"), upcoming = count(events, "UPCOMING");
        Double retention = renewed + lapsed == 0 ? null : Math.round(1000.0 * renewed / (renewed + lapsed)) / 10.0;

        // ---- book (in-force)
        List<Policy> inForce = all.stream().filter(p -> !PolicyStatus.notInForce(p.status)).toList();
        List<Map<String, Object>> byInsurer = group(inForce, p -> p.agency.shortName != null ? p.agency.shortName : p.agency.name, p -> p.agency.brandColor);
        List<Map<String, Object>> byCategory = group(inForce, p -> label(p.policyType), p -> null);
        List<Policy> newBiz = all.stream().filter(p -> r.has(p.startDate)).toList();

        // ---- top clients / families by in-force premium
        Map<Long, BigDecimal> clientPrem = new HashMap<>();
        Map<Long, Integer> clientPol = new HashMap<>();
        for (Policy p : inForce) {
            clientPrem.merge(p.client.id, nz(p.premium), BigDecimal::add);
            clientPol.merge(p.client.id, 1, Integer::sum);
        }
        List<Map<String, Object>> topClients = clientPrem.entrySet().stream()
                .sorted(Map.Entry.<Long, BigDecimal>comparingByValue().reversed()).limit(10).map(e -> {
                    Client c = cl.get(e.getKey());
                    Map<String, Object> x = new LinkedHashMap<>();
                    x.put("clientId", c.id); x.put("name", c.fullName); x.put("initials", c.getInitials());
                    x.put("familyName", c.family == null ? null : c.family.name);
                    x.put("policies", clientPol.get(c.id)); x.put("premium", e.getValue());
                    return x;
                }).toList();
        List<Map<String, Object>> topFamilies = new ArrayList<>();
        for (Family f : families.findByUserIdOrderByNameAsc(uid)) {
            BigDecimal prem = BigDecimal.ZERO; int pol = 0, mem = 0;
            for (Client c : cl.values()) if (c.family != null && c.family.id.equals(f.id)) {
                mem++; prem = prem.add(clientPrem.getOrDefault(c.id, BigDecimal.ZERO)); pol += clientPol.getOrDefault(c.id, 0);
            }
            Map<String, Object> x = new LinkedHashMap<>();
            x.put("familyId", f.id); x.put("name", f.name); x.put("members", mem); x.put("policies", pol); x.put("premium", prem);
            topFamilies.add(x);
        }
        topFamilies.sort((x, y) -> ((BigDecimal) y.get("premium")).compareTo((BigDecimal) x.get("premium")));
        if (topFamilies.size() > 10) topFamilies = topFamilies.subList(0, 10);

        // ---- nudges
        Map<String, Long> byChannel = nudgeList.stream().collect(Collectors.groupingBy(n -> n.channel, TreeMap::new, Collectors.counting()));
        Set<Long> nudgedPolicies = nudgeList.stream().map(n -> n.policyId).collect(Collectors.toSet());
        long nudgedThenRenewed = renewals.findByUserId(uid).stream().filter(h -> nudgedPolicies.contains(h.policyId) && r.has(h.renewedOn))
                .filter(h -> nudgeList.stream().anyMatch(n -> n.policyId.equals(h.policyId) && !LocalDate.ofInstant(n.sentAt, ZoneId.systemDefault()).isAfter(h.renewedOn)))
                .map(h -> h.policyId).distinct().count();

        Map<String, Object> totals = new LinkedHashMap<>();
        totals.put("due", events.size());
        totals.put("renewed", renewed);
        totals.put("lapsed", lapsed);
        totals.put("upcoming", upcoming);
        totals.put("retentionRate", retention);
        totals.put("renewedPremium", sum(events.stream().filter(e -> e.status().equals("RENEWED")).toList()));
        totals.put("lapsedPremium", sum(events.stream().filter(e -> e.status().equals("LAPSED")).toList()));
        totals.put("upcomingPremium", sum(events.stream().filter(e -> e.status().equals("UPCOMING")).toList()));
        totals.put("inForcePolicies", inForce.size());
        totals.put("inForcePremium", inForce.stream().map(p -> nz(p.premium)).reduce(BigDecimal.ZERO, BigDecimal::add));
        totals.put("inForceSumInsured", inForce.stream().map(p -> nz(p.sumInsured)).reduce(BigDecimal.ZERO, BigDecimal::add));
        totals.put("newPolicies", newBiz.size());
        totals.put("newPremium", newBiz.stream().map(p -> nz(p.premium)).reduce(BigDecimal.ZERO, BigDecimal::add));
        totals.put("clients", cl.size());
        totals.put("families", families.findByUserIdOrderByNameAsc(uid).size());
        totals.put("nudges", nudgeList.size());
        totals.put("nudgedPolicies", nudgedPolicies.size());
        totals.put("nudgedThenRenewed", nudgedThenRenewed);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("from", r.from()); out.put("to", r.to());
        out.put("totals", totals);
        out.put("monthly", monthly);
        out.put("byInsurer", byInsurer);
        out.put("byCategory", byCategory);
        out.put("topClients", topClients);
        out.put("topFamilies", topFamilies);
        out.put("nudgesByChannel", byChannel);
        out.put("lapsedList", events.stream().filter(e -> e.status().equals("LAPSED")).limit(20).toList());
        return out;
    }

    List<Event> events(Long uid, Range r, List<Policy> all, Map<Long, Policy> byId, Map<Long, Agency> ags, Map<Long, Client> cl, LocalDate today) {
        List<Event> ev = new ArrayList<>();
        for (PolicyRenewal h : renewals.findByUserId(uid)) {
            if (!r.has(h.previousExpiry)) continue;
            Policy p = byId.get(h.policyId);
            Client c = cl.get(h.clientId);
            Agency a = ags.get(h.agencyId);
            ev.add(new Event(h.previousExpiry, "RENEWED", h.policyId, h.clientId, c == null ? "(deleted)" : c.fullName,
                    c == null || c.family == null ? null : c.family.name, a == null ? null : nm(a),
                    h.policyType == null ? null : label(PolicyType.valueOf(h.policyType)), p == null ? null : p.productName,
                    p == null ? null : p.policyNumber, h.premium, h.renewedOn, p == null ? null : p.lastNudgedAt, p == null ? 0 : p.nudgeCount));
        }
        for (Policy p : all) {
            if (!r.has(p.expiryDate)) continue;
            String st = p.expiryDate.isBefore(today) ? "LAPSED" : "UPCOMING";
            ev.add(new Event(p.expiryDate, st, p.id, p.client.id, p.client.fullName, p.client.family == null ? null : p.client.family.name,
                    nm(p.agency), label(p.policyType), p.productName, p.policyNumber, p.premium, null, p.lastNudgedAt, p.nudgeCount));
        }
        ev.sort(Comparator.comparing(Event::dueDate));
        return ev;
    }

    // ------------------------------------------------------------ exports

    public byte[] csv(Long uid, Range r) {
        List<Policy> all = views.decorate(policies.findByUserId(uid), uid);
        List<Event> ev = events(uid, r, all, all.stream().collect(Collectors.toMap(p -> p.id, p -> p)),
                agencies.findAll().stream().collect(Collectors.toMap(a -> a.id, a -> a)),
                clients.findByUserId(uid).stream().collect(Collectors.toMap(c -> c.id, c -> c)), LocalDate.now());
        StringBuilder sb = new StringBuilder("\uFEFF");
        sb.append("Due date,Month,Status,Client,Family,Insurer,Category,Policy name,Policy number,Premium,Renewed on,Last nudged,Nudges\r\n");
        for (Event e : ev) {
            sb.append(String.join(",", List.of(
                    e.dueDate().toString(), e.dueDate().format(MON), e.status(), q(e.clientName()), q(e.familyName()), q(e.insurer()),
                    q(e.category()), q(e.productName()), q(e.policyNumber()), e.premium() == null ? "" : e.premium().toPlainString(),
                    e.renewedOn() == null ? "" : e.renewedOn().toString(),
                    e.lastNudgedAt() == null ? "" : LocalDateTime.ofInstant(e.lastNudgedAt(), ZoneId.systemDefault()).toLocalDate().toString(),
                    String.valueOf(e.nudgeCount())))).append("\r\n");
        }
        return sb.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8);
    }

    @SuppressWarnings("unchecked")
    public byte[] xlsx(Long uid, Range r, String agentName) throws IOException {
        Map<String, Object> rep = build(uid, r);
        List<Policy> all = views.decorate(policies.findByUserId(uid), uid);
        List<Event> ev = events(uid, r, all, all.stream().collect(Collectors.toMap(p -> p.id, p -> p)),
                agencies.findAll().stream().collect(Collectors.toMap(a -> a.id, a -> a)),
                clients.findByUserId(uid).stream().collect(Collectors.toMap(c -> c.id, c -> c)), LocalDate.now());
        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            Styles st = new Styles(wb);
            Map<String, Object> t = (Map<String, Object>) rep.get("totals");

            Sheet s = wb.createSheet("Summary");
            Row title = s.createRow(0);
            cell(title, 0, "Insurewise report", st.title);
            s.addMergedRegion(new CellRangeAddress(0, 0, 0, 3));
            cell(s.createRow(1), 0, (agentName == null ? "" : agentName + " · ") + r.from().format(D) + " – " + r.to().format(D), st.muted);
            Object[][] kv = {
                    {"Renewals due", t.get("due"), null}, {"Renewed", t.get("renewed"), null}, {"Lapsed", t.get("lapsed"), null},
                    {"Upcoming", t.get("upcoming"), null},
                    {"Retention rate", t.get("retentionRate") == null ? null : ((Double) t.get("retentionRate")) / 100.0, st.pct},
                    {"Premium renewed", t.get("renewedPremium"), st.money}, {"Premium lapsed", t.get("lapsedPremium"), st.money},
                    {"Premium upcoming", t.get("upcomingPremium"), st.money}, {"In-force policies", t.get("inForcePolicies"), null},
                    {"In-force premium", t.get("inForcePremium"), st.money}, {"In-force sum insured", t.get("inForceSumInsured"), st.money},
                    {"New policies in range", t.get("newPolicies"), null}, {"New premium in range", t.get("newPremium"), st.money},
                    {"Clients", t.get("clients"), null}, {"Families", t.get("families"), null}, {"Nudges sent", t.get("nudges"), null},
                    {"Nudged then renewed", t.get("nudgedThenRenewed"), null}};
            int i = 3;
            for (Object[] row : kv) {
                Row rr = s.createRow(i++);
                cell(rr, 0, (String) row[0], st.label);
                val(rr, 1, row[1], row[2] == null ? st.num : (CellStyle) row[2]);
            }
            s.setColumnWidth(0, 28 * 256); s.setColumnWidth(1, 18 * 256);

            table(wb, st, "Monthly", new String[]{"Month", "Due", "Renewed", "Lapsed", "Upcoming", "Premium renewed", "Nudges"},
                    ((List<Map<String, Object>>) rep.get("monthly")).stream().map(m -> new Object[]{
                            YearMonth.parse((String) m.get("month")).atDay(1).format(MON), m.get("due"), m.get("renewed"), m.get("lapsed"),
                            m.get("upcoming"), m.get("renewedPremium"), m.get("nudges")}).toList(), Set.of(5));
            table(wb, st, "By insurer", new String[]{"Insurer", "Policies", "Premium", "Sum insured", "Share of premium"},
                    ((List<Map<String, Object>>) rep.get("byInsurer")).stream().map(m -> new Object[]{m.get("name"), m.get("count"),
                            m.get("premium"), m.get("sumInsured"), ((Double) m.get("share")) / 100.0}).toList(), Set.of(2, 3), Set.of(4));
            table(wb, st, "By category", new String[]{"Category", "Policies", "Premium", "Sum insured", "Share of premium"},
                    ((List<Map<String, Object>>) rep.get("byCategory")).stream().map(m -> new Object[]{m.get("name"), m.get("count"),
                            m.get("premium"), m.get("sumInsured"), ((Double) m.get("share")) / 100.0}).toList(), Set.of(2, 3), Set.of(4));
            table(wb, st, "Top clients", new String[]{"Client", "Family", "Policies", "In-force premium"},
                    ((List<Map<String, Object>>) rep.get("topClients")).stream().map(m -> new Object[]{m.get("name"), m.get("familyName"),
                            m.get("policies"), m.get("premium")}).toList(), Set.of(3));
            table(wb, st, "Top families", new String[]{"Family", "Members", "Policies", "In-force premium"},
                    ((List<Map<String, Object>>) rep.get("topFamilies")).stream().map(m -> new Object[]{m.get("name"), m.get("members"),
                            m.get("policies"), m.get("premium")}).toList(), Set.of(3));
            table(wb, st, "Renewal detail", new String[]{"Due date", "Status", "Client", "Family", "Insurer", "Category", "Policy name",
                            "Policy number", "Premium", "Renewed on", "Last nudged", "Nudges"},
                    ev.stream().map(e -> new Object[]{e.dueDate(), e.status(), e.clientName(), e.familyName(), e.insurer(), e.category(),
                            e.productName(), e.policyNumber(), e.premium(), e.renewedOn(),
                            e.lastNudgedAt() == null ? null : LocalDate.ofInstant(e.lastNudgedAt(), ZoneId.systemDefault()), e.nudgeCount()}).toList(), Set.of(8));
            wb.write(bos);
            return bos.toByteArray();
        }
    }

    @SafeVarargs
    private static void table(Workbook wb, Styles st, String name, String[] head, List<Object[]> rows, Set<Integer> moneyCols, Set<Integer>... pctCols) {
        Sheet s = wb.createSheet(name);
        Row h = s.createRow(0);
        for (int c = 0; c < head.length; c++) cell(h, c, head[c], st.head);
        int r = 1;
        for (Object[] row : rows) {
            Row rr = s.createRow(r++);
            for (int c = 0; c < row.length; c++) {
                boolean pct = pctCols.length > 0 && pctCols[0].contains(c);
                val(rr, c, row[c], moneyCols.contains(c) ? st.money : pct ? st.pct : row[c] instanceof LocalDate ? st.date : st.num);
            }
        }
        s.createFreezePane(0, 1);
        if (r > 1) s.setAutoFilter(new CellRangeAddress(0, r - 1, 0, head.length - 1));
        for (int c = 0; c < head.length; c++) {
            int max = head[c].length();
            for (Object[] row : rows) if (row[c] != null) max = Math.max(max, String.valueOf(row[c]).length());
            s.setColumnWidth(c, Math.min(50, max + 4) * 256);
        }
    }

    private static void cell(Row r, int c, String v, CellStyle s) { Cell x = r.createCell(c); x.setCellValue(v); if (s != null) x.setCellStyle(s); }

    private static void val(Row r, int c, Object v, CellStyle s) {
        Cell x = r.createCell(c);
        if (v == null) { x.setBlank(); return; }
        if (v instanceof Number n) { x.setCellValue(n.doubleValue()); x.setCellStyle(s); }
        else if (v instanceof LocalDate d) { x.setCellValue(d); x.setCellStyle(s); }
        else x.setCellValue(String.valueOf(v));
    }

    static final class Styles {
        final CellStyle title, muted, label, head, money, pct, num, date;
        Styles(Workbook wb) {
            DataFormat df = wb.createDataFormat();
            Font tf = wb.createFont(); tf.setBold(true); tf.setFontHeightInPoints((short) 16);
            title = wb.createCellStyle(); title.setFont(tf);
            Font mf = wb.createFont(); mf.setColor(IndexedColors.GREY_50_PERCENT.getIndex());
            muted = wb.createCellStyle(); muted.setFont(mf);
            Font bf = wb.createFont(); bf.setBold(true);
            label = wb.createCellStyle(); label.setFont(bf);
            Font hf = wb.createFont(); hf.setBold(true); hf.setColor(IndexedColors.WHITE.getIndex());
            head = wb.createCellStyle(); head.setFont(hf);
            head.setFillForegroundColor(IndexedColors.ROYAL_BLUE.getIndex()); head.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            money = wb.createCellStyle(); money.setDataFormat(df.getFormat("[$₹-4009] #,##,##0"));
            pct = wb.createCellStyle(); pct.setDataFormat(df.getFormat("0.0%"));
            num = wb.createCellStyle();
            date = wb.createCellStyle(); date.setDataFormat(df.getFormat("dd-mmm-yyyy"));
        }
    }

    // ------------------------------------------------------------ helpers
    private static List<Map<String, Object>> group(List<Policy> ps, java.util.function.Function<Policy, String> key,
                                                   java.util.function.Function<Policy, String> color) {
        Map<String, List<Policy>> g = ps.stream().collect(Collectors.groupingBy(key));
        BigDecimal total = ps.stream().map(p -> nz(p.premium)).reduce(BigDecimal.ZERO, BigDecimal::add);
        List<Map<String, Object>> out = new ArrayList<>();
        g.forEach((k, list) -> {
            BigDecimal prem = list.stream().map(p -> nz(p.premium)).reduce(BigDecimal.ZERO, BigDecimal::add);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("name", k);
            m.put("color", color.apply(list.get(0)));
            m.put("count", list.size());
            m.put("premium", prem);
            m.put("sumInsured", list.stream().map(p -> nz(p.sumInsured)).reduce(BigDecimal.ZERO, BigDecimal::add));
            m.put("share", total.signum() == 0 ? 0.0 : prem.multiply(BigDecimal.valueOf(100)).divide(total, 1, RoundingMode.HALF_UP).doubleValue());
            out.add(m);
        });
        out.sort((x, y) -> ((BigDecimal) y.get("premium")).compareTo((BigDecimal) x.get("premium")));
        return out;
    }

    static String label(PolicyType t) {
        String s = t.name().toLowerCase(Locale.ROOT).replace('_', ' ');
        return Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }
    static String nm(Agency a) { return a.shortName != null ? a.shortName : a.name; }
    static BigDecimal nz(BigDecimal b) { return b == null ? BigDecimal.ZERO : b; }
    static long count(List<Event> ev, String st) { return ev.stream().filter(e -> e.status().equals(st)).count(); }
    static BigDecimal sum(List<Event> ev) { return ev.stream().map(e -> nz(e.premium())).reduce(BigDecimal.ZERO, BigDecimal::add); }
    static String q(String s) {
        if (s == null) return "";
        String v = s.replace("\"", "\"\"");
        if (!v.isEmpty() && "=+-@".indexOf(v.charAt(0)) >= 0) v = "'" + v; // CSV formula-injection guard
        return "\"" + v + "\"";
    }
}
