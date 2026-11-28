package com.crm.dental.booking;

import com.crm.dental.DentalConfig;
import com.crm.dental.DentalErrors;
import com.crm.dental.DentalSite;
import com.crm.dental.Phones;
import com.crm.dental.crypto.FieldCipher;
import com.crm.foundation.Plugin.PluginProblem;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The public side of online booking: the free slots, and a patient's request that holds one until staff decide.
 * Capacity is decided under {@link BookingLock}, so two patients cannot take the last chair at once. Problem
 * details name the failing field or rule, never a value the patient sent.
 */
@Service
public class BookingService {

    /** The consent notice the booking page shows; a request made under another text is refused. */
    public static final String NOTICE_VERSION = "booking-2026-11";

    private static final Logger LOG = LoggerFactory.getLogger(BookingService.class);

    static final int NAME_MIN = 2;
    static final int NAME_MAX = 200;
    static final int NOTE_MAX = 500;
    static final int MAX_AGE_YEARS = 120;
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm");

    private final BookingSettings settings;
    private final BookingCalendar calendar;
    private final BookingRequestRepository requests;
    private final BookingLock bookingLock;
    private final Holds holds;
    private final FieldCipher fieldCipher;
    private final DentalSite dentalSite;
    private final Clock dentalClock;

    BookingService(BookingSettings settings, BookingRequestRepository requests, BookingLock bookingLock, Holds holds,
                   FieldCipher fieldCipher, DentalSite dentalSite, @Qualifier("dentalClock") Clock dentalClock) {
        this.settings = settings;
        this.calendar = new BookingCalendar(settings, DentalConfig.CLINIC_ZONE);
        this.requests = requests;
        this.bookingLock = bookingLock;
        this.holds = holds;
        this.fieldCipher = fieldCipher;
        this.dentalSite = dentalSite;
        this.dentalClock = dentalClock;
    }

    /** The free slots from now through the horizon, grouped by clinic day; days without one are left out. */
    @Transactional(readOnly = true)
    public SlotsView slots() {
        Instant now = dentalClock.instant();
        List<Instant> starts = calendar.slotStarts(now);
        Map<LocalDate, List<String>> byDay = new LinkedHashMap<>();
        if (!starts.isEmpty()) {
            List<BookingCalendar.Interval> taken =
                holds.taken(starts.get(0), starts.get(starts.size() - 1).plus(slot()), null);
            for (Instant start : starts) {
                if (calendar.isFree(start, taken)) {
                    ZonedDateTime local = start.atZone(DentalConfig.CLINIC_ZONE);
                    byDay.computeIfAbsent(local.toLocalDate(), d -> new ArrayList<>()).add(TIME.format(local));
                }
            }
        }
        List<SlotsView.Day> days = byDay.entrySet().stream()
            .map(e -> new SlotsView.Day(e.getKey(), List.copyOf(e.getValue())))
            .toList();
        return new SlotsView(settings.slotMinutes(), NOTICE_VERSION, dentalSite.displayName(), dentalSite.displayPhone(), days);
    }

