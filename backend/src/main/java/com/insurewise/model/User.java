package com.insurewise.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "app_user")
public class User {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public String fullName;
    @Column(unique = true, nullable = false)
    public String email;
    public boolean emailVerified;
    public String mobile;
    public boolean mobileVerified;
    public String countryCode = "+91";
    public String googleSub;
    public String pictureUrl;
    public boolean onboardingComplete;
    public Instant createdAt = Instant.now();
    public Instant updatedAt = Instant.now();

    public String getAvatarInitial() {
        String n = fullName != null && !fullName.isBlank() ? fullName : email;
        return n == null || n.isBlank() ? "?" : n.trim().substring(0, 1).toUpperCase();
    }
}
