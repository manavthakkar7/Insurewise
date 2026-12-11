package com.insurewise.web;

import com.insurewise.model.Resource;
import com.insurewise.repo.AgencyRepository;
import com.insurewise.repo.ResourceRepository;
import com.insurewise.security.CurrentUser;
import com.insurewise.service.StorageService;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@RestController
@RequestMapping("/api/resources")
public class ResourceController {
    private final ResourceRepository resources;
    private final AgencyRepository agencies;
    private final StorageService storage;

    public ResourceController(ResourceRepository resources, AgencyRepository agencies, StorageService storage) {
        this.resources = resources; this.agencies = agencies; this.storage = storage;
    }

    /** type = FORM | BROCHURE | POLICY_COPY | OTHER */
    @GetMapping
    public List<Resource> list(@RequestParam(required = false) String query, @RequestParam(required = false) String type) {
        String q = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        return resources.findByUserIdOrderByUploadedOnDesc(CurrentUser.id()).stream()
                .filter(r -> type == null || type.isBlank() || type.equalsIgnoreCase(r.category))
                .filter(r -> q.isEmpty() || r.title.toLowerCase(Locale.ROOT).contains(q)
                        || (r.agency != null && r.agency.name.toLowerCase(Locale.ROOT).contains(q)))
                .toList();
    }

    @GetMapping("/{id}")
    public Resource get(@PathVariable Long id) { return find(id); }

    @PostMapping(consumes = "multipart/form-data")
    public Resource upload(@RequestParam("file") MultipartFile file,
                           @RequestParam(required = false) String title,
                           @RequestParam(required = false, defaultValue = "OTHER") String category,
                           @RequestParam(required = false) Long agencyId) {
        if (file.isEmpty()) throw new IllegalArgumentException("Choose a file to upload");
        Resource r = new Resource();
        r.userId = CurrentUser.id();
        String original = file.getOriginalFilename() == null ? "file" : file.getOriginalFilename();
        r.title = title == null || title.isBlank() ? original.replaceAll("\\.[^.]+$", "") : title.trim();
        r.category = category.toUpperCase(Locale.ROOT);
        r.agency = agencyId == null ? null : agencies.findById(agencyId).orElse(null);
        r.fileName = original;
        int dot = original.lastIndexOf('.');
        r.fileType = dot > 0 ? original.substring(dot + 1).toUpperCase(Locale.ROOT) : "FILE";
        r.contentType = file.getContentType();
        r.sizeBytes = file.getSize();
        r.filePath = storage.save("resources", file);
        r.uploadedOn = LocalDate.now();
        return resources.save(r);
    }

    @GetMapping("/{id}/download")
    public ResponseEntity<FileSystemResource> download(@PathVariable Long id) {
        Resource r = find(id);
        return storage.download(r.filePath, r.fileName, r.contentType);
    }

    @DeleteMapping("/{id}")
    public Map<String, Object> delete(@PathVariable Long id) {
        Resource r = find(id);
        storage.delete(r.filePath);
        resources.delete(r);
        return Map.of("deleted", true);
    }

    private Resource find(Long id) {
        return resources.findByIdAndUserId(id, CurrentUser.id()).orElseThrow(() -> ApiErrors.notFound("Resource"));
    }
}
