package com.insurewise.ocr;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Turns policy-copy text into structured fields with a confidence (0..1) per field.
 * Combines insurer-specific hints (InsurerProfile) with generic label/value heuristics that cover
 * most Indian policy schedules. The output is always shown to the agent for review before saving.
 */
public final class PolicyParser {
    private PolicyParser() {}

    public record Field(Object value, double confidence, String source) {}

    public record Member(String name, String relation, String dob, Integer age) {}

    public record Parsed(Map<String, Field> fields, List<Member> members, InsurerProfile insurer) {}

    static final String MONTHS = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
    static final String DATE = "(\\d{1,2}[/.\\-]\\d{1,2}[/.\\-]\\d{2,4}|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}(?:st|nd|rd|th)?[\\s\\-/]*" + MONTHS
            + "[\\s,\\-/]*\\d{2,4}|" + MONTHS + "\\s+\\d{1,2},?\\s+\\d{4})";
    static final String AMOUNT = "(?:rs\\.?|inr|₹|r5\\.?)?\\s*([\\d][\\d,]*(?:\\.\\d{1,2})?)\\s*(lakhs?|lacs?|lakh|crores?|cr\\b)?";
    static final String SEP = "\\s*(?:[:\\-–]|\\.{2,})?\\s*";
    static final Pattern NEXT_LABEL = Pattern.compile("\\s{2,}|\\t| (?=(?:policy|date of|dob|d\\.o\\.b|mobile|phone|e-?mail|address|gender|age|relationship|sum insured|premium|plan|product|period|customer id|pan|gstin|nominee)\\b)", Pattern.CASE_INSENSITIVE);
    static final List<String> EXCLUDE_LINE = List.of("agent", "intermediary", "advisor", "broker", "branch", "toll", "helpline", "customer care",
            "customer service", "registered office", "regd. office", "regd office", "corporate office", "head office", "call us", "grievance", "claims", "irdai", "cin:", "uin");
    static final List<String> RELATIONS = List.of("self", "spouse", "wife", "husband", "son", "daughter", "father", "mother", "child", "brother", "sister", "father-in-law", "mother-in-law", "proposer");

    public static Parsed parse(String raw, boolean fromOcr) {
        String text = normalize(raw);
        String lower = text.toLowerCase(Locale.ROOT);
        String[] lines = text.split("\n");
        Map<String, Field> f = new LinkedHashMap<>();

        InsurerProfile insurer = detectInsurer(lower, f);
        policyNumber(text, lines, insurer, f);
        members(lines, f);
        @SuppressWarnings("unchecked") List<Member> members = f.containsKey("_members") ? (List<Member>) f.remove("_members").value() : List.of();
        name(text, lines, members, f);
        dob(text, members, f);
        mobile(lines, f);
        email(lines, f);
        address(lines, f);
        product(text, lower, insurer, f);
        category(lower, f);
        amounts(lines, f);
        dates(text, lines, f);
        if (!members.isEmpty()) {
            StringJoiner sj = new StringJoiner(", ");
            for (Member m : members) sj.add(m.name() + (m.relation() != null ? " (" + cap(m.relation()) + ")" : ""));
            f.put("membersCovered", new Field(sj.toString(), 0.8, "members table"));
        }
        if (fromOcr) f.replaceAll((k, v) -> new Field(v.value(), Math.round(v.confidence() * 0.9 * 100) / 100.0, v.source()));
        return new Parsed(f, members, insurer);
    }

    static String normalize(String s) {
        return s.replace("\r", "").replace('\u2013', '-').replace('\u2014', '-').replace('\u00A0', ' ')
                .replace("’", "'").replaceAll("[ \\t]+\\n", "\n").replaceAll("\\n{3,}", "\n\n");
    }

    // ---------------------------------------------------------------- insurer
    static InsurerProfile detectInsurer(String lower, Map<String, Field> f) {
        InsurerProfile best = null;
        int bestCount = 0;
        for (InsurerProfile p : InsurerProfile.ALL) {
            int c = 0;
            for (String a : p.aliases()) c += count(lower, a);
            for (String d : p.domains()) c += count(lower, d);
            if (c > bestCount) { best = p; bestCount = c; }
        }
        if (best != null) f.put("insurer", new Field(best.shortName(), bestCount >= 2 ? 0.95 : 0.8, "insurer name"));
        return best;
    }

