package com.insurewise.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.time.Instant;

/** A household: several clients grouped under a head (e.g. "Bamane Family"). */
@Entity
public class Family {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @JsonIgnore
    @Column(nullable = false)
    public Long userId;
    @Column(nullable = false)
    public String name;
    public Long headClientId;
    public Instant createdAt = Instant.now();
}
