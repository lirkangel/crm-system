package com.crm.dental.booking;

import com.crm.dental.DentalConfig;
import com.crm.dental.DentalErrors;
import com.crm.dental.IfMatch;
import com.crm.dental.appointment.AppointmentService;
import com.crm.dental.appointment.AppointmentView;
import com.crm.dental.appointment.BookRequest;
import com.crm.dental.crypto.FieldCipher;
import com.crm.dental.patient.PatientRepository;
import com.crm.dental.patient.PatientRequest;
import com.crm.foundation.Plugin.AuditRecorder;
import com.crm.foundation.Plugin.CurrentUser;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

/**
 * What staff do with online booking requests: list, read, confirm into an appointment, decline. Confirm and decline
 * run under {@link BookingLock}, like every decision about a free slot. The audit gets ids only: never a name,
 * phone, note or decline reason.
 */
@Service
public class BookingStaffService {

    static final String ENTITY_TYPE = "dental.booking_request";
    static final String AUDIT_NOTE_VIEW = "BOOKING_NOTE_VIEW";
    static final String AUDIT_CONFIRM = "BOOKING_REQUEST_CONFIRM";
    static final String AUDIT_DECLINE = "BOOKING_REQUEST_DECLINE";

    private static final Instant FROM_EVER = Instant.parse("1970-01-01T00:00:00Z");
    private static final Instant TO_EVER = Instant.parse("3000-01-01T00:00:00Z");
    private static final int MAX_MATCHES = 20;

    private final BookingRequestRepository requests;
    private final PatientRepository patients;
    private final AppointmentService appointments;
    private final BookingLock bookingLock;
    private final BookingSettings settings;
    private final Holds holds;
    private final FieldCipher fieldCipher;
    private final AuditRecorder audit;
    private final CurrentUser currentUser;
    private final Clock dentalClock;

    BookingStaffService(BookingRequestRepository requests, PatientRepository patients, AppointmentService appointments,
                        BookingLock bookingLock, BookingSettings settings, Holds holds, FieldCipher fieldCipher,
                        AuditRecorder audit, CurrentUser currentUser, @Qualifier("dentalClock") Clock dentalClock) {
        this.requests = requests;
        this.patients = patients;
        this.appointments = appointments;
        this.bookingLock = bookingLock;
        this.settings = settings;
        this.holds = holds;
        this.fieldCipher = fieldCipher;
        this.audit = audit;
        this.currentUser = currentUser;
        this.dentalClock = dentalClock;
    }

    /**
     * Requests of one status by start time, optionally within the clinic dates {@code from} to {@code to}
     * (inclusive). {@code PENDING} (the default) lists only those not yet started; {@code EXPIRED} also those
     * pending whose start has passed.
     */
    @Transactional(readOnly = true)
    public List<BookingRequestView> list(BookingStatus status, LocalDate from, LocalDate to) {
        Instant now = dentalClock.instant();
        Instant start = from == null ? FROM_EVER : from.atStartOfDay(DentalConfig.CLINIC_ZONE).toInstant();
        Instant end = to == null ? TO_EVER : to.plusDays(1).atStartOfDay(DentalConfig.CLINIC_ZONE).toInstant();
        BookingStatus wanted = status == null ? BookingStatus.PENDING : status;
        List<BookingRequest> found = switch (wanted) {
            case PENDING -> requests.findOpenBetween(now, start, end);
            case EXPIRED -> requests.findExpiredBetween(now, start, end);
            default -> requests.findByStatusBetween(wanted, start, end);
        };
        return found.stream().map(request -> BookingRequestView.of(request, now)).toList();
    }

    /**
     * One request. The note is decrypted only when {@code withNote} and one exists; that read is audited, in the
     * same transaction and after the decryption, so an unreadable note leaves no audit row. {@code matches} (existing
     * patients with the same phone) are looked up only when {@code withMatches}, i.e. the caller may read patients.
     *
     * @throws com.crm.foundation.Plugin.PluginProblem {@code DENTAL_NOT_FOUND} (404);
     *         {@code DENTAL_FIELD_UNREADABLE} (500) when the stored note fails authentication
     */
    @Transactional
    public BookingRequestDetail detail(UUID id, boolean withNote, boolean withMatches) {
        BookingRequest request = load(id);
        String note = null;
        if (withNote && request.getNoteEnc() != null) {
            try {
                note = fieldCipher.decrypt(request.getNoteEnc(), (id + ":note").getBytes(StandardCharsets.UTF_8));
            } catch (IllegalStateException e) {
                throw DentalErrors.fieldUnreadable();
            }
            audit.record(ENTITY_TYPE, id, AUDIT_NOTE_VIEW, null, null);
        }
        List<BookingRequestDetail.Match> matches = !withMatches ? List.of()
            : patients.findByPhone(request.getPhone(), PageRequest.of(0, MAX_MATCHES))
                .stream().map(p -> new BookingRequestDetail.Match(p.getId(), p.getFullName(), p.getDateOfBirth())).toList();
        return new BookingRequestDetail(BookingRequestView.of(request, dentalClock.instant()), note, matches,
            request.getAppointmentId(), request.getDeclineReason());
    }

