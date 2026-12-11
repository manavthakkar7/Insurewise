package com.insurewise.web;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.insurewise.model.*;
import com.insurewise.repo.*;
import com.insurewise.security.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import org.springframework.http.MediaType;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** API checks for the 30-day Expired window in Renewals and the multi-select Policy Type filter on Clients. */
@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:renewals-test;DB_CLOSE_DELAY=-1",
        "app.seed.enabled=false",
        "app.storage.dir=target/test-uploads",
        "app.jobs.notifications-cron=-",
})
@AutoConfigureMockMvc
class RenewalsAndClientFilterApiTest {
    @Autowired MockMvc mvc;
    @Autowired JwtService jwt;
    @Autowired UserRepository users;
    @Autowired AgencyRepository agencies;
    @Autowired ClientRepository clients;
    @Autowired PolicyRepository policies;
    final ObjectMapper om = new ObjectMapper();
    String token;
    Map<String, Long> ids = new HashMap<>();

    @BeforeEach
    void data() {
        String email = "agent-" + UUID.randomUUID() + "@test.local";
        User u = new User(); u.email = email; u.fullName = "Test Agent"; u.onboardingComplete = true;
        u = users.save(u);
        token = jwt.issue(u.id, email);
        Agency a = new Agency(); a.name = "Test Insurer " + UUID.randomUUID(); a = agencies.save(a);
        LocalDate t = LocalDate.now();
        client(u, a, "Asha Health", PolicyType.HEALTH, t.minusDays(5));       // expired 5 days ago -> EXPIRED
        client(u, a, "Bharat Motor", PolicyType.MOTOR, t.minusDays(30));      // day 30 -> still EXPIRED
        client(u, a, "Chirag Old", PolicyType.HEALTH, t.minusDays(31));       // day 31 -> LAPSED
        client(u, a, "Deepa Travel", PolicyType.TRAVEL, t.minusDays(200));    // LAPSED
        client(u, a, "Esha Fire", PolicyType.FIRE, t.plusDays(10));           // EXPIRING
        client(u, a, "Farhan TopUp", PolicyType.HEALTH_TOP_UP, t.plusDays(120)); // ACTIVE
    }

    void client(User u, Agency a, String name, PolicyType type, LocalDate expiry) {
        Client c = new Client(); c.userId = u.id; c.fullName = name; c.mobile = "9800000000"; c = clients.save(c);
        Policy p = new Policy(); p.userId = u.id; p.client = c; p.agency = a; p.policyType = type;
        p.expiryDate = expiry; p.startDate = expiry.minusYears(1); p.premium = new BigDecimal("1000");
        p = policies.save(p);
        ids.put(name, c.id);
        ids.put(name + "-policy", p.id);
    }

