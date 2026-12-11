package com.insurewise.ocr;

import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/** Insurer-specific hints: names, web domains, product names and policy number formats. */
public record InsurerProfile(String key, String shortName, List<String> aliases, List<String> domains,
                             List<String> products, List<Pattern> policyNumberPatterns) {

    static InsurerProfile of(String key, String shortName, List<String> aliases, List<String> domains,
                             List<String> products, String... policyNoRegex) {
        return new InsurerProfile(key, shortName, aliases, domains, products,
                java.util.Arrays.stream(policyNoRegex).map(r -> Pattern.compile(r, Pattern.CASE_INSENSITIVE)).toList());
    }

    public static final List<InsurerProfile> ALL = List.of(
        of("care", "Care Health", List.of("care health insurance", "care health", "care insurance", "religare health"),
            List.of("careinsurance.com", "carehealthinsurance.com"),
            List.of("Care Supreme", "Care Advantage", "Care Enhance", "Care Plus", "Care Senior", "Care Freedom", "Care Classic", "Care Heart", "Care Joy"),
            "(?:policy\\s*(?:no|number)\\.?\\s*[:\\-]?\\s*)((?:CS|CA|CE|CH)?-?\\d{8,12})"),
        of("hdfc", "HDFC ERGO", List.of("hdfc ergo", "hdfc-ergo", "hdfcergo"), List.of("hdfcergo.com"),
            List.of("my:Optima Secure", "Optima Secure", "Optima Restore", "Optima Super Secure", "Medisure Super Top Up", "my:health Medisure Super Top Up",
                "Energy", "Easy Health", "Home Shield", "Bharat Griha Raksha", "Private Car Comprehensive", "Two Wheeler Comprehensive"),
            "(?:policy\\s*(?:no|number)\\.?[\\s:\\-,|.;_]*)(\\d{4}(?:\\s?\\d{3,4}){2,4})", "\\b(HE-[A-Z]{3,4}-[\\d\\-]{6,14})\\b"),
        of("tata", "Tata AIG", List.of("tata aig", "tata-aig", "tataaig"), List.of("tataaig.com"),
            List.of("Auto Secure Private Car", "Auto Secure", "Medicare Premier", "Medicare Plus", "Medicare", "Travel Guard", "Accident Guard Plus", "Accident Guard", "Comprehensive Motor Policy"),
            "\\b(\\d{10}\\s?/\\s?\\d{2})\\b", "\\b(TA-[A-Z]{2,4}-\\d{6,10})\\b"),
        of("bajaj", "Bajaj Allianz", List.of("bajaj allianz", "bajaj general", "bajaj alliance"), List.of("bajajallianz.co.in", "bajajallianz.com"),
            List.of("Health Guard", "Travel Prime", "My Home Insurance", "Two Wheeler Package", "Private Car Package", "Extra Care Plus", "Global Health Care"),
            "\\b(OG-\\d{2}-\\d{4}-\\d{4}-\\d{8})\\b", "\\b(BA-[A-Z0-9]{2,5}-\\d{6,10})\\b"),
        of("generali", "Generali Central", List.of("generali central", "future generali", "generali"), List.of("generalicentral.com", "futuregenerali.in"),
            List.of("Health Total", "Health Absolute", "Private Car Package", "Shop Owner's Package", "Shopkeeper's Package"),
            "\\b(GC-[A-Z]{2,5}-\\d{5,10})\\b"),
        of("nic", "National Insurance", List.of("national insurance company", "national insurance co", "national insurance"), List.of("nic.co.in", "nationalinsurance.nic.co.in"),
            List.of("Bharat Sookshma Udyam Suraksha", "Bharat Laghu Udyam Suraksha", "National Parivar Mediclaim", "National Mediclaim", "Warehouse Package Policy", "Standard Fire and Special Perils"),
            "\\b(NIC-[A-Z]{2,5}-\\d{4,10})\\b", "\\b(\\d{6}/\\d{2}/\\d{2}/\\d{2}/\\d{8})\\b"),
        of("icici", "ICICI Lombard", List.of("icici lombard"), List.of("icicilombard.com"),
            List.of("Elevate", "Complete Health Insurance", "iHealth", "Health AdvantEdge", "Health Booster"),
            "\\b(\\d{4}/\\d{7,10}/\\d{2}/\\d{3})\\b", "\\b(IL-[A-Z]{2,4}-\\d{6,10})\\b"),
        of("star", "Star Health", List.of("star health and allied", "star health"), List.of("starhealth.in"),
            List.of("Family Health Optima", "Super Surplus", "Star Comprehensive", "Young Star", "Senior Citizens Red Carpet", "Medi Classic"),
            "\\b(P/\\d{6}/\\d{2}/\\d{4}/\\d{6,8})\\b", "\\b(SH-[A-Z]{2,4}-\\d{6,10})\\b"),
        of("niva", "Niva Bupa", List.of("niva bupa", "max bupa"), List.of("nivabupa.com"),
            List.of("ReAssure 2.0", "ReAssure", "Health Companion", "Aspire", "Health Recharge")),
        of("newindia", "New India Assurance", List.of("new india assurance"), List.of("newindia.co.in"),
            List.of("New India Mediclaim", "New India Floater Mediclaim", "Asha Kiran"))
    );


    /** Best-matching insurer for a company name (or a short snippet of policy text). */
    public static InsurerProfile match(String nameOrText) {
        if (nameOrText == null || nameOrText.isBlank()) return null;
        String raw = nameOrText.trim();
        String lower = raw.toLowerCase(Locale.ROOT);
        for (InsurerProfile p : ALL) {
            if (p.shortName().equalsIgnoreCase(raw) || p.key().equalsIgnoreCase(raw)) return p;
        }
        InsurerProfile best = null;
        int bestLen = 0;
        for (InsurerProfile p : ALL) {
            String sn = p.shortName().toLowerCase(Locale.ROOT);
            if (lower.contains(sn) && sn.length() > bestLen) { best = p; bestLen = sn.length(); }
            for (String a : p.aliases()) {
                if ((lower.contains(a) || a.contains(lower)) && a.length() > bestLen) { best = p; bestLen = a.length(); }
            }
        }
        return best;
    }

}
