package com.crm.dental.booking;

import org.junit.jupiter.api.Test;

import java.time.DayOfWeek;
import java.time.LocalTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class OpeningHoursTest {

    @Test
    void parses_default_spec() {
        OpeningHours h = OpeningHours.parse("MON-FRI 08:00-12:00,13:30-19:00;SAT 08:00-12:00");

        assertThat(h.rangesOn(DayOfWeek.MONDAY)).containsExactly(
            new OpeningHours.LocalTimeRange(LocalTime.of(8, 0), LocalTime.of(12, 0)),
            new OpeningHours.LocalTimeRange(LocalTime.of(13, 30), LocalTime.of(19, 0)));
        assertThat(h.rangesOn(DayOfWeek.SATURDAY)).hasSize(1);
        assertThat(h.rangesOn(DayOfWeek.SUNDAY)).isEmpty();
    }

    @Test
    void parses_all_week_spec() {
        assertThat(OpeningHours.parse("MON-SUN 00:00-23:30").rangesOn(DayOfWeek.SUNDAY)).hasSize(1);
    }

    @Test
    void rejects_overlap() {
        assertThatThrownBy(() -> OpeningHours.parse("MON 08:00-12:00,11:00-13:00"))
            .isInstanceOf(IllegalArgumentException.class).hasMessageStartingWith("dental.booking.hours:");
        assertThatThrownBy(() -> OpeningHours.parse("MON-FRI 08:00-12:00;WED 11:00-13:00"))
            .hasMessageStartingWith("dental.booking.hours:");
    }

    @Test
    void rejects_end_before_start() {
        assertThatThrownBy(() -> OpeningHours.parse("MON 12:00-08:00"))
            .isInstanceOf(IllegalArgumentException.class).hasMessageStartingWith("dental.booking.hours:");
    }

    @Test
    void rejects_unknown_day() {
        assertThatThrownBy(() -> OpeningHours.parse("FUN 08:00-12:00"))
            .isInstanceOf(IllegalArgumentException.class).hasMessageStartingWith("dental.booking.hours:");
        assertThatThrownBy(() -> OpeningHours.parse("FRI-MON 08:00-12:00"))
            .hasMessageStartingWith("dental.booking.hours:");
    }

    @Test
    void rejects_bad_time() {
        assertThatThrownBy(() -> OpeningHours.parse("MON 8:00-12:00"))
            .isInstanceOf(IllegalArgumentException.class).hasMessageStartingWith("dental.booking.hours:");
        assertThatThrownBy(() -> OpeningHours.parse("MON 08:00-25:00"))
            .hasMessageStartingWith("dental.booking.hours:");
    }
}