    JsonNode call(String url) throws Exception {
        String body = mvc.perform(get(url).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return om.readTree(body);
    }

    static List<String> names(JsonNode arr, String field) {
        List<String> out = new ArrayList<>();
        arr.forEach(n -> out.add(n.get(field).asText()));
        Collections.sort(out);
        return out;
    }

    @Test
    void expiredBucketOnlyHoldsPoliciesExpiredWithinThirtyDays() throws Exception {
        JsonNode expired = call("/api/renewals?bucket=EXPIRED");
        assertEquals(List.of("Asha Health", "Bharat Motor"), names(expired, "clientName"));
        expired.forEach(p -> assertEquals("EXPIRED", p.get("status").asText()));

        JsonNode lapsed = call("/api/renewals?bucket=LAPSED");
        assertEquals(List.of("Chirag Old", "Deepa Travel"), names(lapsed, "clientName"));
        lapsed.forEach(p -> assertEquals("LAPSED", p.get("status").asText()));

        assertFalse(names(call("/api/renewals?bucket=ALL"), "clientName").contains("Chirag Old"), "lapsed policies are not in ALL");
        assertEquals(List.of("Esha Fire"), names(call("/api/renewals?bucket=LEAD"), "clientName"));
    }

    @Test
    void summaryCountsExpiredAndLapsedSeparately() throws Exception {
        JsonNode s = call("/api/renewals/summary");
        assertEquals(2, s.get("expired").asInt());
        assertEquals(2, s.get("lapsed").asInt());
        assertEquals(30, s.get("expiredWindowDays").asInt());
    }

    @Test
    void clientDetailShowsLapsedStatusForOldExpiry() throws Exception {
        JsonNode c = call("/api/clients/" + ids.get("Chirag Old"));
        assertEquals("LAPSED", c.get("policies").get(0).get("status").asText());
        JsonNode c2 = call("/api/clients/" + ids.get("Asha Health"));
        assertEquals("EXPIRED", c2.get("policies").get(0).get("status").asText());
    }

    @Test
    void clientsPolicyTypeFilterIsMultiSelectAndCaseInsensitive() throws Exception {
        assertEquals(List.of("Asha Health", "Chirag Old"), names(call("/api/clients?policyType=health"), "fullName"));
        assertEquals(List.of("Asha Health", "Bharat Motor", "Chirag Old"), names(call("/api/clients?policyType=HEALTH,MOTOR"), "fullName"));
        assertEquals(List.of("Farhan TopUp"), names(call("/api/clients?policyType=health-top-up"), "fullName"));
        assertEquals(6, call("/api/clients").size());
        assertEquals(0, call("/api/clients?policyType=LIFE").size());
        mvc.perform(get("/api/clients?policyType=spaceship").header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());
    }

    @Test
    void policyTypesListsEveryCategoryWithClientCounts() throws Exception {
        JsonNode types = call("/api/clients/policy-types");
        assertEquals(PolicyType.values().length, types.size());
        Map<String, Integer> counts = new HashMap<>();
        types.forEach(t -> counts.put(t.get("type").asText(), t.get("clients").asInt()));
        assertEquals(2, counts.get("HEALTH"));
        assertEquals(1, counts.get("MOTOR"));
        assertEquals(0, counts.get("LIFE"));
    }

    JsonNode postJson(String url, String json) throws Exception {
        String body = mvc.perform(post(url).header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content(json == null ? "{}" : json))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return om.readTree(body);
    }

    @Test
    void markingRenewedKeepsTheOldTermAndCreatesAnEmptyNextYear() throws Exception {
        Long id = ids.get("Esha Fire-policy");
        JsonNode result = postJson("/api/policies/" + id + "/renew", "{}");
        JsonNode previous = result.get("previous");
        JsonNode next = result.get("next");
        assertEquals("RENEWED", previous.get("status").asText());
        assertEquals(id.longValue(), previous.get("id").asLong());
        assertTrue(previous.hasNonNull("successorPolicyId"));
        assertTrue(next.get("awaitingDetails").asBoolean());
        assertEquals(previous.get("id").asLong(), next.get("renewedFromId").asLong());
        int expectedYear = LocalDate.now().plusDays(10).getYear() + 1;
        assertEquals(expectedYear, next.get("termYear").asInt());
        assertTrue(next.get("expiryDate").isNull());
        assertFalse(names(call("/api/renewals?bucket=LEAD"), "clientName").contains("Esha Fire"));
        assertTrue(names(call("/api/renewals?bucket=RENEWED"), "clientName").contains("Esha Fire"));
        // the empty next-year policy must not appear as a renewal
        JsonNode all = call("/api/renewals?bucket=ALL");
        all.forEach(n -> assertFalse(n.path("awaitingDetails").asBoolean(false)));
        // idempotent: a second renew returns the same successor
        JsonNode again = postJson("/api/policies/" + id + "/renew", "{}");
        assertEquals(next.get("id").asLong(), again.get("next").get("id").asLong());
        JsonNode client = call("/api/clients/" + ids.get("Esha Fire"));
        assertEquals(2, client.get("policies").size());
    }

    @Test
    void lapseRemovesRenewalAndMarksPolicyLapsedInClientHistory() throws Exception {
        Long id = ids.get("Esha Fire-policy");
        JsonNode p = postJson("/api/policies/" + id + "/lapse", "{}");
        assertEquals("LAPSED", p.get("status").asText());
        assertTrue(p.get("lapsed").asBoolean());
        assertFalse(names(call("/api/renewals?bucket=LEAD"), "clientName").contains("Esha Fire"));
        assertTrue(names(call("/api/renewals?bucket=LAPSED"), "clientName").contains("Esha Fire"));
        JsonNode client = call("/api/clients/" + ids.get("Esha Fire"));
        assertEquals("LAPSED", client.get("policies").get(0).get("status").asText());
        assertEquals(1, client.get("policies").size());
    }

    @Test
    void reminderAcceptsNoteAndMonthlyRepeat() throws Exception {
        Long clientId = ids.get("Esha Fire");
        Long policyId = ids.get("Esha Fire-policy");
        String body = "{\"title\":\"Renewal: Esha Fire\",\"remindWhen\":\"MONTHLY\",\"date\":\"" + LocalDate.now() + "\",\"time\":\"10:00:00\",\"allDay\":false,\"clientId\":" + clientId + ",\"policyId\":" + policyId + ",\"note\":\"Call after 11am\"}";
        JsonNode r = postJson("/api/reminders", body);
        assertEquals("MONTHLY", r.get("remindWhen").asText());
        assertEquals("Call after 11am", r.get("note").asText());
        assertEquals("Renewal: Esha Fire", r.get("title").asText());
    }
}
