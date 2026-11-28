package com.crm.foundation.dental;

import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * The dental ITs with the public route and online booking switched on. Spring caches a test context by its
 * {@code @DynamicPropertySource} methods, so every subclass shares this one context instead of booting its own.
 * Booking is open around the clock (lead time 0, one chair) so tests can pick any half hour of the horizon.
 */
abstract class BookingITSupport extends VisitLinkITSupport {

    /** A throw-away test key: base64 of 32 random bytes. */
    protected static final String TEST_KEY = "nERRVND9i0MldQ9zNhuM13SCQNs6+GfEj5DYcyrJiRw=";

    @DynamicPropertySource
    static void publicAndBooking(DynamicPropertyRegistry registry) {
        registry.add("foundation.plugins.directory", () -> dentalPluginDirectory().toString());
        registry.add("dental.public.enabled", () -> "true");
        registry.add("dental.field-key", () -> TEST_KEY);
        registry.add("crm.public.rate-limit-per-minute", () -> "100000");
        registry.add("dental.booking.enabled", () -> "true");
        registry.add("dental.booking.hours", () -> "MON-SUN 00:00-23:30");
        registry.add("dental.booking.lead-minutes", () -> "0");
        registry.add("dental.booking.chairs", () -> "1");
    }
}
