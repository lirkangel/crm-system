package com.crm.dental.booking;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/** The pure slot grid: which slot starts exist, and which are free. No clock, no database. */
public final class BookingCalendar {

    /** A taken half-open interval {@code [start, end)}. */
    public record Interval(Instant start, Instant end) { }

    private final BookingSettings settings;
    private final ZoneId zone;

    public BookingCalendar(BookingSettings settings, ZoneId zone) {
        this.settings = settings;
        this.zone = zone;
    }

    /** Every bookable slot start from today (clinic date of {@code now}) through today + horizon - 1, in order. */
    public List<Instant> slotStarts(Instant now) {
        Instant earliest = now.plus(Duration.ofMinutes(settings.leadMinutes()));
        LocalDate today = now.atZone(zone).toLocalDate();
        List<Instant> out = new ArrayList<>();
        for (int d = 0; d < settings.horizonDays(); d++) {
            LocalDate date = today.plusDays(d);
            if (settings.closedDates().contains(date)) {
                continue;
            }
            for (OpeningHours.LocalTimeRange range : settings.hours().rangesOn(date.getDayOfWeek())) {
                int slot = settings.slotMinutes();
                for (int m = range.start().toSecondOfDay() / 60; m + slot <= range.end().toSecondOfDay() / 60; m += slot) {
                    LocalTime t = LocalTime.ofSecondOfDay(m * 60L);
                    Instant start = date.atTime(t).atZone(zone).toInstant();
                    if (!start.isBefore(earliest)) {
                        out.add(start);
                    }
                }
            }
        }
        return out;
    }

    /** True when fewer than {@code chairs} taken intervals overlap the slot. */
    public boolean isFree(Instant slotStart, List<Interval> taken) {
        Instant slotEnd = slotStart.plus(Duration.ofMinutes(settings.slotMinutes()));
        long overlapping = taken.stream()
            .filter(i -> i.start().isBefore(slotEnd) && i.end().isAfter(slotStart))
            .count();
        return overlapping < settings.chairs();
    }

    /**
     * The most intervals that are taken at the same moment anywhere inside the half-open window
     * {@code [from, to)}: a sweep over the start and end events clipped to the window. Back-to-back intervals
     * ({@code end == next start}) never count as simultaneous.
     */
    public static int peakOverlap(Instant from, Instant to, List<Interval> taken) {
        List<Instant[]> events = new ArrayList<>();
        for (Interval i : taken) {
            Instant start = i.start().isAfter(from) ? i.start() : from;
            Instant end = i.end().isBefore(to) ? i.end() : to;
            if (start.isBefore(end)) {
                events.add(new Instant[] {start, null});
                events.add(new Instant[] {end, end});
            }
        }
        // At the same instant, ends (non-null marker) sort before starts so touching intervals do not stack.
        events.sort(Comparator.<Instant[], Instant>comparing(e -> e[0]).thenComparing(e -> e[1] == null ? 1 : 0));
        int current = 0;
        int peak = 0;
        for (Instant[] e : events) {
            current += e[1] == null ? 1 : -1;
            peak = Math.max(peak, current);
        }
        return peak;
    }

    public boolean isSlotStart(Instant candidate, Instant now) {
        return slotStarts(now).contains(candidate);
    }
}