    // ---------------------------------------------------------------- policy number
    static void policyNumber(String text, String[] lines, InsurerProfile insurer, Map<String, Field> f) {
        if (insurer != null) {
            for (Pattern p : insurer.policyNumberPatterns()) {
                Matcher m = p.matcher(text);
                while (m.find()) {
                    if (isPreviousPolicyLine(text, m.start())) continue;
                    f.put("policyNumber", new Field(cleanPolicyNo(m.group(1)), 0.95, insurer.shortName() + " format"));
                    return;
                }
            }
        }
        Pattern generic = Pattern.compile("(?i)(?:policy|certificate|cover\\s*note)\\s*(?:no|number|num|#)\\.?[\\s:\\-–,|.;_]*(\\d{3,6}(?: \\d{3,6}){1,5}\\b|[A-Z0-9][A-Z0-9/\\-]{4,34}[A-Z0-9])");
        Matcher m = generic.matcher(text);
        while (m.find()) {
            String v = cleanPolicyNo(m.group(1));
            if (v.replaceAll("\\D", "").length() < 4 || isPreviousPolicyLine(text, m.start())) continue;
            f.put("policyNumber", new Field(v, 0.9, "\"Policy No\" label"));
            return;
        }
    }

    static boolean isPreviousPolicyLine(String text, int pos) {
        int start = text.lastIndexOf('\n', pos) + 1;
        String before = text.substring(start, pos).toLowerCase(Locale.ROOT);
        return before.contains("previous") || before.contains("prev.") || before.contains("old ") || before.contains("expiring policy");
    }

    static String cleanPolicyNo(String v) {
        String s = v.trim().replaceAll("\\s+", "");
        long digits = s.chars().filter(Character::isDigit).count();
        if (digits >= s.length() * 0.6) s = s.replace('O', '0').replace('o', '0').replace('I', '1').replace('l', '1');
        return s;
    }

    // ---------------------------------------------------------------- members
    static void members(String[] lines, Map<String, Field> f) {
        List<Member> out = new ArrayList<>();
        Pattern header = Pattern.compile("(?i)(insured members|members covered|insured persons?|details of (the )?insured|persons? insured|insured person details|member details|insured details)");
        for (int i = 0; i < lines.length; i++) {
            if (!header.matcher(lines[i]).find()) continue;
            for (int j = i + 1; j < Math.min(lines.length, i + 16); j++) {
                String l = lines[j].trim();
                if (l.isEmpty()) { if (!out.isEmpty()) break; else continue; }
                String low = l.toLowerCase(Locale.ROOT);
                if (!out.isEmpty() && (low.startsWith("sum insured") || low.startsWith("premium") || low.startsWith("nominee") || low.startsWith("coverage") || low.contains("total"))) break;
                String rel = null;
                int relAt = -1;
                for (String r : RELATIONS) {
                    Matcher rm = Pattern.compile("(?i)\\b" + Pattern.quote(r) + "\\b").matcher(l);
                    if (rm.find() && (relAt < 0 || rm.start() < relAt)) { rel = r; relAt = rm.start(); }
                }
                if (rel == null) continue;
                String name = l.substring(0, relAt).replaceAll("^\\s*\\d+[.)]?\\s*", "").replaceAll("(?i)^(mr|mrs|ms|miss|master|dr|shri|smt)\\.?\\s+", "").replaceAll("[^A-Za-z .']", " ").trim().replaceAll("\\s+", " ");
                if (name.length() < 3 || name.toLowerCase(Locale.ROOT).matches(".*\\b(name|relationship|member)\\b.*")) continue;
                Matcher dm = Pattern.compile("(?i)" + DATE).matcher(l);
                String dob = null;
                if (dm.find()) { LocalDate d = parseDate(dm.group(1)); if (d != null) dob = d.toString(); }
                Integer age = null;
                Matcher am = Pattern.compile("(?i)\\b(\\d{1,3})\\s*(?:yrs?|years?|y)\\b").matcher(l.substring(relAt));
                if (am.find()) age = Integer.parseInt(am.group(1));
                out.add(new Member(titleCase(name), rel.toLowerCase(Locale.ROOT), dob, age));
            }
            if (!out.isEmpty()) break;
        }
        if (!out.isEmpty()) f.put("_members", new Field(out, 1, "members"));
    }

