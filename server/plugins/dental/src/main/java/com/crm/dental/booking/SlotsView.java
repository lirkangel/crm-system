package com.crm.dental.booking;

import java.time.LocalDate;
import java.util.List;

/**
 * The free times of the online booking calendar, today through the horizon. Only days with a free slot are
 * listed, and only times ({@code HH:mm}, clinic time), never how many chairs are left.
 */
public record SlotsView(int slotMinutes, String noticeVersion, String clinicName, List<Day> days) {

    public record Day(LocalDate date, List<String> slots) {
    }
}
