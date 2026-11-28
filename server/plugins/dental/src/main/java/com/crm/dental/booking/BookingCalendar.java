package com.crm.dental.booking;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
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

    public boolean isSlotStart(Instant candidate, Instant now) {
        return slotStarts(now).contains(candidate);
    }
}