    // ---------------------------------------------------------------- person
    static void name(String text, String[] lines, List<Member> members, Map<String, Field> f) {
        String[][] labels = {
            {"name of (?:the )?insured(?: person)?", "0.9"}, {"insured(?:'s)? name", "0.9"}, {"name of (?:the )?proposer", "0.9"},
            {"proposer(?:'s)? name", "0.9"}, {"policy ?holder(?:'s)? name", "0.9"}, {"name of (?:the )?policy ?holder", "0.9"},
            {"customer name", "0.85"}, {"policy ?holder", "0.8"}, {"proposer", "0.75"}, {"insured", "0.7"}, {"name", "0.65"}};
        for (String[] l : labels) {
            boolean generic = Double.parseDouble(l[1]) < 0.85;
            Pattern p = Pattern.compile("(?im)^[^\\n]{0,40}?\\b" + l[0] + (generic ? "\\s*[:\\-]" : SEP) + "\\s*(?:(?:mr|mrs|ms|miss|dr|shri|smt)\\.?\\s+)?([A-Za-z][A-Za-z .']{2,60})");
            Matcher m = p.matcher(text);
            while (m.find()) {
                String line = lineAt(text, m.start()).toLowerCase(Locale.ROOT);
                if (excluded(line)) continue;
                String v = cut(m.group(1)).replaceAll("\\s+", " ").trim();
                if (v.length() < 3 || v.toLowerCase(Locale.ROOT).matches("(members?|details|person|address|name|of|the)( .*)?")
                        || v.toLowerCase(Locale.ROOT).matches(".*\\b(relationship|relation|dob|age|gender|sr|sl|s\\.no)\\b.*")) continue;
                double conf = Double.parseDouble(l[1]);
                for (Member mem : members) if (mem.name().equalsIgnoreCase(v)) conf = Math.min(0.97, conf + 0.07);
                f.put("fullName", new Field(titleCase(v), conf, "\"" + l[0].replaceAll("\\(.*?\\)|\\?|:", "").replace("\\b", "") + "\" label"));
                return;
            }
        }
        for (Member mem : members) if ("self".equals(mem.relation()) || "proposer".equals(mem.relation())) {
            f.put("fullName", new Field(mem.name(), 0.75, "members table (Self)")); return;
        }
    }

    static void dob(String text, List<Member> members, Map<String, Field> f) {
        Matcher m = Pattern.compile("(?i)(?:date of birth|d\\.?o\\.?b\\.?|birth date)" + SEP + DATE).matcher(text);
        while (m.find()) {
            if (excluded(lineAt(text, m.start()).toLowerCase(Locale.ROOT))) continue;
            LocalDate d = parseDate(m.group(1));
            if (d != null && d.isBefore(LocalDate.now())) { f.put("dob", new Field(d.toString(), 0.9, "\"Date of Birth\" label")); return; }
        }
        for (Member mem : members) if (("self".equals(mem.relation()) || "proposer".equals(mem.relation())) && mem.dob() != null) {
            f.put("dob", new Field(mem.dob(), 0.75, "members table (Self)")); return;
        }
    }

    static void mobile(String[] lines, Map<String, Field> f) {
        Pattern labeled = Pattern.compile("(?i)(?:mobile|mob|cell|phone|contact|tel)(?:\\s*(?:no|number|num))?\\.?" + SEP + "(?:\\+?91[\\s\\-]?|0)?([6-9]\\d{4}[\\s\\-]?\\d{5})");
        Pattern any = Pattern.compile("(?<![\\d])(?:\\+?91[\\s\\-]?)?([6-9]\\d{4}[\\s\\-]?\\d{5})(?![\\d])");
        for (String l : lines) {
            if (excluded(l.toLowerCase(Locale.ROOT))) continue;
            Matcher m = labeled.matcher(l);
            if (m.find()) { f.put("mobile", new Field(m.group(1).replaceAll("\\D", ""), 0.9, "\"Mobile\" label")); return; }
        }
        for (String l : lines) {
            if (excluded(l.toLowerCase(Locale.ROOT))) continue;
            Matcher m = any.matcher(l);
            if (m.find()) { f.put("mobile", new Field(m.group(1).replaceAll("\\D", ""), 0.5, "10-digit number")); return; }
        }
    }

