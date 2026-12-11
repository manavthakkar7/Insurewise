package com.insurewise.service;

import com.insurewise.model.Policy;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

public final class PolicyStatus {
    private PolicyStatus() {}

    /**
     * How many days after expiry a policy still counts as "EXPIRED" (shown with the Expired pill in Renewals).
     * Older expired policies become "LAPSED" and drop out of the Renewals list.
     * Override with app.renewals.expired-window-days.
     */
    public static final int DEFAULT_EXPIRED_WINDOW_DAYS = 30;

    /** Same window for "RENEWED": a policy renewed in the last 30 days shows as Renewed. */
    public static final int RENEWED_WINDOW_DAYS = 30;

    public static long daysLeft(Policy p, LocalDate today) {
        return p.expiryDate == null ? Long.MAX_VALUE : ChronoUnit.DAYS.between(today, p.expiryDate);
    }

    public static String status(Policy p, LocalDate today, int leadDays) {
        return status(p, today, leadDays, DEFAULT_EXPIRED_WINDOW_DAYS);
    }

    /**
     * ACTIVE, EXPIRING (inside lead window), EXPIRED (expired within the last expiredWindowDays days),
     * LAPSED (expired longer ago than that, or manually marked lapsed), RENEWED (a completed previous term).
     * The Renewals "Renewed" bucket still limits itself to the last {@link #RENEWED_WINDOW_DAYS} days.
     */
    public static String status(Policy p, LocalDate today, int leadDays, int expiredWindowDays) {
        if (p.lapsed) return "LAPSED";
        if (p.renewedOn != null) return "RENEWED";
        long d = daysLeft(p, today);
        if (d < 0) return -d <= expiredWindowDays ? "EXPIRED" : "LAPSED";
        if (d <= leadDays) return "EXPIRING";
        return "ACTIVE";
    }

    /** Expired or lapsed: not in force. */
    public static boolean notInForce(String status) {
        return "EXPIRED".equals(status) || "LAPSED".equals(status);
    }
}