    /**
     * Turns a pending request into a booked appointment. Under the lock: the request must still be pending and
     * not started, the target time must have a free chair (or {@code override}), then the appointment is booked
     * through {@link AppointmentService#book} (its audit and change event unchanged), and the request is linked.
     *
     * @throws com.crm.foundation.Plugin.PluginProblem {@code DENTAL_NOT_FOUND} (404) for the request or the given
     *         patient; {@code DENTAL_REQUEST_CLOSED} (409); {@code DENTAL_VERSION_REQUIRED} (428);
     *         {@code DENTAL_SLOT_FULL} (409); {@code DENTAL_INVALID_APPOINTMENT} (400) for a moved time in the past;
     *         a stale {@code If-Match} is a 409. The closed check precedes {@code If-Match}, so a stale second
     *         decision answers {@code DENTAL_REQUEST_CLOSED}.
     */
    @Transactional
    public AppointmentView confirm(UUID id, ConfirmRequest body, String ifMatch) {
        bookingLock.acquire();
        BookingRequest request = loadOpen(id, ifMatch);
        Instant now = dentalClock.instant();
        ConfirmRequest options = body == null ? new ConfirmRequest(null, null, null, null, null) : body;

        OffsetDateTime startsAt = options.startsAt() != null ? options.startsAt()
            : request.getStartsAt().atZone(DentalConfig.CLINIC_ZONE).toOffsetDateTime();
        if (options.startsAt() != null && options.startsAt().toInstant().isBefore(now)) {
            throw DentalErrors.invalidAppointment("startsAt must not be in the past");
        }
        int minutes = options.durationMinutes() != null ? options.durationMinutes() : request.getDurationMinutes();
        if (minutes < 5 || minutes > AppointmentService.MAX_MINUTES) {
            throw DentalErrors.invalidAppointment("durationMinutes must be between 5 and " + AppointmentService.MAX_MINUTES);
        }
        Instant from = startsAt.toInstant();
        Instant to = from.plus(Duration.ofMinutes(minutes));
        long overlapping = holds.taken(from, to, id).stream()
            .filter(i -> i.start().isBefore(to) && i.end().isAfter(from)).count();
        if (overlapping >= settings.chairs() && !Boolean.TRUE.equals(options.override())) {
            throw DentalErrors.slotFull("No chair is free at this time; confirm with override to book it anyway");
        }

        PatientRequest newPatient = options.patientId() != null ? null : new PatientRequest(
            request.getFullName(), request.getPhone(), request.getDateOfBirth(), null, null, null, null);
        AppointmentView appointment = appointments.book(new BookRequest(options.patientId(), newPatient, startsAt,
            minutes, options.dentist(), label(request)));

        request.setStatus(BookingStatus.CONFIRMED);
        request.setDecidedAt(now.truncatedTo(ChronoUnit.MICROS));
        request.setDecidedBy(currentUser.id().orElse(null));
        request.setAppointmentId(appointment.id());
        requests.saveAndFlush(request);
        audit.record(ENTITY_TYPE, id, AUDIT_CONFIRM, null, "{\"appointmentId\": \"" + appointment.id() + "\"}");
        return appointment;
    }

    /**
     * Declines a pending request, which frees its slot.
     *
     * @throws com.crm.foundation.Plugin.PluginProblem {@code DENTAL_NOT_FOUND} (404);
     *         {@code DENTAL_REQUEST_CLOSED} (409); {@code DENTAL_VERSION_REQUIRED} (428); a stale
     *         {@code If-Match} is a 409. The closed check precedes {@code If-Match}, so a stale second decision
     *         answers {@code DENTAL_REQUEST_CLOSED}.
     */
    @Transactional
    public BookingRequestView decline(UUID id, DeclineRequest body, String ifMatch) {
        bookingLock.acquire();
        BookingRequest request = loadOpen(id, ifMatch);
        Instant now = dentalClock.instant();
        String reason = body == null || body.reason() == null || body.reason().isBlank() ? null : body.reason().trim();
        request.setStatus(BookingStatus.DECLINED);
        request.setDecidedAt(now.truncatedTo(ChronoUnit.MICROS));
        request.setDecidedBy(currentUser.id().orElse(null));
        request.setDeclineReason(reason);
        BookingRequest saved = requests.saveAndFlush(request);
        audit.record(ENTITY_TYPE, id, AUDIT_DECLINE, null, null);
        return BookingRequestView.of(saved, now);
    }

    private BookingRequest load(UUID id) {
        return requests.findById(id).orElseThrow(() -> DentalErrors.notFound("Booking request not found"));
    }

    /** The request, still pending with its start ahead, and at the version the caller saw. */
    private BookingRequest loadOpen(UUID id, String ifMatch) {
        BookingRequest request = load(id);
        if (request.getStatus() != BookingStatus.PENDING || !request.getStartsAt().isAfter(dentalClock.instant())) {
            throw DentalErrors.requestClosed("This booking request is no longer pending");
        }
        IfMatch.requireVersion(ifMatch, request.getVersion(), BookingRequest.class, id);
        return request;
    }

    /** The reason code as the clinic writes it: never the patient's note. */
    private static String label(BookingRequest request) {
        return switch (request.getReasonCode()) {
            case CHECKUP -> "Khám tổng quát";
            case PAIN -> "Đau răng";
            case CLEANING -> "Cạo vôi răng";
            case OTHER -> "Khác";
        };
    }
}
