package com.insurewise.web;

import com.insurewise.repo.UserRepository;
import com.insurewise.security.CurrentUser;
import com.insurewise.service.ReportService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.Map;

@RestController
@RequestMapping("/api/reports")
public class ReportController {
    private final ReportService reports;
    private final UserRepository users;

    public ReportController(ReportService reports, UserRepository users) { this.reports = reports; this.users = users; }

    @GetMapping
    public Map<String, Object> get(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                   @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return reports.build(CurrentUser.id(), ReportService.Range.of(from, to));
    }

    @GetMapping("/export.xlsx")
    public ResponseEntity<byte[]> xlsx(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                       @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) throws IOException {
        Long uid = CurrentUser.id();
        ReportService.Range r = ReportService.Range.of(from, to);
        String name = users.findById(uid).map(u -> u.fullName).orElse(null);
        return file(reports.xlsx(uid, r, name), "insurewise-report-" + r.from() + "-to-" + r.to() + ".xlsx",
                MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"));
    }

    @GetMapping("/export.csv")
    public ResponseEntity<byte[]> csv(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        ReportService.Range r = ReportService.Range.of(from, to);
        return file(reports.csv(CurrentUser.id(), r), "insurewise-renewals-" + r.from() + "-to-" + r.to() + ".csv",
                new MediaType("text", "csv", StandardCharsets.UTF_8));
    }

    private static ResponseEntity<byte[]> file(byte[] body, String name, MediaType type) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(name, StandardCharsets.UTF_8).build().toString())
                .contentType(type).body(body);
    }
}
