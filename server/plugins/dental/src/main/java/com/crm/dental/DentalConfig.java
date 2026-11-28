package com.crm.dental;

import com.crm.cccd.ScanPipeline;
import com.crm.dental.booking.BookingSettings;
import com.crm.dental.booking.OpeningHours;
import com.crm.dental.crypto.FieldCipher;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Clock;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.Base64;
import java.util.Set;
import java.util.stream.Collectors;

/** Beans of the dental plugin's child context. */
@Configuration(proxyBeanMethods = false)
public class DentalConfig {

    /** Clinic time: "today" and the link expiry are the local date here, not the server's. */
    public static final ZoneId CLINIC_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    /** Injected wherever the current time matters, so tests can pin it. */
    @Bean
    Clock dentalClock() {
        return Clock.system(CLINIC_ZONE);
    }

    /** The public patient route ships switched off; base URL and clinic name feed the link and the page. */
    @Bean
    DentalSite dentalSite(
            @Value("${dental.public.enabled:${DENTAL_PUBLIC_ENABLED:false}}") boolean publicEnabled,
            @Value("${dental.guest-base-url:${DENTAL_GUEST_BASE_URL:https://nhakhoa.mathisterben.org}}") String baseUrl,
            @Value("${dental.display-name:${DENTAL_DISPLAY_NAME:Nha khoa}}") String displayName,
            @Value("${dental.display-phone:${DENTAL_DISPLAY_PHONE:}}") String displayPhone) {
        String phone = displayPhone == null || displayPhone.isBlank() ? null : displayPhone.trim();
        return new DentalSite(publicEnabled, baseUrl.trim().replaceAll("/+$", ""), displayName, phone);
    }

    /** The CCCD reader, shared with other plugins as a plain library; no Spring in it, so dental declares the bean. */
    @Bean
    ScanPipeline scanPipeline() {
        return new ScanPipeline();
    }

    /**
     * The field cipher. A key (base64 of 32 bytes) is always validated when present. Without one the cipher is
     * disabled (throws on use) while the public route is off; enabling the route without a key fails the
     * plugin's start (LOAD_FAILED). Messages never echo the value.
     */
    @Bean
    FieldCipher fieldCipher(
            @Value("${dental.public.enabled:${DENTAL_PUBLIC_ENABLED:false}}") boolean publicEnabled,
            @Value("${dental.field-key:${DENTAL_FIELD_KEY:}}") String encodedKey) {
        if (encodedKey == null || encodedKey.isBlank()) {
            if (publicEnabled) {
                throw new IllegalStateException("DENTAL_FIELD_KEY is required when dental.public.enabled is true");
            }
            return FieldCipher.disabled();
        }
        byte[] raw;
        try {
            raw = Base64.getDecoder().decode(encodedKey.trim());
        } catch (IllegalArgumentException e) {
            throw new IllegalStateException("DENTAL_FIELD_KEY must be base64 of exactly 32 bytes");
        }
        if (raw.length != FieldCipher.KEY_BYTES) {
            throw new IllegalStateException("DENTAL_FIELD_KEY must be base64 of exactly 32 bytes");
        }
        return new FieldCipher(raw);
    }

    /** Clinic calendar settings (spec 6.1). An invalid value fails the plugin's start and names the setting. */
    @Bean
    BookingSettings bookingSettings(
            @Value("${dental.booking.enabled:${DENTAL_BOOKING_ENABLED:false}}") boolean enabled,
            @Value("${dental.booking.hours:${DENTAL_BOOKING_HOURS:MON-FRI 08:00-12:00,13:30-19:00;SAT 08:00-12:00}}") String hours,
            @Value("${dental.booking.closed-dates:${DENTAL_BOOKING_CLOSED_DATES:}}") String closedDates,
            @Value("${dental.booking.slot-minutes:30}") int slotMinutes,
            @Value("${dental.booking.chairs:1}") int chairs,
            @Value("${dental.booking.horizon-days:14}") int horizonDays,
            @Value("${dental.booking.lead-minutes:120}") int leadMinutes,
            @Value("${dental.booking.max-per-client-per-day:5}") int maxPerClientPerDay,
            @Value("${dental.booking.max-pending-total:100}") int maxPendingTotal) {
        return new BookingSettings(enabled, OpeningHours.parse(hours), parseDates(closedDates), slotMinutes, chairs,
            horizonDays, leadMinutes, maxPerClientPerDay, maxPendingTotal);
    }

    private static Set<LocalDate> parseDates(String csv) {
        if (csv == null || csv.isBlank()) {
            return Set.of();
        }
        try {
            return Arrays.stream(csv.split(",")).map(String::trim).map(LocalDate::parse).collect(Collectors.toSet());
        } catch (DateTimeParseException e) {
            throw new IllegalArgumentException("dental.booking.closed-dates must be comma-separated ISO dates");
        }
    }
}
