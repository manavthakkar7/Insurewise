package com.insurewise.model;

import jakarta.persistence.*;

/** An insurance company / carrier whose policies agents sell (Care Health, HDFC ERGO, ...). */
@Entity
public class Agency {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Column(nullable = false)
    public String name;
    public String shortName;
    public String logoUrl;
    /** Brand colour used for the fallback logo tile when there is no image. */
    public String brandColor;
}
