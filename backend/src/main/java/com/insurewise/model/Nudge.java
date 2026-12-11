package com.insurewise.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.time.Instant;

/** One renewal nudge sent to a client (log so agents don't double-send). */
@Entity
@Table(indexes = {@Index(columnList = "userId"), @Index(columnList = "policyId")})
public class Nudge {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @JsonIgnore
    @Column(nullable = false)
    public Long userId;
    public Long policyId;
    public Long clientId;
    /** WHATSAPP, SMS, or API (sent by a configured provider) */
    public String channel;
    @Column(length = 2000)
    public String message;
    /** OPENED (deep link handed to the agent's app), SENT / FAILED (provider) */
    public String status;
    public Instant sentAt = Instant.now();
}
