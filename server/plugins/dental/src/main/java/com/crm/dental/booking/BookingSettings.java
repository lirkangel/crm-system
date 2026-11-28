package com.crm.dental.booking;

import java.time.LocalDate;
import java.util.Set;

/** Validated clinic calendar settings (spec 6.1). Out-of-range values name the setting. */
public record BookingSettings(
    boolean enabled,
    OpeningHours hours,
    Set<LocalDate> closedDates,
    int slotMinutes,
    int chairs,
    int horizonDays,
    int leadMinutes,
    int maxPendingPerPhone,
    int maxPerClientPerDay,
    int maxPendingTotal) {

    public BookingSettings {
        if (hours == null) {
            throw new IllegalArgumentException("dental.booking.hours: must not be null");
        }
        closedDates = closedDates == null ? Set.of() : Set.copyOf(closedDates);
        range("slot-minutes", slotMinutes, 5, 240);
        range("chairs", chairs, 1, 20);
        range("horizon-days", horizonDays, 1, 90);
        range("lead-minutes", leadMinutes, 0, 10080);
        range("max-pending-per-phone", maxPendingPerPhone, 1, Integer.MAX_VALUE);
        range("max-per-client-per-day", maxPerClientPerDay, 1, Integer.MAX_VALUE);
        range("max-pending-total", maxPendingTotal, 1, Integer.MAX_VALUE);
    }

    private static void range(String name, int value, int min, int max) {
        if (value < min || value > max) {
            throw new IllegalArgumentException("dental.booking." + name + " must be at least " + min
                + (max == Integer.MAX_VALUE ? "" : " and at most " + max));
        }
    }
}
