package com.crm.dental.booking;

import jakarta.validation.constraints.Size;

import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * Body of {@code POST /booking-requests/{id}/confirm}; every field is optional. Without {@code patientId} a patient
 * is created from the request; without {@code startsAt} or {@code durationMinutes} the request's own are used;
 * {@code override} confirms into a time with no free chair.
 */
public record ConfirmRequest(
        UUID patientId,
        OffsetDateTime startsAt,
        Integer durationMinutes,
        @Size(max = 200) String dentist,
        Boolean override) {
}
