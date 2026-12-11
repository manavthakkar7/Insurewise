package com.insurewise.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(indexes = {@Index(columnList = "userId"), @Index(columnList = "dedupeKey")})
public class Notification {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @JsonIgnore
    @Column(nullable = false)
    public Long userId;
    /** RENEWAL, REMINDER, SYSTEM */
    public String type;
    public String title;
    @Column(length = 1000)
    public String body;
    @Column(name = "is_read")
    public boolean read;
    public Instant createdAt = Instant.now();
    public Long clientId;
    public Long policyId;
    public Long reminderId;
    public String deepLink;
    @JsonIgnore public String dedupeKey;
}
