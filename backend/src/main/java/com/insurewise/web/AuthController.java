package com.insurewise.web;

import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdTokenVerifier;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import com.insurewise.model.User;
import com.insurewise.repo.UserRepository;
import com.insurewise.security.CurrentUser;
import com.insurewise.security.JwtService;
import com.insurewise.service.SettingsService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final UserRepository users;
    private final SettingsService settings;
    private final JwtService jwt;
    private final String googleClientId;
    private final boolean devLoginEnabled;
    private final String seedOwnerEmail;
    private final Map<Long, String[]> pendingOtps = new ConcurrentHashMap<>();
    private final SecureRandom random = new SecureRandom();
    private GoogleIdTokenVerifier verifier;

    public AuthController(UserRepository users, SettingsService settings, JwtService jwt,
                          @Value("${app.google.client-id}") String googleClientId,
                          @Value("${app.auth.dev-login-enabled}") boolean devLoginEnabled,
                          @Value("${app.seed.owner-email}") String seedOwnerEmail) {
        this.users = users; this.settings = settings; this.jwt = jwt;
        this.googleClientId = googleClientId == null ? "" : googleClientId.trim();
        this.devLoginEnabled = devLoginEnabled;
        this.seedOwnerEmail = seedOwnerEmail;
        if (!this.googleClientId.isEmpty()) {
            verifier = new GoogleIdTokenVerifier.Builder(new NetHttpTransport(), GsonFactory.getDefaultInstance())
                    .setAudience(List.of(this.googleClientId)).build();
        }
    }

    @GetMapping("/config")
    public Map<String, Object> config() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("googleClientId", googleClientId);
        m.put("googleEnabled", !googleClientId.isEmpty());
        m.put("devLoginEnabled", devLoginEnabled);
        m.put("devLoginDefaultEmail", seedOwnerEmail);
        return m;
    }

    public record GoogleLogin(String idToken) {}

    @PostMapping("/google")
    public Map<String, Object> google(@RequestBody GoogleLogin body) throws Exception {
        if (verifier == null)
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Google sign-in is not configured (set GOOGLE_CLIENT_ID)");
        GoogleIdToken token = body == null || body.idToken() == null ? null : verifier.verify(body.idToken());
        if (token == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid Google ID token");
        GoogleIdToken.Payload p = token.getPayload();
        String email = p.getEmail();
        User u = users.findByGoogleSub(p.getSubject())
                .or(() -> users.findByEmailIgnoreCase(email))
                .orElseGet(User::new);
        boolean isNew = u.id == null;
        u.googleSub = p.getSubject();
        u.email = email;
        u.emailVerified = Boolean.TRUE.equals(p.getEmailVerified());
        if (u.fullName == null || u.fullName.isBlank()) u.fullName = (String) p.get("name");
        u.pictureUrl = (String) p.get("picture");
        u.updatedAt = Instant.now();
        u = users.save(u);
        settings.get(u.id);
        return session(u, isNew);
    }

    public record DevLogin(String email, String name) {}

    /** Developer login: works without Google. Disable with DEV_LOGIN_ENABLED=false. */
    @PostMapping("/dev-login")
    public Map<String, Object> devLogin(@RequestBody(required = false) DevLogin body) {
        if (!devLoginEnabled) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Developer login is disabled");
        String email = body != null && body.email() != null && !body.email().isBlank() ? body.email().trim() : seedOwnerEmail;
        if (!email.contains("@")) throw new IllegalArgumentException("Enter a valid email");
        User u = users.findByEmailIgnoreCase(email).orElseGet(User::new);
        boolean isNew = u.id == null;
        if (isNew) {
            u.email = email;
            u.fullName = body != null && body.name() != null && !body.name().isBlank() ? body.name().trim() : null;
            u.emailVerified = true;
            u = users.save(u);
        }
        settings.get(u.id);
        return session(u, isNew);
    }

    private Map<String, Object> session(User u, boolean isNew) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("token", jwt.issue(u.id, u.email));
        m.put("user", u);
        m.put("onboardingComplete", u.onboardingComplete);
        m.put("newUser", isNew);
        return m;
    }

    @GetMapping("/me")
    public Map<String, Object> me() {
        User u = users.findById(CurrentUser.id()).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("user", u);
        m.put("settings", settings.get(u.id));
        m.put("onboardingComplete", u.onboardingComplete);
        return m;
    }

    @PostMapping("/logout")
    public Map<String, Object> logout() { return Map.of("ok", true); }

    public record SendOtp(String mobile, String countryCode) {}

    @PostMapping("/mobile/send-otp")
    public Map<String, Object> sendOtp(@RequestBody SendOtp body) {
        String mobile = body.mobile() == null ? "" : body.mobile().replaceAll("[^0-9]", "");
        if (mobile.length() < 10) throw new IllegalArgumentException("Enter a valid 10 digit mobile number");
        String otp = String.format("%06d", random.nextInt(1_000_000));
        pendingOtps.put(CurrentUser.id(), new String[]{mobile, otp, body.countryCode() == null ? "+91" : body.countryCode()});
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("sent", true);
        // No SMS provider is configured; in dev the OTP is returned so the flow can be completed.
        if (devLoginEnabled) m.put("devOtp", otp);
        return m;
    }

    public record VerifyOtp(String otp) {}

    @PostMapping("/mobile/verify-otp")
    public Map<String, Object> verifyOtp(@RequestBody VerifyOtp body) {
        Long uid = CurrentUser.id();
        String[] pending = pendingOtps.get(uid);
        if (pending == null || body.otp() == null || !pending[1].equals(body.otp().trim()))
            throw new IllegalArgumentException("Incorrect OTP");
        pendingOtps.remove(uid);
        User u = users.findById(uid).orElseThrow();
        u.mobile = pending[0];
        u.countryCode = pending[2];
        u.mobileVerified = true;
        users.save(u);
        return Map.of("verified", true, "user", u);
    }
}
