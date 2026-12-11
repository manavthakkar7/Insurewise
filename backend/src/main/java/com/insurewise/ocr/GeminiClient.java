package com.insurewise.ocr;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;

/**
 * Calls Gemini generateContent in JSON mode and returns structured policy fields.
 * The API key is read from gemini.api-key / GEMINI_API_KEY and is never logged.
 */
@Service
public class GeminiClient {
    private static final Logger log = LoggerFactory.getLogger(GeminiClient.class);
    /** 2.5/2.0 Flash are no longer available to new keys as of 1 Dec 2026; 3.5 Flash-Lite is the working free-tier default. */
    static final String DEFAULT_MODEL = "gemini-3.5-flash-lite";
    static final List<String> FALLBACK_MODELS = List.of("gemini-3.8-flash", "gemini-3.5-flash");
    static final String ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent";

    private final String apiKey;
    private final String model;
    private final Duration timeout;
    private final HttpClient http;
    private final ObjectMapper mapper;

    @Autowired
    public GeminiClient(@Value("${gemini.api-key:}") String apiKey,
                        @Value("${gemini.model:" + DEFAULT_MODEL + "}") String model,
                        @Value("${gemini.timeout-ms:30000}") long timeoutMs) {
        this(apiKey, model, timeoutMs, HttpClient.newBuilder()
                .connectTimeout(Duration.ofMillis(Math.max(1_000, Math.min(timeoutMs, 30_000))))
                .build());
    }

    GeminiClient(String apiKey, String model, long timeoutMs, HttpClient http) {
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.model = (model == null || model.isBlank()) ? DEFAULT_MODEL : model.trim();
        this.timeout = Duration.ofMillis(timeoutMs <= 0 ? 30_000 : timeoutMs);
        this.http = http;
        this.mapper = new ObjectMapper();
    }

    public boolean available() {
        return !apiKey.isBlank();
    }

    /**
     * Sends document text and/or page images to Gemini and returns the parsed JSON object.
     * @throws IOException on transport or parse failure
     */
    public JsonNode extractFields(String documentText, List<byte[]> jpegPages) throws IOException {
        if (!available()) throw new IllegalStateException("AI reader is not configured.");
        String prompt = buildPrompt(documentText);
        List<String> candidates = new java.util.ArrayList<>();
        candidates.add(model);
        for (String fallback : FALLBACK_MODELS) if (!candidates.contains(fallback)) candidates.add(fallback);
        IOException last = null;
        for (int i = 0; i < candidates.size(); i++) {
            String name = candidates.get(i);
            try {
                return generate(name, prompt, jpegPages);
            } catch (ModelNotFound e) {
                last = e;
                if (i + 1 < candidates.size()) {
                    log.warn("Gemini model {} was not available; trying {}.", name, candidates.get(i + 1));
                    continue;
                }
                throw e;
            }
        }
        throw last != null ? last : new IOException("AI reader failed.");
    }

