package com.insurewise.ocr;

import com.fasterxml.jackson.databind.JsonNode;
import com.insurewise.model.PolicyType;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.StringJoiner;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Turns Gemini's JSON into the same Parsed shape the review form already uses,
 * normalising dates to ISO, amounts to numbers, and insurer/type to app values.
 */
public final class GeminiPolicyMapper {
    private GeminiPolicyMapper() {}

    static final String SOURCE = "AI reader";
    static final double CONF = 0.9;
    static final Pattern TITLE = Pattern.compile("(?i)^(mr|mrs|ms|miss|master|dr|shri|smt|m/?s)\\.?\\s+");

    public static PolicyParser.Parsed map(JsonNode n) {
        Map<String, PolicyParser.Field> f = new LinkedHashMap<>();
        if (n == null || !n.isObject()) return new PolicyParser.Parsed(f, List.of(), null);

        putName(f, "fullName", text(n, "fullName"));
        putDate(f, "dob", firstText(n, "dob"));
        putMobile(f, text(n, "mobile"));
        putEmail(f, text(n, "email"));
        putString(f, "address", text(n, "address"));
        putString(f, "productName", text(n, "productName", "planName", "product", "plan"));
        putString(f, "policyNumber", cleanPolicy(text(n, "policyNumber")));
        putDate(f, "startDate", firstText(n, "startDate"));
        putDate(f, "expiryDate", firstText(n, "expiryDate", "endDate"));
        putDate(f, "renewalDate", firstText(n, "renewalDate"));
        if (!f.containsKey("expiryDate") && f.containsKey("renewalDate")) {
            f.put("expiryDate", f.get("renewalDate"));
        }
        if (!f.containsKey("renewalDate") && f.containsKey("expiryDate")) {
            f.put("renewalDate", new PolicyParser.Field(f.get("expiryDate").value(), 0.8, SOURCE));
        }
        putAmount(f, "premium", n.get("premium"));
        putAmount(f, "sumInsured", n.has("sumInsured") ? n.get("sumInsured") : n.get("sumAssured"));
        putVehicle(f, text(n, "vehicleNumber", "vehicleNo", "registrationNumber"));

        InsurerProfile insurer = InsurerProfile.match(text(n, "insurer"));
        if (insurer != null) {
            f.put("insurer", new PolicyParser.Field(insurer.shortName(), CONF, SOURCE));
        } else if (text(n, "insurer") != null) {
            f.put("insurer", new PolicyParser.Field(text(n, "insurer"), 0.7, SOURCE));
        }

        String type = mapPolicyType(text(n, "policyType"), text(n, "productName"), text(n, "vehicleNumber"));
        if (type != null) f.put("policyType", new PolicyParser.Field(type, CONF, SOURCE));

        List<PolicyParser.Member> members = members(n.path("members"));
        if (members.isEmpty() && n.has("membersCovered") && n.get("membersCovered").isArray()) {
            members = members(n.get("membersCovered"));
        }
        String covered = text(n, "membersCovered");
        if (covered != null) f.put("membersCovered", new PolicyParser.Field(covered, CONF, SOURCE));
        else if (!members.isEmpty()) {
            StringJoiner sj = new StringJoiner(", ");
            for (PolicyParser.Member m : members) {
                sj.add(m.name() + (m.relation() != null ? " (" + cap(m.relation()) + ")" : ""));
            }
            f.put("membersCovered", new PolicyParser.Field(sj.toString(), 0.85, SOURCE));
        }
        if (!f.containsKey("dob") && !members.isEmpty()) {
            for (PolicyParser.Member m : members) {
                if (m.dob() != null && (m.relation() == null || m.relation().equalsIgnoreCase("self") || m.relation().equalsIgnoreCase("proposer"))) {
                    f.put("dob", new PolicyParser.Field(m.dob(), 0.85, SOURCE));
                    break;
                }
            }
        }
        return new PolicyParser.Parsed(f, members, insurer);
    }

    static List<PolicyParser.Member> members(JsonNode arr) {
        List<PolicyParser.Member> out = new ArrayList<>();
        if (arr == null || !arr.isArray()) return out;
        for (JsonNode m : arr) {
            if (m == null || !m.isObject()) continue;
            String name = cleanName(text(m, "name"));
            if (name == null) continue;
            String rel = text(m, "relation");
            if (rel != null) rel = rel.trim();
            String dob = null;
            LocalDate d = PolicyParser.parseDate(firstText(m, "dob"));
            if (d != null) dob = d.toString();
            Integer age = null;
            if (m.hasNonNull("age") && m.get("age").isNumber()) {
                int a = m.get("age").asInt();
                if (a >= 0 && a <= 120) age = a;
            }
            out.add(new PolicyParser.Member(name, rel, dob, age));
        }
        return out;
    }

    static void putName(Map<String, PolicyParser.Field> f, String key, String raw) {
        String v = cleanName(raw);
        if (v != null) f.put(key, new PolicyParser.Field(v, CONF, SOURCE));
    }

    static String cleanName(String raw) {
        if (raw == null) return null;
        String v = raw.trim().replaceAll("\\s+", " ");
        v = TITLE.matcher(v).replaceFirst("");
        v = v.replaceAll("\\s+", " ").trim();
        return v.length() < 2 ? null : v;
    }

    static void putString(Map<String, PolicyParser.Field> f, String key, String raw) {
        if (raw == null) return;
        String v = raw.trim().replaceAll("\\s+", " ");
        if (!v.isEmpty() && !v.equalsIgnoreCase("null")) f.put(key, new PolicyParser.Field(v, CONF, SOURCE));
    }

