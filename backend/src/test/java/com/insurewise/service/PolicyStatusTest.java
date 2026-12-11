package com.insurewise.service;

import com.insurewise.model.Policy;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.*;

class PolicyStatusTest {
    static final LocalDate TODAY = LocalDate.of(2026, 11, 28);

    static Policy expiring(int daysFromToday) {
        Policy p = new Policy();
        p.expiryDate = TODAY.plusDays(daysFromToday);
        return p;
    }

    @Test
    void defaultExpiredWindowIsThirtyDays() {
        assertEquals(30, PolicyStatus.DEFAULT_EXPIRED_WINDOW_DAYS);
    }

    @Test
    void expiredOnlyForThirtyDaysAfterExpiry() {
        assertEquals("EXPIRED", PolicyStatus.status(expiring(-1), TODAY, 30));
        assertEquals("EXPIRED", PolicyStatus.status(expiring(-29), TODAY, 30));
        assertEquals("EXPIRED", PolicyStatus.status(expiring(-30), TODAY, 30), "day 30 after expiry is still Expired");
        assertEquals("LAPSED", PolicyStatus.status(expiring(-31), TODAY, 30), "day 31 after expiry is no longer Expired");
        assertEquals("LAPSED", PolicyStatus.status(expiring(-400), TODAY, 30));
    }

    @Test
    void windowIsConfigurable() {
        assertEquals("EXPIRED", PolicyStatus.status(expiring(-10), TODAY, 30, 10));
        assertEquals("LAPSED", PolicyStatus.status(expiring(-11), TODAY, 30, 10));
        assertEquals("EXPIRED", PolicyStatus.status(expiring(-45), TODAY, 30, 60));
    }

    @Test
    void otherStatusesUnchanged() {
        assertEquals("EXPIRING", PolicyStatus.status(expiring(0), TODAY, 30));
        assertEquals("EXPIRING", PolicyStatus.status(expiring(30), TODAY, 30));
        assertEquals("ACTIVE", PolicyStatus.status(expiring(31), TODAY, 30));
        Policy renewed = expiring(-40);
        renewed.renewedOn = TODAY.minusDays(3);
        assertEquals("RENEWED", PolicyStatus.status(renewed, TODAY, 30));
    }

    @Test
    void notInForce() {
        assertTrue(PolicyStatus.notInForce("EXPIRED"));
        assertTrue(PolicyStatus.notInForce("LAPSED"));
        assertFalse(PolicyStatus.notInForce("ACTIVE"));
        assertFalse(PolicyStatus.notInForce("EXPIRING"));
        assertFalse(PolicyStatus.notInForce("RENEWED"));
    }

    @Test
    void renewedStaysRenewedAfterTheThirtyDayWindow() {
        Policy renewed = expiring(-40);
        renewed.renewedOn = TODAY.minusDays(40);
        assertEquals("RENEWED", PolicyStatus.status(renewed, TODAY, 30));
    }

    @Test
    void manualLapseWinsOverDatesAndRenewed() {
        Policy p = expiring(10);
        p.lapsed = true;
        assertEquals("LAPSED", PolicyStatus.status(p, TODAY, 30));
        p.renewedOn = TODAY;
        assertEquals("LAPSED", PolicyStatus.status(p, TODAY, 30));
    }
}
