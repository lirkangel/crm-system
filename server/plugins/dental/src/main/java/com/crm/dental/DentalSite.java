package com.crm.dental;

/**
 * Where patients open their personal link, the clinic name shown to them, whether the public route is on, and the
 * optional number the call-the-clinic screens show ({@code displayPhone} is null when unset).
 */
public record DentalSite(boolean publicEnabled, String guestBaseUrl, String displayName, String displayPhone) {
}
