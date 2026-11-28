package com.crm.dental.booking;

import com.crm.dental.appointment.Appointment;
import com.crm.dental.appointment.AppointmentRepository;
import com.crm.dental.appointment.AppointmentService;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/** The time already taken: booked appointments and pending requests that have not started. */
@Component
public class Holds {

    /** The longest appointment: rows starting earlier than this before the window cannot reach it. */
    private static final Duration LONGEST = Duration.ofMinutes(AppointmentService.MAX_MINUTES);

    private final AppointmentRepository appointments;
    private final BookingRequestRepository requests;
    private final Clock dentalClock;

    Holds(AppointmentRepository appointments, BookingRequestRepository requests, @Qualifier("dentalClock") Clock dentalClock) {
        this.appointments = appointments;
        this.requests = requests;
        this.dentalClock = dentalClock;
    }

    /**
     * Intervals overlapping {@code [from, to)}.
     *
     * @param excludeRequestId a pending request not to count (the one being confirmed), or null
     */
    @Transactional(readOnly = true)
    public List<BookingCalendar.Interval> taken(Instant from, Instant to, UUID excludeRequestId) {
        Instant after = from.minus(LONGEST);
        List<BookingCalendar.Interval> taken = new ArrayList<>();
        for (Appointment appointment : appointments.findBookedStartingBetween(after, to)) {
            add(taken, appointment.getStartsAt(), appointment.getDurationMinutes(), from);
        }
        for (BookingRequest request : requests.findHolding(Instant.now(dentalClock), after, to)) {
            if (!request.getId().equals(excludeRequestId)) {
                add(taken, request.getStartsAt(), request.getDurationMinutes(), from);
            }
        }
        return taken;
    }

    private static void add(List<BookingCalendar.Interval> taken, Instant start, int minutes, Instant from) {
        Instant end = start.plus(Duration.ofMinutes(minutes));
        if (end.isAfter(from)) {
            taken.add(new BookingCalendar.Interval(start, end));
        }
    }
}
