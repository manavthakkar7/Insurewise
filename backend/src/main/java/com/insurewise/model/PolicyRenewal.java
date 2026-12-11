package com.insurewise.model;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;

/** History: one row per completed renewal (used for retention reports). */
@Entity
@Table(indexes = {@Index(columnList = "userId")})
public class PolicyRenewal {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Column(nullable = false)
    public Long userId;
    public Long policyId;
    public Long clientId;
    public Long agencyId;
    public String policyType;
    public LocalDate previousExpiry;
    public LocalDate newExpiry;
    public LocalDate renewedOn;
    public BigDecimal premium;
}
