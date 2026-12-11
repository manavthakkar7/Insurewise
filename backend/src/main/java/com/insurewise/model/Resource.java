package com.insurewise.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.time.LocalDate;

/** Shared resource: forms, brochures, policy wordings / copies. */
@Entity
public class Resource {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @JsonIgnore
    @Column(nullable = false)
    public Long userId;
    @Column(nullable = false)
    public String title;
    /** FORM, BROCHURE, POLICY_COPY, OTHER */
    public String category;
    @ManyToOne
    public Agency agency;
    public String fileName;
    public String fileType;
    public String contentType;
    public long sizeBytes;
    @JsonIgnore public String filePath;
    public LocalDate uploadedOn = LocalDate.now();
}