    static void email(String[] lines, Map<String, Field> f) {
        Pattern p = Pattern.compile("([A-Za-z0-9._%+\\-]+@[A-Za-z0-9.\\-]+\\.[A-Za-z]{2,})");
        Set<String> insurerDomains = new HashSet<>();
        for (InsurerProfile ip : InsurerProfile.ALL) insurerDomains.addAll(ip.domains());
        String fallback = null;
        for (String l : lines) {
            String low = l.toLowerCase(Locale.ROOT);
            if (excluded(low)) continue;
            Matcher m = p.matcher(l);
            while (m.find()) {
                String e = m.group(1).replaceAll("\\.$", "");
                String el = e.toLowerCase(Locale.ROOT);
                String domain = el.substring(el.indexOf('@') + 1);
                if (insurerDomains.stream().anyMatch(domain::endsWith) || el.matches("^(care|customercare|support|noreply|no-reply|service|services|claims|grievance|info|help)@.*")) continue;
                if (low.matches(".*\\be-?mail.*")) { f.put("email", new Field(e, 0.9, "\"Email\" label")); return; }
                if (fallback == null) fallback = e;
            }
        }
        if (fallback != null) f.put("email", new Field(fallback, 0.6, "email address"));
    }

    static void address(String[] lines, Map<String, Field> f) {
        Pattern p = Pattern.compile("(?i)^\\s*(?:insured(?:'s)?\\s+|proposer(?:'s)?\\s+|communication\\s+|correspondence\\s+|residential\\s+|mailing\\s+|permanent\\s+)?address(?:\\s+of\\s+(?:the\\s+)?(?:insured|proposer))?" + SEP + "(.*)$");
        for (int i = 0; i < lines.length; i++) {
            String low = lines[i].toLowerCase(Locale.ROOT);
            if (excluded(low)) continue;
            Matcher m = p.matcher(lines[i]);
            if (!m.find()) continue;
            StringBuilder sb = new StringBuilder(m.group(1).trim());
            for (int j = i + 1; j < Math.min(lines.length, i + 4) && !sb.toString().matches(".*\\b\\d{6}\\b.*"); j++) {
                String next = lines[j].trim();
                if (next.isEmpty() || next.contains(":") || excluded(next.toLowerCase(Locale.ROOT))) break;
                sb.append(sb.length() > 0 ? ", " : "").append(next);
            }
            String v = sb.toString().replaceAll("\\s+", " ").replaceAll(",\\s*,", ",").trim();
            if (v.length() < 8) continue;
            v = v.replaceFirst("^[^A-Za-z0-9]+", "");
            f.put("address", new Field(v, v.matches(".*\\b\\d{6}\\b.*") ? 0.85 : 0.65, "\"Address\" label"));
            return;
        }
    }

    // ---------------------------------------------------------------- product / category
    static void product(String text, String lower, InsurerProfile insurer, Map<String, Field> f) {
        List<InsurerProfile> order = new ArrayList<>();
        if (insurer != null) order.add(insurer);
        order.addAll(InsurerProfile.ALL);
        String best = null;
        for (InsurerProfile ip : order) {
            for (String prod : ip.products()) if (lower.contains(prod.toLowerCase(Locale.ROOT)) && (best == null || prod.length() > best.length())) best = prod;
            if (best != null) break;
        }
        if (best != null) { f.put("productName", new Field(best, 0.9, "known product name")); return; }
        Matcher m = Pattern.compile("(?im)\\b(?:product name|plan name|name of (?:the )?(?:product|plan|policy)|product|plan|policy name|policy type)" + SEP + "([A-Za-z][A-Za-z0-9 :&'\\-+]{2,60})").matcher(text);
        while (m.find()) {
            String v = cut(m.group(1)).trim();
            if (v.length() >= 3 && !v.toLowerCase(Locale.ROOT).startsWith("no")) { f.put("productName", new Field(v, 0.7, "\"Product/Plan\" label")); return; }
        }
    }

