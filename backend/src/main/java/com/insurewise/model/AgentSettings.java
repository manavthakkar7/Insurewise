package com.insurewise.model;

import jakarta.persistence.*;

@Entity
public class AgentSettings {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Column(unique = true, nullable = false)
    public Long userId;
    public boolean enableAllNotifications = true;
    public boolean remindersEnabled = true;
    public boolean renewalsEnabled = true;
    /** Per-agent renewal reminder lead time in days. Default 30. */
    public int renewalLeadDays = 30;
    /** Renewal nudge message template. Null = use the default. See NudgeService for placeholders. */
    @Column(length = 2000)
    public String nudgeTemplate;
}