    static void putEmail(Map<String, PolicyParser.Field> f, String raw) {
        if (raw == null) return;
        String v = raw.trim();
        if (v.contains("@") && v.length() >= 5) f.put("email", new PolicyParser.Field(v, CONF, SOURCE));
    }

    static void putMobile(Map<String, PolicyParser.Field> f, String raw) {
        if (raw == null) return;
        String d = raw.replaceAll("\\D", "");
        if (d.length() >= 12 && d.startsWith("91")) d = d.substring(d.length() - 10);
        else if (d.length() > 10) d = d.substring(d.length() - 10);
        if (d.length() == 10 && d.charAt(0) >= '6') f.put("mobile", new PolicyParser.Field(d, CONF, SOURCE));
        else if (d.length() >= 8) f.put("mobile", new PolicyParser.Field(d, 0.7, SOURCE));
    }

    static void putDate(Map<String, PolicyParser.Field> f, String key, String raw) {
        LocalDate d = PolicyParser.parseDate(raw);
        if (d != null) f.put(key, new PolicyParser.Field(d.toString(), CONF, SOURCE));
    }

    static void putAmount(Map<String, PolicyParser.Field> f, String key, JsonNode node) {
        BigDecimal v = amount(node);
        if (v != null) f.put(key, new PolicyParser.Field(v, CONF, SOURCE));
    }

    static BigDecimal amount(JsonNode node) {
        if (node == null || node.isNull() || node.isMissingNode()) return null;
        if (node.isNumber()) {
            BigDecimal v = node.decimalValue();
            return v.compareTo(BigDecimal.ZERO) <= 0 ? null : strip(v);
        }
        String s = node.asText(null);
        if (s == null || s.isBlank()) return null;
        s = s.trim();
        Matcher m = Pattern.compile("(?i)(?:rs\\.?|inr|₹)?\\s*([\\d][\\d,]*(?:\\.\\d{1,2})?)\\s*(lakhs?|lacs?|lakh|crores?|cr\\b)?").matcher(s);
        if (m.find()) return PolicyParser.amount(m.group(1), m.group(2));
        try {
            return strip(new BigDecimal(s.replace(",", "").replaceAll("[^0-9.\\-]", "")));
        } catch (Exception e) {
            return null;
        }
    }

    static BigDecimal strip(BigDecimal v) {
        if (v == null) return null;
        v = v.stripTrailingZeros();
        return v.scale() < 0 ? v.setScale(0) : v;
    }

    static void putVehicle(Map<String, PolicyParser.Field> f, String raw) {
        if (raw == null) return;
        String v = raw.trim().toUpperCase(Locale.ROOT).replaceAll("[\\s\\-]+", "");
        if (v.length() >= 6 && v.length() <= 14 && v.matches("(?i)[A-Z]{2}\\d{1,2}[A-Z]{0,3}\\d{1,4}")) {
            f.put("vehicleNumber", new PolicyParser.Field(v, CONF, SOURCE));
        } else if (v.length() >= 6) {
            f.put("vehicleNumber", new PolicyParser.Field(raw.trim().toUpperCase(Locale.ROOT), 0.75, SOURCE));
        }
    }

    static String mapPolicyType(String raw, String product, String vehicle) {
        if (raw != null) {
            String t = raw.trim().toUpperCase(Locale.ROOT).replace('-', '_').replace(' ', '_');
            t = t.replace("__", "_");
            if (t.contains("TOP_UP") || t.contains("TOPUP") || t.equals("SUPER_SURPLUS")) return PolicyType.HEALTH_TOP_UP.name();
            if (t.contains("PERSONAL_ACCIDENT") || t.equals("PA") || t.endsWith("_PA")) return PolicyType.PA.name();
            if (t.contains("LIFE")) return PolicyType.LIFE.name();
            if (t.contains("MOTOR") || t.contains("VEHICLE") || t.contains("CAR") || t.contains("TWO_WHEELER")) return PolicyType.MOTOR.name();
            if (t.contains("TRAVEL")) return PolicyType.TRAVEL.name();
            if (t.contains("WAREHOUSE") || t.contains("GODOWN")) return PolicyType.WAREHOUSE.name();
            if (t.contains("FIRE") || t.contains("SHOP")) return PolicyType.FIRE.name();
            if (t.contains("HOME") || t.contains("HOUSE") || t.contains("GRIHA")) return PolicyType.HOME.name();
            if (t.contains("HEALTH") || t.contains("MEDICLAIM")) return PolicyType.HEALTH.name();
            for (PolicyType pt : PolicyType.values()) if (pt.name().equals(t)) return pt.name();
        }
        if (vehicle != null && !vehicle.isBlank()) return PolicyType.MOTOR.name();
        if (product != null && !product.isBlank()) {
            Map<String, PolicyParser.Field> tmp = new LinkedHashMap<>();
            tmp.put("productName", new PolicyParser.Field(product, 1, SOURCE));
            PolicyParser.category(product.toLowerCase(Locale.ROOT), tmp);
            if (tmp.containsKey("policyType")) return String.valueOf(tmp.get("policyType").value());
        }
        return null;
    }

    static String text(JsonNode n, String... keys) {
        for (String k : keys) {
            if (n == null || !n.has(k) || n.get(k).isNull()) continue;
            JsonNode v = n.get(k);
            if (v.isTextual() || v.isNumber()) {
                String s = v.asText().trim();
                if (!s.isEmpty() && !s.equalsIgnoreCase("null") && !s.equals("-")) return s;
            }
        }
        return null;
    }

    static String firstText(JsonNode n, String... keys) { return text(n, keys); }

    static String cleanPolicy(String v) {
        if (v == null) return null;
        String s = v.trim().replaceAll("\\s+", "");
        return s.isEmpty() ? null : s;
    }

    static String cap(String s) {
        if (s == null || s.isEmpty()) return s;
        return Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }
}