    static void category(String lower, Map<String, Field> f) {
        String product = f.containsKey("productName") ? String.valueOf(f.get("productName").value()).toLowerCase(Locale.ROOT) : "";
        String[][] rules = {
            {"HEALTH_TOP_UP", "super top up|super top-up|top up|top-up|topup|surplus|enhance|booster|recharge"},
            {"PA", "personal accident|accident guard|accident shield"},
            {"MOTOR", "motor|private car|two wheeler|two-wheeler|vehicle|registration no|idv|engine no|chassis|auto secure"},
            {"TRAVEL", "travel|overseas|trip|passport|visa"},
            {"WAREHOUSE", "warehouse|godown"},
            {"FIRE", "fire|sookshma|laghu udyam|burglary|special perils|shop owner|shopkeeper"},
            {"HOME", "home shield|home insurance|householder|griha|dwelling|my home|home"},
            {"LIFE", "term life|life insurance|term plan"},
            {"HEALTH", "health|mediclaim|hospitali[sz]ation|medical|optima|medicare|floater|care supreme|care advantage|elevate"}};
        for (String[] r : rules) if (!product.isEmpty() && Pattern.compile("\\b(" + r[1] + ")\\b").matcher(product).find()) {
            f.put("policyType", new Field(r[0], 0.9, "product name")); return;
        }
        String bestType = null; int bestScore = 0;
        for (String[] r : rules) {
            Matcher m = Pattern.compile("\\b(" + r[1] + ")\\b").matcher(lower);
            int c = 0; while (m.find() && c < 20) c++;
            if (r[0].equals("HEALTH")) c = c / 2; // health words appear in many non-health schedules
            if (c > bestScore) { bestScore = c; bestType = r[0]; }
        }
        if (bestType != null) f.put("policyType", new Field(bestType, bestScore >= 3 ? 0.75 : 0.55, "keywords"));
    }

    // ---------------------------------------------------------------- amounts
    static void amounts(String[] lines, Map<String, Field> f) {
        Pattern si = Pattern.compile("(?i)(total sum insured|basic sum insured|sum insured|sum assured|insured declared value|\\bidv\\b|cover(?:age)? amount|\\bS\\.?I\\.?\\b)" + SEP + "(?:\\(.*?\\)\\s*)?" + AMOUNT);
        BigDecimal siVal = null; double siConf = 0; String siSrc = null;
        for (String l : lines) {
            Matcher m = si.matcher(l);
            while (m.find()) {
                BigDecimal v = amount(m.group(2), m.group(3));
                if (v == null || v.compareTo(BigDecimal.valueOf(10000)) < 0) continue;
                double c = m.group(1).toLowerCase(Locale.ROOT).startsWith("total") ? 0.9 : 0.85;
                if (siVal == null || c > siConf || (c == siConf && v.compareTo(siVal) > 0)) { siVal = v; siConf = c; siSrc = m.group(1); }
            }
        }
        if (siVal != null) f.put("sumInsured", new Field(siVal, siConf, "\"" + siSrc.trim() + "\" label"));

        String[][] premiumLabels = {
            {"total premium(?: payable| paid| amount)?(?:\\s*\\((?:incl|including)[^)]*\\))?", "0.9"},
            {"premium payable|final premium|gross premium|total amount (?:paid|payable)|amount paid|renewal premium", "0.88"},
            {"premium(?: amount)?\\s*\\((?:incl|including)[^)]*\\)", "0.85"},
            {"net premium|premium(?: amount)?", "0.65"}};
        for (String[] pl : premiumLabels) {
            Pattern p = Pattern.compile("(?i)(" + pl[0] + ")" + SEP + AMOUNT);
            for (String l : lines) {
                if (l.toLowerCase(Locale.ROOT).contains("previous")) continue;
                Matcher m = p.matcher(l);
                if (m.find()) {
                    BigDecimal v = amount(m.group(2), m.group(3));
                    if (v != null && v.compareTo(BigDecimal.valueOf(100)) >= 0 && v.compareTo(BigDecimal.valueOf(10_000_000)) < 0) {
                        f.put("premium", new Field(v, Double.parseDouble(pl[1]), "\"" + m.group(1).trim() + "\" label"));
                        return;
                    }
                }
            }
        }
    }

