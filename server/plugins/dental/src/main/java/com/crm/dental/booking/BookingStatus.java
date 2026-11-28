package com.crm.dental.booking;

/** Life of an online booking request: only {@code PENDING} holds a slot. */
public enum BookingStatus {
    PENDING, CONFIRMED, DECLINED, EXPIRED
}