    JsonNode generate(String modelName, String prompt, List<byte[]> jpegPages) throws IOException {
        ObjectNode body = buildRequest(prompt, jpegPages == null ? List.of() : jpegPages);
        byte[] payload = mapper.writeValueAsBytes(body);
        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(String.format(ENDPOINT, modelName)))
                .timeout(timeout)
                .header("Content-Type", "application/json")
                .header("x-goog-api-key", apiKey)
                .POST(HttpRequest.BodyPublishers.ofByteArray(payload))
                .build();
        HttpResponse<String> res;
        try {
            res = http.send(req, HttpResponse.BodyHandlers.ofString());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IOException("AI reader was interrupted.", e);
        } catch (java.net.http.HttpTimeoutException e) {
            throw new IOException("AI reader timed out after " + timeout.toSeconds() + " seconds.", e);
        } catch (IOException e) {
            throw new IOException("Could not reach the AI reader: " + safeMessage(e), e);
        }
        int status = res.statusCode();
        String resBody = res.body() == null ? "" : res.body();
        if (status == 404 && looksLikeMissingModel(resBody)) {
            throw new ModelNotFound(modelName);
        }
        if (status < 200 || status >= 300) {
            log.warn("Gemini generateContent failed: HTTP {}", status);
            throw new IOException(userFacingHttpError(status, resBody));
        }
        return parseResponse(resBody);
    }

    ObjectNode buildRequest(String prompt, List<byte[]> jpegPages) {
        ObjectNode root = mapper.createObjectNode();
        ArrayNode contents = root.putArray("contents");
        ObjectNode content = contents.addObject();
        ArrayNode parts = content.putArray("parts");
        parts.addObject().put("text", prompt);
        if (jpegPages != null) {
            for (byte[] jpeg : jpegPages) {
                if (jpeg == null || jpeg.length == 0) continue;
                ObjectNode inline = parts.addObject().putObject("inlineData");
                inline.put("mimeType", "image/jpeg");
                inline.put("data", java.util.Base64.getEncoder().encodeToString(jpeg));
            }
        }
        ObjectNode gen = root.putObject("generationConfig");
        gen.put("temperature", 0);
        gen.put("responseMimeType", "application/json");
        gen.set("responseSchema", responseSchema());
        return root;
    }

    ObjectNode responseSchema() {
        ObjectNode schema = mapper.createObjectNode();
        schema.put("type", "OBJECT");
        ObjectNode props = schema.putObject("properties");
        stringProp(props, "fullName", "Proposer's or primary insured's full name, without titles.");
        stringProp(props, "dob", "Date of birth as YYYY-MM-DD.");
        stringProp(props, "mobile", "Client's mobile number, not a helpline.");
        stringProp(props, "email", "Client's email address.");
        stringProp(props, "address", "Client's correspondence address, not a registered office.");
        stringProp(props, "insurer", "Insurance company name, e.g. Care Health, HDFC ERGO, Niva Bupa.");
        stringProp(props, "productName", "Product or plan name.");
        stringProp(props, "policyType", "Exactly one of HEALTH, HEALTH_TOP_UP, LIFE, MOTOR, TRAVEL, FIRE, WAREHOUSE, HOME, PA.");
        stringProp(props, "policyNumber", "Current policy number, not a previous one.");
        stringProp(props, "startDate", "Policy start / inception date as YYYY-MM-DD.");
        stringProp(props, "expiryDate", "Policy end / expiry / renewal-due date as YYYY-MM-DD.");
        stringProp(props, "renewalDate", "Renewal due date as YYYY-MM-DD, if different from expiry.");
        props.putObject("premium").put("type", "NUMBER").put("description", "Total premium payable in INR, not a string.");
        props.putObject("sumInsured").put("type", "NUMBER").put("description", "Sum insured / IDV in INR, not a string.");
        stringProp(props, "vehicleNumber", "Vehicle registration number, for motor policies only.");
        stringProp(props, "membersCovered", "Short summary of insured members if a table is present.");
        ObjectNode members = props.putObject("members");
        members.put("type", "ARRAY");
        ObjectNode item = members.putObject("items");
        item.put("type", "OBJECT");
        ObjectNode mp = item.putObject("properties");
        stringProp(mp, "name", "Member full name.");
        stringProp(mp, "relation", "Relation to proposer, e.g. Self, Spouse, Son, Daughter.");
        stringProp(mp, "dob", "Member date of birth as YYYY-MM-DD.");
        mp.putObject("age").put("type", "INTEGER");
        return schema;
    }

    static void stringProp(ObjectNode props, String name, String description) {
        props.putObject(name).put("type", "STRING").put("description", description);
    }

    static String buildPrompt(String documentText) {
        StringBuilder sb = new StringBuilder();
        sb.append("You are reading an Indian insurance policy schedule (a policy copy).\n");
        sb.append("Extract the fields in the schema. Follow these rules strictly:\n");
        sb.append("- Dates must be ISO (YYYY-MM-DD). Interpret numeric dates as day/month/year unless clearly year-first.\n");
        sb.append("- Amounts must be numbers in Indian rupees. Convert lakh/lac to x100000 and crore to x10000000. No currency symbols or commas.\n");
        sb.append("- fullName is the proposer's or primary insured's name, without titles (Mr, Mrs, Ms, M/s, Dr, Shri, Smt).\n");
        sb.append("- policyType must be exactly one of: HEALTH, HEALTH_TOP_UP, LIFE, MOTOR, TRAVEL, FIRE, WAREHOUSE, HOME, PA. Use PA for personal accident. Use HEALTH_TOP_UP for super top-up or top-up plans.\n");
        sb.append("- insurer is the insurance company, not the agent, broker or intermediary.\n");
        sb.append("- vehicleNumber is the registration number for motor policies only.\n");
        sb.append("- members are insured persons (name, relation, DOB, age).\n");
        sb.append("- Use null for anything not clearly present. Do not invent values.\n");
        sb.append("- Ignore helplines, toll-free numbers, agent/intermediary phones, and registered/corporate office addresses.\n");
        sb.append("- Prefer the current policy number, not a previous policy number.\n");
        if (documentText != null && !documentText.isBlank()) {
            String text = documentText;
            if (text.length() > 40_000) text = text.substring(0, 40_000);
            sb.append("\nThe following text was extracted from the document:\n\n").append(text);
        } else {
            sb.append("\nThe document images are attached. Extract the policy fields from them.\n");
        }
        return sb.toString();
    }

    JsonNode parseResponse(String body) throws IOException {
        JsonNode root;
        try {
            root = mapper.readTree(body);
        } catch (Exception e) {
            throw new IOException("AI reader returned a response that was not valid JSON.", e);
        }
        JsonNode err = root.path("error");
        if (err.isObject() && !err.path("message").asText("").isBlank()) {
            throw new IOException(userFacingHttpError(err.path("code").asInt(0), body));
        }
        JsonNode parts = root.path("candidates").path(0).path("content").path("parts");
        StringBuilder text = new StringBuilder();
        if (parts.isArray()) {
            for (JsonNode p : parts) {
                if (p.hasNonNull("text")) text.append(p.get("text").asText());
            }
        }
        String json = text.toString().trim();
        if (json.isEmpty()) throw new IOException("AI reader returned an empty result.");
        if (json.startsWith("```")) {
            int start = json.indexOf('\n');
            int end = json.lastIndexOf("```");
            if (start > 0 && end > start) json = json.substring(start + 1, end).trim();
        }
        try {
            JsonNode parsed = mapper.readTree(json);
            if (!parsed.isObject()) throw new IOException("AI reader returned JSON that was not an object.");
            return parsed;
        } catch (IOException e) {
            throw e;
        } catch (Exception e) {
            throw new IOException("AI reader returned a response that was not valid JSON.", e);
        }
    }

    static boolean looksLikeMissingModel(String body) {
        if (body == null) return false;
        String lower = body.toLowerCase();
        return lower.contains("not found") || lower.contains("is not found") || lower.contains("no longer available")
                || lower.contains("unknown model") || lower.contains("model not found");
    }

    static String userFacingHttpError(int status, String body) {
        if (status == 401 || status == 403) return "The AI reader key was rejected. Check GEMINI_API_KEY.";
        if (status == 429) return "The AI reader is rate-limited right now. Please try again in a minute.";
        if (status >= 500) return "The AI reader is temporarily unavailable.";
        if (status == 400) return "The AI reader could not process this document.";
        return "The AI reader failed (HTTP " + status + ").";
    }

    static String safeMessage(Throwable e) {
        String m = e.getMessage();
        if (m == null || m.isBlank()) return e.getClass().getSimpleName();
        // never echo a URL or header that might contain a key
        if (m.toLowerCase().contains("key=") || m.toLowerCase().contains("api-key")) return e.getClass().getSimpleName();
        return m.length() > 200 ? m.substring(0, 200) : m;
    }

    static final class ModelNotFound extends IOException {
        ModelNotFound(String model) { super("Gemini model not found: " + model); }
    }
}
