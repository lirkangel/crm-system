package com.crm.dental;

import com.crm.dental.crypto.FieldCipher;
import org.junit.jupiter.api.Test;

import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** The cipher bean, called directly (no Spring context). */
class DentalConfigTest {

    private final DentalConfig config = new DentalConfig();

    @Test
    void malformed_key_fails_even_with_public_disabled() {
        assertThatThrownBy(() -> config.fieldCipher(false, "not base64 !!"))
            .isInstanceOf(IllegalStateException.class)
            .hasMessageNotContaining("not base64");
        String shortKey = Base64.getEncoder().encodeToString(new byte[16]);
        assertThatThrownBy(() -> config.fieldCipher(false, shortKey))
            .isInstanceOf(IllegalStateException.class)
            .hasMessageNotContaining(shortKey);
    }

    @Test
    void blank_key_disables_cipher_when_public_disabled_and_fails_when_enabled() {
        assertThat(config.fieldCipher(false, "").enabled()).isFalse();
        assertThatThrownBy(() -> config.fieldCipher(true, " ")).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void valid_key_enables_cipher() {
        FieldCipher cipher = config.fieldCipher(false, Base64.getEncoder().encodeToString(new byte[32]));

        assertThat(cipher.enabled()).isTrue();
    }

    @Test
    void display_phone_is_trimmed_and_null_when_unset() {
        assertThat(config.dentalSite(false, "https://x.example/", "Nha khoa", " 0901 234 567 ").displayPhone())
            .isEqualTo("0901 234 567");
        assertThat(config.dentalSite(false, "https://x.example/", "Nha khoa", "").displayPhone()).isNull();
        assertThat(config.dentalSite(false, "https://x.example/", "Nha khoa", "  ").displayPhone()).isNull();
    }

    private com.crm.dental.booking.BookingSettings settings(int chairs) {
        return config.bookingSettings(false, "MON-FRI 08:00-12:00,13:30-19:00;SAT 08:00-12:00", "", 30, chairs, 14, 120,
            5, 100);
    }

    @Test
    void booking_settings_defaults() {
        var s = settings(1);

        assertThat(s.enabled()).isFalse();
        assertThat(s.chairs()).isEqualTo(1);
        assertThat(s.slotMinutes()).isEqualTo(30);
        assertThat(s.horizonDays()).isEqualTo(14);
        assertThat(s.leadMinutes()).isEqualTo(120);
        assertThat(s.maxPerClientPerDay()).isEqualTo(5);
        assertThat(s.maxPendingTotal()).isEqualTo(100);
        assertThat(s.closedDates()).isEmpty();
    }

    @Test
    void bad_chairs_fails_naming_setting() {
        assertThatThrownBy(() -> settings(0))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("dental.booking.chairs");
    }

    @Test
    void closed_dates_are_parsed_and_bad_ones_fail() {
        var s = config.bookingSettings(false, "MON-SUN 00:00-23:30", "2026-12-25, 2027-01-01", 30, 1, 14, 0, 5, 100);
        assertThat(s.closedDates()).containsExactlyInAnyOrder(java.time.LocalDate.of(2026, 12, 25),
            java.time.LocalDate.of(2027, 1, 1));
        assertThatThrownBy(() -> config.bookingSettings(false, "MON 08:00-09:00", "nope", 30, 1, 14, 0, 5, 100))
            .hasMessageContaining("dental.booking.closed-dates");
    }
}
