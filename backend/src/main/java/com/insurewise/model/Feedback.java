package com.insurewise.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
public class Feedback {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public Long userId;
    public int rating;
    @Column(length = 2000)
    public String comment;
    public Instant createdAt = Instant.now();
}
