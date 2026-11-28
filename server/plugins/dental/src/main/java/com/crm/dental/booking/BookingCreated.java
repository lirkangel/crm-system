package com.crm.dental.booking;

import java.time.OffsetDateTime;

/** The answer to a booking request: the reference to quote and the requested time at the clinic's offset. */
public record BookingCreated(String reference, OffsetDateTime startsAt) {
}
