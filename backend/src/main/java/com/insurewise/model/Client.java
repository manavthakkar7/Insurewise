package com.insurewise.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
public class Client {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @JsonIgnore
    @Column(nullable = false)
    public Long userId;
    @Column(nullable = false)
    public String fullName;
    public String mobile;
    public String email;
    public String city;
    public java.time.LocalDate dob;
    @Column(length = 500)
    public String address;
    /** Household this client belongs to (null = not grouped). */
    @JsonIgnore
    @ManyToOne
    public Family family;
    /** HEAD, SPOUSE, CHILD, PARENT, SIBLING, OTHER */
    public String relation;
    public String notes;
    public Instant createdAt = Instant.now();
    public Instant updatedAt = Instant.now();

    @JsonIgnore
    @OneToMany(mappedBy = "client", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("expiryDate ASC")
    public List<Policy> policies = new ArrayList<>();

    public Long getFamilyId() { return family == null ? null : family.id; }
    public String getFamilyName() { return family == null ? null : family.name; }

    public int getPolicyCount() { return policies == null ? 0 : policies.size(); }

    public String getInitials() {
        if (fullName == null || fullName.isBlank()) return "?";
        String[] parts = fullName.trim().split("\\s+");
        String first = parts[0].substring(0, 1);
        String last = parts.length > 1 ? parts[parts.length - 1].substring(0, 1) : "";
        return (first + last).toUpperCase();
    }
}