    static BigDecimal amount(String num, String unit) {
        try {
            BigDecimal v = new BigDecimal(num.replace(",", ""));
            if (unit != null) {
                String u = unit.toLowerCase(Locale.ROOT);
                if (u.startsWith("la")) v = v.multiply(BigDecimal.valueOf(100_000));
                else if (u.startsWith("cr")) v = v.multiply(BigDecimal.valueOf(10_000_000));
            }
            return v.stripTrailingZeros().scale() < 0 ? v.setScale(0) : v;
        } catch (Exception e) {
            return null;
        }
    }

    // ---------------------------------------------------------------- dates
    static void dates(String text, String[] lines, Map<String, Field> f) {
        Pattern period = Pattern.compile("(?is)(?:period of insurance|policy period|insurance period|period of cover|period)" + SEP
                + "(?:from\\s*)?(?:\\d{1,2}[:.]\\d{2}\\s*(?:hrs|am|pm)?\\s*(?:of|on)?\\s*)?" + DATE
                + "[^\\n]{0,40}?\\b(?:to|till|until|upto)\\b\\s*(?:midnight\\s*(?:of|on)?\\s*)?(?:\\d{1,2}[:.]\\d{2}\\s*(?:hrs|am|pm)?\\s*(?:of|on)?\\s*)?" + DATE);
        Matcher pm = period.matcher(text);
        LocalDate start = null, end = null;
        double conf = 0;
        String src = null;
        if (pm.find()) { start = parseDate(pm.group(1)); end = parseDate(pm.group(2)); conf = 0.95; src = "\"Period of insurance\""; }
        if (start == null) {
            Matcher m = Pattern.compile("(?i)(?:policy start date|start date|commencement date|inception date|risk start date|valid from|effective date|from date|date of commencement)" + SEP + "(?:\\d{1,2}[:.]\\d{2}\\s*(?:hrs)?\\s*(?:of|on)?\\s*)?" + DATE).matcher(text);
            if (m.find()) { start = parseDate(m.group(1)); conf = 0.9; src = "\"Start date\""; }
        }
        if (end == null) {
            Matcher m = Pattern.compile("(?i)(?:policy expiry date|policy end date|expiry date|date of expiry|end date|valid till|valid upto|valid up to|expiring on|expires on|risk end date|to date)" + SEP + "(?:midnight\\s*(?:of|on)?\\s*)?" + DATE).matcher(text);
            if (m.find()) { end = parseDate(m.group(1)); conf = Math.max(conf, 0.9); src = src == null ? "\"Expiry date\"" : src; }
        }
        if (start == null && end == null) {
            // fallback: spread of all non-birth dates
            List<LocalDate> all = new ArrayList<>();
            for (String l : lines) {
                String low = l.toLowerCase(Locale.ROOT);
                if (low.contains("birth") || low.contains("dob") || low.contains("issued") || low.contains("issue date") || low.contains("receipt")) continue;
                Matcher dm = Pattern.compile("(?i)" + DATE).matcher(l);
                while (dm.find()) { LocalDate d = parseDate(dm.group(1)); if (d != null && d.getYear() > 2000) all.add(d); }
            }
            Collections.sort(all);
            if (all.size() >= 2) { start = all.get(0); end = all.get(all.size() - 1); conf = 0.45; src = "dates found in document"; }
            else if (all.size() == 1) { end = all.get(0); conf = 0.4; src = "only date found"; }
        }
        if (start != null && end != null && end.isBefore(start)) { LocalDate t = start; start = end; end = t; }
        if (start != null && end != null) {
            long days = ChronoUnit.DAYS.between(start, end);
            if (days < 25 || days > 3 * 366 + 2) conf = Math.min(conf, 0.6);
        }
        if (start != null) f.put("startDate", new Field(start.toString(), conf, src));
        if (end != null) f.put("expiryDate", new Field(end.toString(), conf, src));
        Matcher rm = Pattern.compile("(?i)(?:renewal due date|renewal date|due date for renewal|renew by|renewal due on)" + SEP + DATE).matcher(text);
        if (rm.find() && parseDate(rm.group(1)) != null) f.put("renewalDate", new Field(parseDate(rm.group(1)).toString(), 0.9, "\"Renewal date\" label"));
        else if (end != null) f.put("renewalDate", new Field(end.toString(), Math.min(conf, 0.8), "expiry date"));
    }

