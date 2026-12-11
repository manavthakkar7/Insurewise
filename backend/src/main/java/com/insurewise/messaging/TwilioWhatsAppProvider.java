package com.insurewise.messaging;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Map;

/**
 * Example provider: Twilio WhatsApp (or SMS when from is a plain number).
 * Enable with app.messaging.provider=twilio and TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN / TWILIO_FROM.
 * Business-initiated WhatsApp messages need an approved template on your WhatsApp Business account.
 * Not exercised in tests (no credentials) — treat as a starting point.
 */
@Component
public class TwilioWhatsAppProvider implements MessagingProvider {
    private final String sid, token, from;

    public TwilioWhatsAppProvider(@Value("${app.messaging.twilio.account-sid:}") String sid,
                                  @Value("${app.messaging.twilio.auth-token:}") String token,
                                  @Value("${app.messaging.twilio.from:}") String from) {
        this.sid = sid; this.token = token; this.from = from;
    }

    @Override public String name() { return "twilio"; }

    @Override
    @SuppressWarnings("unchecked")
    public SendResult send(String toE164, String message) {
        if (sid.isBlank() || token.isBlank() || from.isBlank()) return new SendResult(false, null, "Twilio is not configured");
        try {
            boolean wa = from.startsWith("whatsapp:");
            var form = new LinkedMultiValueMap<String, String>();
            form.add("From", from);
            form.add("To", (wa ? "whatsapp:" : "") + toE164);
            form.add("Body", message);
            String auth = Base64.getEncoder().encodeToString((sid + ":" + token).getBytes(StandardCharsets.UTF_8));
            Map<String, Object> r = RestClient.create().post()
                    .uri("https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json", sid)
                    .header("Authorization", "Basic " + auth)
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form).retrieve().body(Map.class);
            return new SendResult(true, r == null ? null : String.valueOf(r.get("sid")), null);
        } catch (Exception e) {
            return new SendResult(false, null, e.getMessage());
        }
    }
}
