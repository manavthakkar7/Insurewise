package com.insurewise.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

@Entity
public class Policy {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @JsonIgnore
    @Column(nullable = false)
    public Long userId;
    @JsonIgnore
    @ManyToOne(optional = false, fetch = FetchType.EAGER)
    public Client client;
    /** The issuing carrier. Required. */
    @ManyToOne(optional = false)
    public Agency agency;
    public String productName;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    public PolicyType policyType;
    public String policyNumber;
    public LocalDate startDate;
    public LocalDate expiryDate;
    public BigDecimal premium;
    public BigDecimal sumInsured;
    public LocalDate renewedOn;
    @Column(length = 1000)
    public String membersCovered;
    public java.time.Instant lastNudgedAt;
    public String lastNudgeChannel;
    @Column(columnDefinition = "integer default 0 not null")
    public int nudgeCount;
    @JsonIgnore public String documentPath;
    public String documentName;
    @JsonIgnore public String documentContentType;
    public Instant createdAt = Instant.now();
    /** When true, this policy was marked lapsed: it stays on the client, but drops out of renewals. */
    @Column(nullable = false, columnDefinition = "boolean default false not null")
    public boolean lapsed = false;
    /** Next-year term created by a renewal, waiting for the new policy details or a scan. */
    @Column(nullable = false, columnDefinition = "boolean default false not null")
    public boolean awaitingDetails = false;
    /** Coverage year for year pills, used when dates are not filled in yet. */
    public Integer termYear;
    /** The previous term this policy renews, if it was created by a renewal. */
    public Long renewedFromId;
    /** The next-year term created when this policy was marked renewed. */
    public Long successorPolicyId;
    /** Computed for API responses. */
    @Transient public Long daysLeft;
    @Transient public String status;
    public Instant updatedAt = Instant.now();

    public Long getClientId() { return client == null ? null : client.id; }
    public String getClientName() { return client == null ? null : client.fullName; }
    public String getClientMobile() { return client == null ? null : client.mobile; }
    public String getClientInitials() { return client == null ? null : client.getInitials(); }
    public boolean getHasDocument() { return documentPath != null; }
}
