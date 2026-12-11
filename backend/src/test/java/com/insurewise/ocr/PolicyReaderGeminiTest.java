package com.insurewise.ocr;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.insurewise.model.Agency;
import com.insurewise.repo.AgencyRepository;
import com.insurewise.repo.ClientRepository;
import com.insurewise.repo.PolicyRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.Mockito.*;

class PolicyReaderGeminiTest {
    final ObjectMapper om = new ObjectMapper();
    TextExtractor extractor;
    GeminiClient gemini;
    AgencyRepository agencies;
    ClientRepository clients;
    PolicyRepository policies;
    PolicyReader reader;
    Agency care;

    @BeforeEach
    void setup() {
        extractor = mock(TextExtractor.class);
        gemini = mock(GeminiClient.class);
        agencies = mock(AgencyRepository.class);
        clients = mock(ClientRepository.class);
        policies = mock(PolicyRepository.class);
        reader = new PolicyReader(extractor, gemini, agencies, clients, policies);
        care = new Agency();
        care.id = 11L;
        care.name = "Care Health Insurance Limited";
        care.shortName = "Care Health";
        when(agencies.findAll()).thenReturn(List.of(care));
        when(clients.findByUserId(any())).thenReturn(List.of());
        when(policies.findByUserId(any())).thenReturn(List.of());
    }

    static final String CARE_TEXT = """
            Care Health Insurance Limited
            POLICY SCHEDULE - CARE SUPREME
            Policy Number CS-1029384756
            Proposer Name Mr. Chandrakant Tadoba Bamane
            Policy Period From 29/11/2026 To 28/11/2027
            Sum Insured Rs. 10,00,000
            Total Premium (incl. GST) Rs. 21,240.00
            """;

    TextExtractor.Prepared textPdf() {
        return new TextExtractor.Prepared(CARE_TEXT, true, true, 1, List.of(), List.of());
    }

    MockMultipartFile file(String name, String ct, String body) {
        return new MockMultipartFile("file", name, ct, body.getBytes(StandardCharsets.UTF_8));
    }

    @Test
    void usesGeminiOnPdfTextAndMapsInsurer() throws Exception {
        when(extractor.prepare(any(), any(), any())).thenReturn(textPdf());
        when(gemini.available()).thenReturn(true);
        when(gemini.extractFields(any(), any())).thenReturn(om.readTree("""
                {"fullName":"Mr. Chandrakant Tadoba Bamane","insurer":"Care Health Insurance Limited",
                 "policyNumber":"CS-1029384756","policyType":"HEALTH","expiryDate":"28/11/2027",
                 "premium":21240,"sumInsured":1000000}
                """));

        Map<String, Object> out = reader.read(file("care.pdf", "application/pdf", CARE_TEXT), 1L);
        assertEquals("GEMINI_PDF_TEXT", out.get("method"));
        @SuppressWarnings("unchecked") Map<String, PolicyParser.Field> fields = (Map<String, PolicyParser.Field>) out.get("fields");
        assertEquals("Chandrakant Tadoba Bamane", fields.get("fullName").value());
        assertEquals(11L, fields.get("agencyId").value());
        assertEquals("HEALTH", fields.get("policyType").value());
        assertEquals("2027-11-28", fields.get("expiryDate").value());
        assertEquals(0, new BigDecimal("1000000").compareTo((BigDecimal) fields.get("sumInsured").value()));
        verify(extractor, never()).extract(any(), any(), any());
        verify(gemini).extractFields(contains("Care Health"), any());
    }

    @Test
    void fallsBackToParserWhenGeminiFails() throws Exception {
        when(extractor.prepare(any(), any(), any())).thenReturn(textPdf());
        when(gemini.available()).thenReturn(true);
        when(gemini.extractFields(any(), any())).thenThrow(new java.io.IOException("AI reader timed out after 30 seconds."));
        when(extractor.extract(any(), any(), any())).thenReturn(
                new TextExtractor.Result(CARE_TEXT, TextExtractor.Method.PDF_TEXT, 1, List.of()));

        Map<String, Object> out = reader.read(file("care.pdf", "application/pdf", CARE_TEXT), 1L);
        assertEquals("PDF_TEXT", out.get("method"));
        @SuppressWarnings("unchecked") List<String> warnings = (List<String>) out.get("warnings");
        assertTrue(warnings.stream().anyMatch(w -> w.contains("basic reader")));
        @SuppressWarnings("unchecked") Map<String, PolicyParser.Field> fields = (Map<String, PolicyParser.Field>) out.get("fields");
        assertEquals("CS-1029384756", fields.get("policyNumber").value());
        verify(extractor).extract(any(), anyString(), any());
    }

    @Test
    void fallsBackWhenKeyMissing() throws Exception {
        when(extractor.prepare(any(), any(), any())).thenReturn(textPdf());
        when(gemini.available()).thenReturn(false);
        when(extractor.extract(any(), any(), any())).thenReturn(
                new TextExtractor.Result(CARE_TEXT, TextExtractor.Method.PDF_TEXT, 1, List.of()));

        Map<String, Object> out = reader.read(file("care.pdf", "application/pdf", CARE_TEXT), 1L);
        assertEquals("PDF_TEXT", out.get("method"));
        @SuppressWarnings("unchecked") List<String> warnings = (List<String>) out.get("warnings");
        assertTrue(warnings.stream().anyMatch(w -> w.contains("not configured")));
        verify(gemini, never()).extractFields(any(), any());
    }

    @Test
    void usesGeminiImageMethodForPhotos() throws Exception {
        byte[] jpeg = new byte[] { (byte) 0xFF, (byte) 0xD8, 1, 2, 3 };
        when(extractor.prepare(any(), any(), any())).thenReturn(
                new TextExtractor.Prepared("", false, false, 1, List.of(), List.of(jpeg)));
        when(gemini.available()).thenReturn(true);
        when(gemini.extractFields(any(), any())).thenReturn(om.readTree("""
                {"fullName":"Ananya Rajesh Mehta","insurer":"HDFC ERGO","policyType":"HEALTH","expiryDate":"2028-01-14"}
                """));
        // no Care agency for HDFC in this test; agencyId may be missing
        Map<String, Object> out = reader.read(file("scan.jpg", "image/jpeg", "xx"), 1L);
        assertEquals("GEMINI_IMAGE", out.get("method"));
        @SuppressWarnings("unchecked") Map<String, PolicyParser.Field> fields = (Map<String, PolicyParser.Field>) out.get("fields");
        assertEquals("Ananya Rajesh Mehta", fields.get("fullName").value());
        assertEquals("2028-01-14", fields.get("expiryDate").value());
    }
}
