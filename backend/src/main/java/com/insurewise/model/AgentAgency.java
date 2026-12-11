package com.insurewise.model;

import jakarta.persistence.*;
import java.time.Instant;

/** A carrier relationship in the agent's book: which carrier, owned by whom. */
@Entity
public class AgentAgency {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Column(nullable = false)
    public Long userId;
    @ManyToOne(optional = false)
    public Agency agency;
    public String ownedByName;
    public String agentCode;
    public Instant createdAt = Instant.now();
}
