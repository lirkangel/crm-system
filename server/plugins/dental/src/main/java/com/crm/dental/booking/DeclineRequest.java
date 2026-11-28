package com.crm.dental.booking;

import jakarta.validation.constraints.Size;

/** Body of {@code POST /booking-requests/{id}/decline}. The reason is for staff only and never goes to the audit. */
public record DeclineRequest(@Size(max = 200) String reason) {
}
