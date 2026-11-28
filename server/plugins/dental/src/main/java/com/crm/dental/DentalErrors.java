package com.crm.dental;

import com.crm.foundation.Plugin.PluginProblem;

/**
 * Stable error codes of the dental API and the problems carrying them (rendered by Foundation as problem+json
 * with the code as a property). Details never carry identity or health values.
 */
public final class DentalErrors {

    public static final String NOT_FOUND = "DENTAL_NOT_FOUND";
    public static final String INVALID_PHONE = "DENTAL_INVALID_PHONE";
    public static final String INVALID_PATIENT = "DENTAL_INVALID_PATIENT";
    public static final String INVALID_APPOINTMENT = "DENTAL_INVALID_APPOINTMENT";
    public static final String INVALID_QUERY = "DENTAL_INVALID_QUERY";
    public static final String INVALID_STATE = "DENTAL_INVALID_STATE";
    public static final String VERSION_REQUIRED = "DENTAL_VERSION_REQUIRED";
    public static final String PUBLIC_DISABLED = "DENTAL_PUBLIC_DISABLED";
    public static final String INVALID_FORM = "DENTAL_INVALID_FORM";
    public static final String VISIT_CLOSED = "DENTAL_VISIT_CLOSED";
    public static final String FIELD_UNREADABLE = "DENTAL_FIELD_UNREADABLE";
    public static final String FORM_CHANGED = "DENTAL_FORM_CHANGED";
    public static final String CHECK_FAILED = "DENTAL_CHECK_FAILED";
    public static final String CHECK_LOCKED = "DENTAL_CHECK_LOCKED";
    public static final String SCAN_UNREADABLE = "DENTAL_SCAN_UNREADABLE";
    public static final String SCAN_UNSUPPORTED = "DENTAL_SCAN_UNSUPPORTED";
    public static final String SCAN_LIMIT = "DENTAL_SCAN_LIMIT";
    public static final String SCAN_BUSY = "DENTAL_SCAN_BUSY";
    public static final String SLOT_TAKEN = "DENTAL_SLOT_TAKEN";
    public static final String BOOKING_LIMIT = "DENTAL_BOOKING_LIMIT";
    public static final String BOOKING_FULL = "DENTAL_BOOKING_FULL";
    public static final String NOTICE_CHANGED = "DENTAL_NOTICE_CHANGED";
    public static final String SLOT_FULL = "DENTAL_SLOT_FULL";
    public static final String REQUEST_CLOSED = "DENTAL_REQUEST_CLOSED";

    private DentalErrors() {
    }

    /** 404: no such patient, appointment or form. */
    public static PluginProblem notFound(String detail) {
        return new PluginProblem(404, NOT_FOUND, detail);
    }

    /** 400: patient data failed the clinic's rules (name, phone, date of birth). */
    public static PluginProblem invalidPatient(String detail) {
        return new PluginProblem(400, INVALID_PATIENT, detail);
    }

    /** 400: the phone is not a Vietnamese mobile number. The value is never echoed. */
    public static PluginProblem invalidPhone(String detail) {
        return new PluginProblem(400, INVALID_PHONE, detail);
    }

    /** 400: appointment data failed the clinic's rules (time, duration). */
    public static PluginProblem invalidAppointment(String detail) {
        return new PluginProblem(400, INVALID_APPOINTMENT, detail);
    }

    /** 400: malformed query parameters. */
    public static PluginProblem invalidQuery(String detail) {
        return new PluginProblem(400, INVALID_QUERY, detail);
    }

    /** 409: the appointment's status doesn't allow the requested change. */
    public static PluginProblem invalidState(String detail) {
        return new PluginProblem(409, INVALID_STATE, detail);
    }

    /** 428: an update arrived without the {@code If-Match} version. */
    public static PluginProblem versionRequired(String detail) {
        return new PluginProblem(428, VERSION_REQUIRED, detail);
    }

    /** 409: the public patient route is switched off, so no link can be created. */
    public static PluginProblem publicDisabled(String detail) {
        return new PluginProblem(409, PUBLIC_DISABLED, detail);
    }

    /** 400: the pre-visit form failed validation. */
    public static PluginProblem invalidForm(String detail) {
        return new PluginProblem(400, INVALID_FORM, detail);
    }

    /** 409: the pre-visit link or form is closed: the visit day is over or the appointment is no longer booked. */
    public static PluginProblem visitClosed(String detail) {
        return new PluginProblem(409, VISIT_CLOSED, detail);
    }

    /** 409: the form was resubmitted after staff read it, so what they reviewed is no longer what is stored. */
    public static PluginProblem formChanged(String detail) {
        return new PluginProblem(409, FORM_CHANGED, detail);
    }

    /** 500: stored health answers failed authentication or could not be read; nothing is returned. */
    public static PluginProblem fieldUnreadable() {
        return new PluginProblem(500, FIELD_UNREADABLE, "The stored answers could not be read");
    }

    /** 403: the date of birth of the previous-answers check does not match the patient record. */
    public static PluginProblem checkFailed(String detail) {
        return new PluginProblem(403, CHECK_FAILED, detail);
    }

    /** 423: five wrong dates of birth: the previous-answers check is locked for this link. */
    public static PluginProblem checkLocked(String detail) {
        return new PluginProblem(423, CHECK_LOCKED, detail);
    }

    /** 400: the upload is not a readable image, or its QR code is missing or not a CCCD's. */
    public static PluginProblem scanUnreadable(String detail) {
        return new PluginProblem(400, SCAN_UNREADABLE, detail);
    }

    /** 415: the upload is neither JPEG nor PNG. */
    public static PluginProblem scanUnsupportedType(String detail) {
        return new PluginProblem(415, SCAN_UNSUPPORTED, detail);
    }

    /** 413: the upload is over 10 MB (same code as the type error: the remedy is the same, retake). */
    public static PluginProblem scanTooLarge(String detail) {
        return new PluginProblem(413, SCAN_UNSUPPORTED, detail);
    }

    /** 409: the appointment already holds the maximum number of scans. */
    public static PluginProblem scanLimit(String detail) {
        return new PluginProblem(409, SCAN_LIMIT, detail);
    }

    /** 503: too many QR decodes are running; retry shortly. */
    public static PluginProblem scanBusy(String detail) {
        return new PluginProblem(503, SCAN_BUSY, detail);
    }

    /** 409: the requested time is not (or no longer) a free slot of the online booking calendar. */
    public static PluginProblem slotTaken(String detail) {
        return new PluginProblem(409, SLOT_TAKEN, detail);
    }

    /**
     * 429: the per-phone or the per-client booking cap is reached. One code for both, so the answer never tells
     * whether a phone already has a booking.
     */
    public static PluginProblem bookingLimit(String detail) {
        return new PluginProblem(429, BOOKING_LIMIT, detail);
    }

    /** 409: the clinic-wide cap of pending online requests is reached; the patient should call. */
    public static PluginProblem bookingFull(String detail) {
        return new PluginProblem(409, BOOKING_FULL, detail);
    }

    /** 409: the consent notice the patient saw is not the current one; the page reloads the text. */
    public static PluginProblem noticeChanged(String detail) {
        return new PluginProblem(409, NOTICE_CHANGED, detail);
    }

    /** 409: confirming would exceed the chairs of the slot (staff may override). */
    public static PluginProblem slotFull(String detail) {
        return new PluginProblem(409, SLOT_FULL, detail);
    }

    /** 409: the booking request is no longer pending (already decided, or expired). */
    public static PluginProblem requestClosed(String detail) {
        return new PluginProblem(409, REQUEST_CLOSED, detail);
    }
}
