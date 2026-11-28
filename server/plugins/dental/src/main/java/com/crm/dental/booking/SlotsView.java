package com.crm.dental.booking;

import java.time.LocalDate;
import java.util.List;

/**
 * The free times of the online booking calendar, today through the horizon. Only days with a free slot are
 * listed, and only times ({@code HH:mm}, clinic time), never how many chairs are left. {@code clinicPhone} is the
 * optional number to call when online booking cannot help, null when the clinic has not set one.
 */
public record SlotsView(int slotMinutes, String noticeVersion, String clinicName, String clinicPhone,
                        List<Day> days) {

    public record Day(LocalDate date, List<String> slots) {
    }
}