    public static LocalDate parseDate(String s) {
        if (s == null) return null;
        String t = s.trim().replaceAll("(?i)(\\d)(st|nd|rd|th)", "$1").replaceAll("[,]", " ").replaceAll("\\s+", " ");
        try {
            if (t.matches("\\d{4}-\\d{2}-\\d{2}")) return LocalDate.parse(t);
            Matcher m = Pattern.compile("(\\d{1,2})[/.\\-](\\d{1,2})[/.\\-](\\d{2,4})").matcher(t);
            if (m.matches()) {
                int d = Integer.parseInt(m.group(1)), mo = Integer.parseInt(m.group(2)), y = Integer.parseInt(m.group(3));
                if (y < 100) y += y > 60 ? 1900 : 2000;
                if (mo > 12 && d <= 12) { int x = d; d = mo; mo = x; }
                return LocalDate.of(y, mo, d);
            }
            m = Pattern.compile("(?i)(\\d{1,2})[\\s\\-/]*([a-z]{3,9})[\\s\\-/]*(\\d{2,4})").matcher(t);
            if (m.matches()) return LocalDate.of(year(m.group(3)), month(m.group(2)), Integer.parseInt(m.group(1)));
            m = Pattern.compile("(?i)([a-z]{3,9}) (\\d{1,2}) (\\d{4})").matcher(t);
            if (m.matches()) return LocalDate.of(year(m.group(3)), month(m.group(1)), Integer.parseInt(m.group(2)));
        } catch (Exception ignored) {}
        return null;
    }

    static int year(String y) { int v = Integer.parseInt(y); return v < 100 ? v + (v > 60 ? 1900 : 2000) : v; }

    static int month(String m) {
        String k = m.toLowerCase(Locale.ROOT).substring(0, 3);
        int i = List.of("jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec").indexOf(k);
        if (i < 0) throw new IllegalArgumentException(m);
        return i + 1;
    }

    // ---------------------------------------------------------------- helpers
    static boolean excluded(String lowerLine) {
        for (String e : EXCLUDE_LINE) if (lowerLine.contains(e)) return true;
        return false;
    }

    static String lineAt(String text, int pos) {
        int s = text.lastIndexOf('\n', pos) + 1;
        int e = text.indexOf('\n', pos);
        return text.substring(s, e < 0 ? text.length() : e);
    }

    static String cut(String v) {
        Matcher m = NEXT_LABEL.matcher(v);
        return m.find() ? v.substring(0, m.start()) : v;
    }

    static int count(String hay, String needle) {
        int c = 0, i = 0;
        while ((i = hay.indexOf(needle, i)) >= 0) { c++; i += needle.length(); }
        return c;
    }

    static String titleCase(String s) {
        StringBuilder sb = new StringBuilder();
        for (String w : s.trim().split("\\s+")) {
            if (w.isEmpty()) continue;
            if (sb.length() > 0) sb.append(' ');
            sb.append(w.length() <= 1 ? w.toUpperCase(Locale.ROOT) : Character.toUpperCase(w.charAt(0)) + w.substring(1).toLowerCase(Locale.ROOT));
        }
        return sb.toString();
    }

    static String cap(String s) { return s.isEmpty() ? s : Character.toUpperCase(s.charAt(0)) + s.substring(1); }

    static final DateTimeFormatter ISO = DateTimeFormatter.ISO_LOCAL_DATE;
}
