package com.insurewise.ocr;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.*;

class GeminiPolicyMapperTest {
    static final ObjectMapper OM = new ObjectMapper();

    static Object v(PolicyParser.Parsed p, String k) {
        return p.fields().containsKey(k) ? p.fields().get(k).value() : null;
    }

    PolicyParser.Parsed map(String json) throws Exception {
        return GeminiPolicyMapper.map(OM.readTree(json));
    }

    @Test
    void normalisesCareFamilyFloater() throws Exception {
        String json = """
                {
                  "fullName": "Mr. Chandrakant Tadoba Bamane",
                  "dob": "14/03/1968",
                  "mobile": "+91 99204 56789",
                  "email": "c.bamane1968@gmail.com",
                  "address": "Flat 1202, Lodha Aqua, Kandivali West, Mumbai 400067",
                  "insurer": "Care Health Insurance Limited",
                  "productName": "Care Supreme",
                  "policyType": "health",
                  "policyNumber": "CS-1029384756",
                  "startDate": "29/11/2026",
                  "expiryDate": "28/11/2027",
                  "premium": "21,240.00",
                  "sumInsured": "10 lakh",
                  "members": [
                    {"name": "Chandrakant Tadoba Bamane", "relation": "Self", "dob": "14/03/1968", "age": 58},
                    {"name": "Sunita Chandrakant Bamane", "relation": "Spouse", "dob": "05/07/1971", "age": 55}
                  ]
                }
                """;
        PolicyParser.Parsed p = map(json);
        assertEquals("care", p.insurer().key());
        assertEquals("Care Health", v(p, "insurer"));
        assertEquals("Chandrakant Tadoba Bamane", v(p, "fullName"));
        assertEquals("9920456789", v(p, "mobile"));
        assertEquals("1968-03-14", String.valueOf(v(p, "dob")));
        assertEquals(LocalDate.of(2027, 11, 28).toString(), String.valueOf(v(p, "expiryDate")));
        assertEquals(LocalDate.of(2026, 11, 29).toString(), String.valueOf(v(p, "startDate")));
        assertEquals(0, new BigDecimal("1000000").compareTo((BigDecimal) v(p, "sumInsured")));
        assertEquals(0, new BigDecimal("21240").compareTo((BigDecimal) v(p, "premium")));
        assertEquals("HEALTH", v(p, "policyType"));
        assertEquals("CS-1029384756", v(p, "policyNumber"));
        assertEquals(2, p.members().size());
        assertEquals("Spouse", p.members().get(1).relation());
    }

    @Test
    void mapsNumericAmountsAndIsoDates() throws Exception {
        String json = """
                {"fullName":"Ananya Rajesh Mehta","insurer":"HDFC ERGO","policyType":"HEALTH",
                 "startDate":"2027-01-15","expiryDate":"2028-01-14","premium":22349.20,"sumInsured":1500000,
                 "policyNumber":"2856204511876600000"}
                """;
        PolicyParser.Parsed p = map(json);
        assertEquals("hdfc", p.insurer().key());
        assertEquals("2027-01-15", String.valueOf(v(p, "startDate")));
        assertEquals("2028-01-14", String.valueOf(v(p, "expiryDate")));
        assertEquals(0, new BigDecimal("1500000").compareTo((BigDecimal) v(p, "sumInsured")));
        assertEquals(0, new BigDecimal("22349.20").compareTo((BigDecimal) v(p, "premium")));
    }

    @Test
    void mapsPolicyTypeSynonymsAndVehicle() throws Exception {
        PolicyParser.Parsed pa = map("""
                {"policyType":"Personal Accident","fullName":"Ravi Kumar","insurer":"Tata AIG"}
                """);
        assertEquals("PA", v(pa, "policyType"));
        assertEquals("tata", pa.insurer().key());

        PolicyParser.Parsed top = map("""
                {"policyType":"super top-up","productName":"Medisure Super Top Up","insurer":"HDFC ERGO"}
                """);
        assertEquals("HEALTH_TOP_UP", v(top, "policyType"));

        PolicyParser.Parsed motor = map("""
                {"policyType":"Private Car","vehicleNumber":"MH-12-AB-1234","insurer":"Bajaj Allianz"}
                """);
        assertEquals("MOTOR", v(motor, "policyType"));
        assertEquals("MH12AB1234", v(motor, "vehicleNumber"));
        assertEquals("bajaj", motor.insurer().key());
    }

    @Test
    void usesRenewalDateWhenExpiryMissing() throws Exception {
        PolicyParser.Parsed p = map("""
                {"fullName":"Test","renewalDate":"15 January 2027"}
                """);
        assertEquals("2027-01-15", String.valueOf(v(p, "expiryDate")));
        assertEquals("2027-01-15", String.valueOf(v(p, "renewalDate")));
    }

    @Test
    void ignoresEmptyAndNullFields() throws Exception {
        PolicyParser.Parsed p = map("""
                {"fullName":null,"mobile":"","email":"not-an-email","policyType":"-","insurer":null}
                """);
        assertNull(v(p, "fullName"));
        assertNull(v(p, "mobile"));
        assertNull(v(p, "email"));
        assertNull(p.insurer());
    }

    @Test
    void mapsNivaBupaAlias() throws Exception {
        PolicyParser.Parsed p = map("""
                {"insurer":"Max Bupa Health Insurance","policyType":"HEALTH"}
                """);
        assertEquals("niva", p.insurer().key());
        assertEquals("Niva Bupa", v(p, "insurer"));
    }
}
