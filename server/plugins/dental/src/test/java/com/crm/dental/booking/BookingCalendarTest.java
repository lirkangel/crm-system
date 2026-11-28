package com.crm.dental.booking;

import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class BookingCalendarTest {

    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final String DEFAULT_HOURS = "MON-FRI 08:00-12:00,13:30-19:00;SAT 08:00-12:00";
    // 2026-11-30 is a Monday.
    private static final LocalDate MONDAY = LocalDate.of(2026, 11, 30);

    private static Instant at(LocalDate d, int h, int m) {
        return LocalDateTime.of(d, java.time.LocalTime.of(h, m)).atZone(ZONE).toInstant();
    }

    private static BookingSettings settings(String hours, Set<LocalDate> closed, int chairs, int horizon, int lead) {
        return new BookingSettings(true, OpeningHours.parse(hours), closed, 30, chairs, horizon, lead, 5, 100);
    }

    @Test
    void slot_must_end_by_range_end() {
        var cal = new BookingCalendar(settings("MON 08:00-09:15", Set.of(), 1, 1, 0), ZONE);

        assertThat(cal.slotStarts(at(MONDAY, 0, 0))).containsExactly(at(MONDAY, 8, 0), at(MONDAY, 8, 30));
    }

    @Test
    void lunch_break_has_no_slots() {
        var cal = new BookingCalendar(settings(DEFAULT_HOURS, Set.of(), 1, 1, 0), ZONE);

        assertThat(cal.slotStarts(at(MONDAY, 0, 0)))
            .noneMatch(s -> !s.isBefore(at(MONDAY, 12, 0)) && s.isBefore(at(MONDAY, 13, 30)))
            .contains(at(MONDAY, 11, 30), at(MONDAY, 13, 30))
            .doesNotContain(at(MONDAY, 12, 0));
    }

    @Test
    void lead_time_hides_near_slots() {
        var cal = new BookingCalendar(settings(DEFAULT_HOURS, Set.of(), 1, 1, 120), ZONE);

        assertThat(cal.slotStarts(at(MONDAY, 9, 5)).get(0)).isEqualTo(at(MONDAY, 11, 30));
    }

    @Test
    void closed_date_is_skipped() {
        var cal = new BookingCalendar(settings(DEFAULT_HOURS, Set.of(MONDAY), 1, 2, 0), ZONE);

        assertThat(cal.slotStarts(at(MONDAY, 0, 0)))
            .isNotEmpty()
            .allMatch(s -> s.isAfter(at(MONDAY, 23, 59)));
    }

    @Test
    void horizon_counts_today() {
        var one = new BookingCalendar(settings(DEFAULT_HOURS, Set.of(), 1, 1, 0), ZONE);
        var two = new BookingCalendar(settings(DEFAULT_HOURS, Set.of(), 1, 2, 0), ZONE);
        Instant now = at(MONDAY, 0, 0);

        assertThat(one.slotStarts(now)).allMatch(s -> s.isBefore(at(MONDAY.plusDays(1), 0, 0)));
        assertThat(two.slotStarts(now)).anyMatch(s -> s.equals(at(MONDAY.plusDays(1), 8, 0)));
        assertThat(two.slotStarts(now)).hasSizeGreaterThan(one.slotStarts(now).size());
    }

    @Test
    void two_chairs_need_two_overlaps() {
        var cal = new BookingCalendar(settings(DEFAULT_HOURS, Set.of(), 2, 1, 0), ZONE);
        Instant slot = at(MONDAY, 8, 0);
        var one = new BookingCalendar.Interval(at(MONDAY, 8, 0), at(MONDAY, 8, 30));
        var other = new BookingCalendar.Interval(at(MONDAY, 7, 45), at(MONDAY, 8, 15));

        assertThat(cal.isFree(slot, List.of(one))).isTrue();
        assertThat(cal.isFree(slot, List.of(one, other))).isFalse();
    }

    @Test
    void touching_interval_does_not_overlap() {
        var cal = new BookingCalendar(settings(DEFAULT_HOURS, Set.of(), 1, 1, 0), ZONE);
        var before = new BookingCalendar.Interval(at(MONDAY, 8, 0), at(MONDAY, 8, 30));

        assertThat(cal.isFree(at(MONDAY, 8, 30), List.of(before))).isTrue();
        assertThat(cal.isFree(at(MONDAY, 8, 0), List.of(before))).isFalse();
    }

    @Test
    void non_grid_time_is_not_a_slot_start() {
        var cal = new BookingCalendar(settings(DEFAULT_HOURS, Set.of(), 1, 1, 0), ZONE);
        Instant now = at(MONDAY, 0, 0);

        assertThat(cal.isSlotStart(at(MONDAY, 8, 30), now)).isTrue();
        assertThat(cal.isSlotStart(at(MONDAY, 8, 10), now)).isFalse();
    }

    @Test
    void peak_overlap_counts_simultaneous_not_back_to_back() {
        Instant from = at(MONDAY, 9, 0);
        Instant to = at(MONDAY, 10, 0);
        var backToBack = List.of(
            new BookingCalendar.Interval(at(MONDAY, 9, 0), at(MONDAY, 9, 30)),
            new BookingCalendar.Interval(at(MONDAY, 9, 30), at(MONDAY, 10, 0)));
        var overlapping = List.of(
            new BookingCalendar.Interval(at(MONDAY, 9, 0), at(MONDAY, 9, 45)),
            new BookingCalendar.Interval(at(MONDAY, 9, 30), at(MONDAY, 10, 0)));

        assertThat(BookingCalendar.peakOverlap(from, to, backToBack)).isEqualTo(1);
        assertThat(BookingCalendar.peakOverlap(from, to, overlapping)).isEqualTo(2);
        assertThat(BookingCalendar.peakOverlap(from, to, List.of())).isZero();
    }

    @Test
    void peak_overlap_clips_to_window_and_is_half_open() {
        Instant from = at(MONDAY, 9, 0);
        Instant to = at(MONDAY, 10, 0);
        var outside = List.of(
            new BookingCalendar.Interval(at(MONDAY, 8, 0), at(MONDAY, 9, 0)),
            new BookingCalendar.Interval(at(MONDAY, 10, 0), at(MONDAY, 11, 0)));
        var straddling = List.of(
            new BookingCalendar.Interval(at(MONDAY, 8, 30), at(MONDAY, 9, 30)),
            new BookingCalendar.Interval(at(MONDAY, 9, 15), at(MONDAY, 11, 0)),
            new BookingCalendar.Interval(at(MONDAY, 9, 20), at(MONDAY, 9, 25)));

        assertThat(BookingCalendar.peakOverlap(from, to, outside)).isZero();
        assertThat(BookingCalendar.peakOverlap(from, to, straddling)).isEqualTo(3);
    }
}
