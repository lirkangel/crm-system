package com.crm.dental.booking;

import com.crm.dental.previsit.ReasonCode;

import java.time.LocalDate;
import java.time.OffsetDateTime;

/**
 * A patient's online booking request. Not bean-validated: {@link BookingService} answers every failure as
 * {@code DENTAL_INVALID_FORM} naming the field, never echoing its value. {@code website} is a honeypot that
 * people never see, so it is always empty for them.
 */
public record BookingRequestBody(
    String fullName,
    String phone,
    LocalDate dateOfBirth,
    ReasonCode reasonCode,
    String note,
    OffsetDateTime startsAt,
    Boolean consent,
    String noticeVersion,
    String website) {
}
