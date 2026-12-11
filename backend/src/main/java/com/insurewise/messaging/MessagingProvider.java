package com.insurewise.messaging;

/**
 * Extension point for sending renewal nudges server-side through a paid provider
 * (WhatsApp Business API via Twilio / Gupshup / Meta Cloud API, or an SMS gateway).
 *
 * By default no provider is enabled and nudges use free deep links (wa.me / sms:) that open
 * the agent's own WhatsApp or SMS app. To add a provider, implement this interface as a Spring
 * bean and enable it with app.messaging.provider=&lt;name()&gt;.
 */
public interface MessagingProvider {
    /** Matches app.messaging.provider */
    String name();

    /** @param toE164 phone number like +919920456789 */
    SendResult send(String toE164, String message);

    record SendResult(boolean ok, String providerMessageId, String error) {}
}
