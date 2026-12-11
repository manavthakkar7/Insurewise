package com.insurewise.service;

import com.insurewise.model.Policy;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.Collection;

@Service
public class PolicyViews {
    private final SettingsService settings;
    private final int expiredWindowDays;

    public PolicyViews(SettingsService settings,
                       @Value("${app.renewals.expired-window-days:" + PolicyStatus.DEFAULT_EXPIRED_WINDOW_DAYS + "}") int expiredWindowDays) {
        this.settings = settings;
        this.expiredWindowDays = expiredWindowDays;
    }

    public int expiredWindowDays() { return expiredWindowDays; }

    public <T extends Collection<Policy>> T decorate(T list, Long userId) {
        int lead = settings.get(userId).renewalLeadDays;
        LocalDate today = LocalDate.now();
        for (Policy p : list) {
            p.daysLeft = p.expiryDate == null ? null : PolicyStatus.daysLeft(p, today);
            p.status = PolicyStatus.status(p, today, lead, expiredWindowDays);
        }
        return list;
    }

    public Policy decorate(Policy p, Long userId) {
        decorate(java.util.List.of(p), userId);
        return p;
    }
}
