package com.insurewise.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;

@Entity
public class Reminder {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @JsonIgnore
    @Column(nullable = false)
    public Long userId;
    public Long clientId;
    public Long policyId;
    @Column(nullable = false)
    public String title;
    /** ONCE, DAILY, WEEKLY (the "Remind when" pills) */
    public String remindWhen = "ONCE";
    @Column(name = "remind_date", nullable = false)
    public LocalDate date;
    @Column(name = "remind_time")
    public LocalTime time;
    public boolean allDay;
    public boolean done;
    @Column(length = 2000)
    public String note;
    @JsonIgnore public LocalDate lastNotifiedOn;
    public Instant createdAt = Instant.now();
}
