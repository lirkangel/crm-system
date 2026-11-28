package com.crm.dental.booking;

import com.crm.dental.DentalConfig;
import com.crm.dental.previsit.ReasonCode;

import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * An online booking request as served to staff. It has no note. {@code startsAt} and {@code createdAt} carry the
 * clinic's UTC offset. A pending request whose start has passed is reported as {@code EXPIRED}.
 */
public record BookingRequestView(
        UUID id,
        String reference,
        String fullName,
        String phone,
        LocalDate dateOfBirth,
        ReasonCode reasonCode,
        OffsetDateTime startsAt,
        int durationMinutes,
        String status,
        OffsetDateTime createdAt,
        long version) {

    static BookingRequestView of(BookingRequest request, Instant now) {
        BookingStatus status = request.getStatus() == BookingStatus.PENDING && !request.getStartsAt().isAfter(now)
            ? BookingStatus.EXPIRED : request.getStatus();
        return new BookingRequestView(request.getId(), request.getReference(), request.getFullName(), request.getPhone(),
            request.getDateOfBirth(), request.getReasonCode(),
            request.getStartsAt().atZone(DentalConfig.CLINIC_ZONE).toOffsetDateTime(), request.getDurationMinutes(),
            status.name(), request.getCreatedAt().atZone(DentalConfig.CLINIC_ZONE).toOffsetDateTime(),
            request.getVersion() == null ? 0 : request.getVersion());
    }
}
