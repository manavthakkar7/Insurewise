package com.insurewise.web;

import com.insurewise.ocr.GeminiClient;
import com.insurewise.ocr.PolicyReader;
import com.insurewise.ocr.TextExtractor;
import com.insurewise.security.CurrentUser;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/ocr")
public class OcrController {
    private final PolicyReader reader;
    private final TextExtractor extractor;
    private final GeminiClient gemini;

    public OcrController(PolicyReader reader, TextExtractor extractor, GeminiClient gemini) {
        this.reader = reader; this.extractor = extractor; this.gemini = gemini;
    }

    /** Read a policy copy (PDF, JPG, PNG). Returns fields with confidence, members, and a match/diff. Saves nothing. */
    @PostMapping(value = "/extract", consumes = "multipart/form-data")
    public Map<String, Object> extract(@RequestParam("file") MultipartFile file) throws IOException {
        return reader.read(file, CurrentUser.id());
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("ocrAvailable", extractor.ocrAvailable());
        m.put("geminiConfigured", gemini != null && gemini.available());
        return m;
    }
}
