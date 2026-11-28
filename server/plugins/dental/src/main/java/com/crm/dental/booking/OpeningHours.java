package com.crm.dental.booking;

import java.time.DayOfWeek;
import java.time.LocalTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

/**
 * Weekly opening hours in clinic time, for example {@code MON-FRI 08:00-12:00,13:30-19:00;SAT 08:00-12:00}.
 * Days that are not listed are closed.
 */
public final class OpeningHours {

    private static final String PREFIX = "dental.booking.hours: ";
    private static final Map<String, DayOfWeek> DAYS = Map.of(
        "MON", DayOfWeek.MONDAY, "TUE", DayOfWeek.TUESDAY, "WED", DayOfWeek.WEDNESDAY,
        "THU", DayOfWeek.THURSDAY, "FRI", DayOfWeek.FRIDAY, "SAT", DayOfWeek.SATURDAY,
        "SUN", DayOfWeek.SUNDAY);

    /** A half-open time range within one day, {@code start < end}. */
    public record LocalTimeRange(LocalTime start, LocalTime end) { }

    private final Map<DayOfWeek, List<LocalTimeRange>> byDay;

    private OpeningHours(Map<DayOfWeek, List<LocalTimeRange>> byDay) {
        this.byDay = byDay;
    }

    public static OpeningHours parse(String spec) {
        if (spec == null || spec.isBlank()) {
            throw error("must not be blank");
        }
        Map<DayOfWeek, List<LocalTimeRange>> byDay = new EnumMap<>(DayOfWeek.class);
        for (String group : spec.split(";", -1)) {
            String g = group.trim();
            if (g.isEmpty()) {
                throw error("empty group");
            }
            String[] parts = g.split("\\s+", 2);
            if (parts.length < 2) {
                throw error("group '" + g + "' needs days and time ranges");
            }
            List<LocalTimeRange> ranges = new ArrayList<>();
            for (String r : parts[1].split(",", -1)) {
                ranges.add(parseRange(r.trim()));
            }
            for (DayOfWeek day : parseDays(parts[0])) {
                List<LocalTimeRange> list = byDay.computeIfAbsent(day, d -> new ArrayList<>());
                list.addAll(ranges);
            }
        }
        for (Map.Entry<DayOfWeek, List<LocalTimeRange>> e : byDay.entrySet()) {
            List<LocalTimeRange> sorted = new ArrayList<>(e.getValue());
            sorted.sort(Comparator.comparing(LocalTimeRange::start));
            for (int i = 1; i < sorted.size(); i++) {
                if (sorted.get(i).start().isBefore(sorted.get(i - 1).end())) {
                    throw error("overlapping ranges on " + e.getKey());
                }
            }
            e.setValue(List.copyOf(sorted));
        }
        return new OpeningHours(byDay);
    }

    public List<LocalTimeRange> rangesOn(DayOfWeek day) {
        return byDay.getOrDefault(day, List.of());
    }

    private static List<DayOfWeek> parseDays(String token) {
        String[] ends = token.split("-", -1);
        if (ends.length > 2) {
            throw error("bad day range '" + token + "'");
        }
        DayOfWeek from = day(ends[0]);
        DayOfWeek to = ends.length == 2 ? day(ends[1]) : from;
        if (to.getValue() < from.getValue()) {
            throw error("day range '" + token + "' must not wrap");
        }
        List<DayOfWeek> days = new ArrayList<>();
        for (int i = from.getValue(); i <= to.getValue(); i++) {
            days.add(DayOfWeek.of(i));
        }
        return days;
    }

    private static DayOfWeek day(String name) {
        DayOfWeek d = DAYS.get(name);
        if (d == null) {
            throw error("unknown day '" + name + "'");
        }
        return d;
    }

    private static LocalTimeRange parseRange(String r) {
        String[] ends = r.split("-", -1);
        if (ends.length != 2) {
            throw error("bad time range '" + r + "'");
        }
        LocalTime start = time(ends[0]);
        LocalTime end = time(ends[1]);
        if (!start.isBefore(end)) {
            throw error("range '" + r + "' must end after it starts");
        }
        return new LocalTimeRange(start, end);
    }

    private static LocalTime time(String t) {
        if (!t.matches("\\d{2}:\\d{2}")) {
            throw error("bad time '" + t + "', expected HH:mm");
        }
        try {
            return LocalTime.parse(t);
        } catch (DateTimeParseException e) {
            throw error("bad time '" + t + "'");
        }
    }

    private static IllegalArgumentException error(String what) {
        return new IllegalArgumentException(PREFIX + what);
    }
}
