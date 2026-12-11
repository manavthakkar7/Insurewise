package com.insurewise.service;

import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class NudgeTemplateTest {
    Map<String, String> vals() {
        Map<String, String> v = new HashMap<>();
        v.put("clientFirstName", "Chandrakant"); v.put("product", "Care Supreme"); v.put("insurer", "Care Health");
        v.put("policyNumber", "CS-1029384756"); v.put("dueDate", "28 Nov 2026"); v.put("premium", "₹18,500");
        v.put("agentName", "Manav Thakkar"); v.put("agentPhone", "");
        return v;
    }

    @Test
    void rendersAndDropsEmptyOptionalSections() {
        String s = NudgeService.render(NudgeService.DEFAULT_TEMPLATE, vals());
        assertTrue(s.startsWith("Hi Chandrakant, your Care Supreme policy with Care Health (No. CS-1029384756) is due for renewal on 28 Nov 2026."), s);
        assertTrue(s.contains("Renewal premium: ₹18,500."));
        assertTrue(s.endsWith("– Manav Thakkar"), s);
        assertFalse(s.contains("{") || s.contains("[["), s);
    }

    @Test
    void unknownPlaceholdersAreLeftVisible() {
        assertEquals("Hi {nickname}", NudgeService.render("Hi {nickname}", vals()));
    }
}
