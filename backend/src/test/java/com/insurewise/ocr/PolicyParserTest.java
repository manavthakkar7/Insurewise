package com.insurewise.ocr;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.*;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

class PolicyParserTest {
    static Object v(PolicyParser.Parsed p, String k) { return p.fields().containsKey(k) ? p.fields().get(k).value() : null; }

    @Test
    void careFamilyFloater() {
        String t = """
                Care Health Insurance Limited
                POLICY SCHEDULE - CARE SUPREME (Family Floater)
                Policy Number CS-1029384756
                Plan Name Care Supreme
                Proposer Name Mr. Chandrakant Tadoba Bamane
                Date of Birth 14/03/1968
                Mobile No. +91 99204 56789
                Email ID c.bamane1968@gmail.com
                Address Flat 1202, Lodha Aqua, Kandivali West, Mumbai 400067
                Policy Period From 29/11/2026 00:00 hrs To 28/11/2027 Midnight
                Sum Insured Rs. 10,00,000
                Total Premium (incl. GST) Rs. 21,240.00
                Details of Insured Persons
                Sr. Name of Insured Relationship DOB Age
                1 Chandrakant Tadoba Bamane Self 14/03/1968 58
                2 Sunita Chandrakant Bamane Spouse 05/07/1971 55
                Customer Care: 1800-102-4488
                """;
        PolicyParser.Parsed p = PolicyParser.parse(t, false);
        assertEquals("care", p.insurer().key());
        assertEquals("CS-1029384756", v(p, "policyNumber"));
        assertEquals("Chandrakant Tadoba Bamane", v(p, "fullName"));
        assertEquals("9920456789", v(p, "mobile"));
        assertEquals("1968-03-14", String.valueOf(v(p, "dob")));
        assertEquals(LocalDate.of(2027, 11, 28).toString(), String.valueOf(v(p, "expiryDate")));
        assertEquals(0, new BigDecimal("1000000").compareTo((BigDecimal) v(p, "sumInsured")));
        assertEquals(0, new BigDecimal("21240").compareTo((BigDecimal) v(p, "premium")));
        assertEquals("HEALTH", v(p, "policyType"));
        assertEquals(2, p.members().size());
    }

    @Test
    void hdfcSpacedPolicyNumberAndLakhAmounts() {
        String t = """
                HDFC ERGO General Insurance Company Limited
                Name of the Insured   Ms. Ananya Rajesh Mehta
                Policy No.  ,  2856 2045 1187 6600 000
                Product Name my:Optima Secure
                Period of Insurance 15-Jan-2027 to 14-Jan-2028
                Contact Number 98330 77121
                Basic Sum Insured INR 15 Lakh
                Total Premium INR 22,349.20
                For claims call 022 6234 6234
                """;
        PolicyParser.Parsed p = PolicyParser.parse(t, true);
        assertEquals("2856204511876600000", v(p, "policyNumber"));
        assertEquals("Ananya Rajesh Mehta", v(p, "fullName"));
        assertEquals("9833077121", v(p, "mobile"));
        assertEquals("2028-01-14", String.valueOf(v(p, "expiryDate")));
        assertEquals(0, new BigDecimal("1500000").compareTo((BigDecimal) v(p, "sumInsured")));
        assertTrue(p.fields().get("fullName").confidence() < 0.9, "OCR lowers confidence");
    }

    @Test
    void helplineIsNotTheClientsMobile() {
        PolicyParser.Parsed p = PolicyParser.parse("Tata AIG\nInsured Name: Farhan Shaikh\nToll free: 1800 266 7780\nAgent Mobile: 9920456789\n", false);
        assertNull(v(p, "mobile"));
        assertEquals("MOTOR".equals(v(p, "policyType")) || v(p, "policyType") == null, true);
    }

    @Test
    void dateFormats() {
        assertEquals(LocalDate.of(2027, 1, 15), PolicyParser.parseDate("15-Jan-2027"));
        assertEquals(LocalDate.of(2027, 1, 15), PolicyParser.parseDate("15/01/2027"));
        assertEquals(LocalDate.of(2027, 1, 15), PolicyParser.parseDate("2027-01-15"));
        assertEquals(LocalDate.of(2027, 1, 15), PolicyParser.parseDate("15 January 2027"));
    }

    /** End-to-end OCR of the scanned sample; skipped when Tesseract isn't installed. */
    @Test
    void scannedSampleReadsWithTesseract() throws Exception {
        Path img = Path.of("../samples/hdfc-optima-secure-scan.jpg");
        assumeTrue(Files.exists(img));
        TextExtractor x = new TextExtractor("./tessdata", "eng", 4);
        assumeTrue(x.ocrAvailable(), "tesseract not available");
        TextExtractor.Result r = x.extract(Files.readAllBytes(img), "scan.jpg", "image/jpeg");
        assertEquals(TextExtractor.Method.OCR_IMAGE, r.method());
        PolicyParser.Parsed p = PolicyParser.parse(r.text(), true);
        assertEquals("Ananya Rajesh Mehta", v(p, "fullName"));
        assertEquals("2028-01-14", String.valueOf(v(p, "expiryDate")));
    }
}