    /**
     * Stores a pending request holding its slot. A filled honeypot gets an answer like a success, with a reference
     * that is never stored. There is deliberately no per-phone cap: any answer it gave would tell a stranger typing a
     * phone whether that person has bookings.
     *
     * @param clientKey the client the public rate limit counted this request as; only its keyed digest is stored
     * @throws PluginProblem {@code DENTAL_INVALID_FORM} (400) naming the field; {@code DENTAL_NOTICE_CHANGED}
     *         (409); {@code DENTAL_BOOKING_LIMIT} (429) for the per-client cap; {@code DENTAL_BOOKING_FULL} (409);
     *         {@code DENTAL_SLOT_TAKEN} (409)
     */
    @Transactional
    public BookingCreated create(BookingRequestBody body, String clientKey) {
        if (body != null && body.website() != null && !body.website().isBlank()) {
            LOG.info("Booking honeypot hit");
            return pretendCreated(body);
        }
        Instant now = dentalClock.instant();
        Valid valid = validate(body, now);
        if (!NOTICE_VERSION.equals(body.noticeVersion())) {
            throw DentalErrors.noticeChanged("The consent notice has changed; please read it again");
        }

        bookingLock.acquire();
        byte[] clientKeyHash = fieldCipher.clientKeyDigest(clientKey);
        Instant startOfToday = now.atZone(DentalConfig.CLINIC_ZONE).toLocalDate()
            .atStartOfDay(DentalConfig.CLINIC_ZONE).toInstant();
        if (requests.countByClientKeyHashAndCreatedAtGreaterThanEqual(clientKeyHash, startOfToday)
                >= settings.maxPerClientPerDay()) {
            throw DentalErrors.bookingLimit("Too many booking requests; please call the clinic");
        }
        if (requests.countPendingFuture(now) >= settings.maxPendingTotal()) {
            throw DentalErrors.bookingFull("Online booking is full; please call the clinic");
        }
        Instant start = valid.startsAt();
        if (!calendar.isSlotStart(start, now)
                || !calendar.isFree(start, holds.taken(start, start.plus(slot()), null))) {
            throw DentalErrors.slotTaken("This time is not available; please choose another");
        }

        BookingRequest request = new BookingRequest();
        request.setReference(References.next(requests::existsByReference));
        request.setFullName(valid.fullName());
        request.setPhone(valid.phone());
        request.setDateOfBirth(body.dateOfBirth());
        request.setReasonCode(body.reasonCode());
        if (valid.note() != null) {
            request.setNoteEnc(fieldCipher.encrypt(valid.note(),
                (request.getId() + ":note").getBytes(StandardCharsets.UTF_8)));
        }
        request.setStartsAt(start);
        request.setDurationMinutes(settings.slotMinutes());
        request.setStatus(BookingStatus.PENDING);
        request.setClientKeyHash(clientKeyHash);
        Instant created = now.truncatedTo(ChronoUnit.MICROS);
        request.setConsentAt(created);
        request.setNoticeVersion(NOTICE_VERSION);
        request.setCreatedAt(created);
        BookingRequest saved = requests.save(request);
        return new BookingCreated(saved.getReference(), clinicTime(saved.getStartsAt()));
    }

    /** The answer to a filled honeypot: shaped exactly like a success, with a fresh reference that is never stored. */
    private static BookingCreated pretendCreated(BookingRequestBody body) {
        return new BookingCreated(References.next(reference -> false),
            body.startsAt() == null ? null : clinicTime(body.startsAt().toInstant()));
    }

    /** The checked, normalised fields of a request. */
    private record Valid(String fullName, String phone, String note, Instant startsAt) {
    }

    private static Valid validate(BookingRequestBody body, Instant now) {
        if (body == null) {
            throw DentalErrors.invalidForm("The booking request is required");
        }
        String name = body.fullName() == null ? "" : body.fullName().trim();
        if (name.length() < NAME_MIN || name.length() > NAME_MAX) {
            throw DentalErrors.invalidForm("fullName must be " + NAME_MIN + " to " + NAME_MAX + " characters");
        }
        if (name.chars().anyMatch(Character::isISOControl)) {
            throw DentalErrors.invalidForm("fullName must not contain control characters");
        }
        String phone;
        try {
            phone = Phones.normalize(body.phone());
        } catch (PluginProblem e) {
            throw DentalErrors.invalidForm("phone must be a Vietnamese mobile number");
        }
        LocalDate today = now.atZone(DentalConfig.CLINIC_ZONE).toLocalDate();
        LocalDate dob = body.dateOfBirth();
        if (dob == null || !dob.isBefore(today) || dob.isBefore(today.minusYears(MAX_AGE_YEARS))) {
            throw DentalErrors.invalidForm(
                "dateOfBirth must be in the past and at most " + MAX_AGE_YEARS + " years ago");
        }
        if (body.reasonCode() == null) {
            throw DentalErrors.invalidForm("reasonCode is required");
        }
        String note = body.note() == null || body.note().isBlank() ? null : body.note().trim();
        if (note != null && note.length() > NOTE_MAX) {
            throw DentalErrors.invalidForm("note must be at most " + NOTE_MAX + " characters");
        }
        if (body.startsAt() == null) {
            throw DentalErrors.invalidForm("startsAt is required");
        }
        if (!Boolean.TRUE.equals(body.consent())) {
            throw DentalErrors.invalidForm("consent is required");
        }
        return new Valid(name, phone, note, body.startsAt().toInstant());
    }

    private Duration slot() {
        return Duration.ofMinutes(settings.slotMinutes());
    }

    private static OffsetDateTime clinicTime(Instant instant) {
        return instant.atZone(DentalConfig.CLINIC_ZONE).toOffsetDateTime();
    }
}
