package com.insurewise.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.UUID;

/** Stores uploaded files on local disk under app.storage.dir. */
@Service
public class StorageService {
    private final Path root;

    public StorageService(@Value("${app.storage.dir}") String dir) throws IOException {
        this.root = Path.of(dir).toAbsolutePath().normalize();
        Files.createDirectories(root);
    }

    public String save(String folder, MultipartFile file) {
        try {
            String name = safe(file.getOriginalFilename());
            Path dir = root.resolve(folder);
            Files.createDirectories(dir);
            Path target = dir.resolve(UUID.randomUUID() + "-" + name);
            Files.copy(file.getInputStream(), target, StandardCopyOption.REPLACE_EXISTING);
            return root.relativize(target).toString().replace('\\', '/');
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    public String saveBytes(String folder, String fileName, byte[] bytes) {
        try {
            Path dir = root.resolve(folder);
            Files.createDirectories(dir);
            Path target = dir.resolve(UUID.randomUUID() + "-" + safe(fileName));
            Files.write(target, bytes);
            return root.relativize(target).toString().replace('\\', '/');
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    public Path resolve(String relative) {
        Path p = root.resolve(relative).normalize();
        if (!p.startsWith(root)) throw new IllegalArgumentException("Bad path");
        return p;
    }

    public void delete(String relative) {
        if (relative == null) return;
        try { Files.deleteIfExists(resolve(relative)); } catch (IOException ignored) {}
    }

    public ResponseEntity<FileSystemResource> download(String relative, String fileName, String contentType) {
        Path p = resolve(relative);
        if (!Files.exists(p)) return ResponseEntity.notFound().build();
        MediaType mt;
        try { mt = contentType != null ? MediaType.parseMediaType(contentType) : MediaType.APPLICATION_OCTET_STREAM; }
        catch (Exception e) { mt = MediaType.APPLICATION_OCTET_STREAM; }
        return ResponseEntity.ok()
                .contentType(mt)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                        .filename(fileName == null ? p.getFileName().toString() : fileName, StandardCharsets.UTF_8).build().toString())
                .body(new FileSystemResource(p));
    }

    private static String safe(String n) {
        if (n == null || n.isBlank()) return "file";
        String base = Path.of(n.replace('\\', '/')).getFileName().toString();
        return base.replaceAll("[^A-Za-z0-9._ -]", "_");
    }
}
