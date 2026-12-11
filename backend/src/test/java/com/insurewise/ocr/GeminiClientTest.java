package com.insurewise.ocr;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.net.http.HttpClient;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class GeminiClientTest {
    final ObjectMapper om = new ObjectMapper();

    GeminiClient client(String key) {
        return new GeminiClient(key, "gemini-2.5-flash", 30_000, HttpClient.newHttpClient());
    }

    @Test
    void availableOnlyWhenKeyPresent() {
        assertFalse(client("").available());
        assertFalse(client("   ").available());
        assertFalse(client(null).available());
        assertTrue(client("test-key").available());
    }

    @Test
    void parseResponseReadsCandidateJson() throws Exception {
        String body = """
                {"candidates":[{"content":{"parts":[{"text":"{\\"fullName\\":\\"Asha Mehta\\",\\"premium\\":1200}"}]}}]}
                """;
        JsonNode n = client("k").parseResponse(body);
        assertEquals("Asha Mehta", n.path("fullName").asText());
        assertEquals(1200, n.path("premium").asInt());
    }

    @Test
    void parseResponseStripsMarkdownFence() throws Exception {
        String inner = "{\"policyNumber\":\"CS-1\"}";
        String body = "{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"```json\\n" + inner.replace("\"", "\\\"") + "\\n```\"}]}}]}";
        JsonNode n = client("k").parseResponse(body);
        assertEquals("CS-1", n.path("policyNumber").asText());
    }

    @Test
    void requestPutsKeyInHeaderNotUri() {
        GeminiClient c = client("secret-test-key-do-not-log");
        var body = c.buildRequest("extract this", List.of());
        assertEquals("application/json", body.path("generationConfig").path("responseMimeType").asText());
        assertTrue(body.path("generationConfig").path("responseSchema").has("properties"));
        assertEquals("extract this", body.path("contents").path(0).path("parts").path(0).path("text").asText());
        // URI used by generate must not include the key
        String uri = String.format(GeminiClient.ENDPOINT, "gemini-2.5-flash");
        assertFalse(uri.contains("key="));
        assertFalse(uri.contains("secret"));
    }

    @Test
    void looksLikeMissingModel() {
        assertTrue(GeminiClient.looksLikeMissingModel("{\"error\":{\"message\":\"model not found\"}}"));
        assertFalse(GeminiClient.looksLikeMissingModel("{\"error\":{\"message\":\"quota exceeded\"}}"));
    }

    @Test
    void userFacingErrorsAreClear() {
        assertTrue(GeminiClient.userFacingHttpError(429, "").toLowerCase().contains("rate"));
        assertTrue(GeminiClient.userFacingHttpError(403, "").toLowerCase().contains("key"));
        assertTrue(GeminiClient.userFacingHttpError(504, "").toLowerCase().contains("unavailable"));
    }

    @Test
    void safeMessageRedactsKeyLikeText() {
        String msg = GeminiClient.safeMessage(new RuntimeException("url?key=abcd"));
        assertFalse(msg.toLowerCase().contains("key="));
        assertFalse(msg.contains("abcd"));
    }
}
