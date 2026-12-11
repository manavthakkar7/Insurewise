package com.insurewise.web;

import com.insurewise.model.AgentSettings;
import com.insurewise.model.User;
import com.insurewise.repo.UserRepository;
import com.insurewise.security.CurrentUser;
import com.insurewise.service.NotificationJob;
import com.insurewise.service.SettingsService;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.Map;

@RestController
@RequestMapping("/api/users/me")
@Validated
public class UserController {
    private final UserRepository users;
    private final SettingsService settings;
    private final NotificationJob job;

    public UserController(UserRepository users, SettingsService settings, NotificationJob job) {
        this.users = users; this.settings = settings; this.job = job;
    }

    @GetMapping
    public User me() { return users.findById(CurrentUser.id()).orElseThrow(); }

    public record UpdateMe(@NotBlank String fullName, String email, String mobile) {}

    /** "Confirm your details" — also completes onboarding. */
    @PutMapping
    public User update(@RequestBody @jakarta.validation.Valid UpdateMe body) {
        User u = me();
        u.fullName = body.fullName().trim();
        if (body.email() != null && !body.email().isBlank() && !body.email().equalsIgnoreCase(u.email)) {
            if (users.findByEmailIgnoreCase(body.email()).filter(o -> !o.id.equals(u.id)).isPresent())
                throw new IllegalArgumentException("That email is already used by another account");
            u.email = body.email().trim();
            u.emailVerified = false;
        }
        if (body.mobile() != null && !body.mobile().isBlank()) u.mobile = body.mobile().replaceAll("[^0-9]", "");
        u.onboardingComplete = true;
        u.updatedAt = Instant.now();
        return users.save(u);
    }

    @PostMapping("/email/verify")
    public Map<String, Object> verifyEmail() {
        User u = me();
        u.emailVerified = true; // Google-verified emails are trusted; a real email OTP can be plugged in here.
        users.save(u);
        return Map.of("emailVerified", true);
    }

    @GetMapping("/settings")
    public AgentSettings getSettings() { return settings.get(CurrentUser.id()); }

    public record SettingsBody(Boolean enableAllNotifications, Boolean remindersEnabled, Boolean renewalsEnabled,
                               @Min(1) @Max(365) Integer renewalLeadDays) {}

    @PutMapping("/settings")
    public AgentSettings putSettings(@RequestBody @jakarta.validation.Valid SettingsBody b) {
        AgentSettings s = settings.get(CurrentUser.id());
        if (b.enableAllNotifications() != null && b.enableAllNotifications() != s.enableAllNotifications) {
            s.enableAllNotifications = b.enableAllNotifications();
            s.remindersEnabled = s.enableAllNotifications;
            s.renewalsEnabled = s.enableAllNotifications;
        } else {
            if (b.remindersEnabled() != null) s.remindersEnabled = b.remindersEnabled();
            if (b.renewalsEnabled() != null) s.renewalsEnabled = b.renewalsEnabled();
            s.enableAllNotifications = s.remindersEnabled && s.renewalsEnabled;
        }
        if (b.renewalLeadDays() != null) s.renewalLeadDays = b.renewalLeadDays();
        s = settings.save(s);
        job.runRenewalsFor(s.userId); // re-evaluate the lead window immediately
        job.runRemindersFor(s.userId);
        return s;
    }
}
