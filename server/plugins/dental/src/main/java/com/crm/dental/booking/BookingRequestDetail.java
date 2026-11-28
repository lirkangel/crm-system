package com.crm.dental.booking;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * One request for staff. {@code note} is null unless the caller may read health text and the patient wrote one.
 * {@code matches} are existing patients with the same phone, so staff can pick one on confirming.
 */
public record BookingRequestDetail(
        BookingRequestView request,
        String note,
        List<Match> matches,
        UUID appointmentId,
        String declineReason) {

    public record Match(UUID patientId, String fullName, LocalDate dateOfBirth) {
    }
}
