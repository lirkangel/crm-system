package com.crm.dental.booking;

import com.crm.dental.DentalErrors;
import com.crm.dental.DentalPermissions;
import com.crm.dental.appointment.AppointmentView;
import com.crm.foundation.DTO.CommonResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.UUID;

/**
 * Staff side of online booking, served under {@code /api/v1/plugins/dental}. Personal data: all {@code no-store}.
 * The {@code If-Match} header is optional here so a missing one is the clinic's 428, not a generic 400.
 */
@RestController
@RequiredArgsConstructor
public class BookingRequestController {

    private final BookingStaffService bookings;

    /** {@code status} defaults to {@code PENDING}; {@code from} and {@code to} are clinic dates, inclusive. */
    @GetMapping("/booking-requests")
    @PreAuthorize("hasAuthority('" + DentalPermissions.BOOKINGS_READ + "')")
    public ResponseEntity<CommonResponse<List<BookingRequestView>>> list(
            @RequestParam(value = "status", required = false) String status,
            @RequestParam(value = "from", required = false) String from,
            @RequestParam(value = "to", required = false) String to) {
        return noStore(CommonResponse.success(bookings.list(status(status), date(from, "from"), date(to, "to"))));
    }

    /** The note needs {@code dental.previsit.read} too; the same-phone {@code matches} need {@code dental.patients.read}. */
    @GetMapping("/booking-requests/{id}")
    @PreAuthorize("hasAuthority('" + DentalPermissions.BOOKINGS_READ + "')")
    public ResponseEntity<CommonResponse<BookingRequestDetail>> get(
            @PathVariable("id") UUID id, Authentication authentication) {
        boolean mayReadNote = authentication.getAuthorities().stream()
            .anyMatch(a -> DentalPermissions.PREVISIT_READ.equals(a.getAuthority()));
        boolean mayReadPatients = authentication.getAuthorities().stream()
            .anyMatch(a -> DentalPermissions.PATIENTS_READ.equals(a.getAuthority()));
        return noStore(CommonResponse.success(bookings.detail(id, mayReadNote, mayReadPatients)));
    }

    /** Needs both permissions: it books an appointment. */
    @PostMapping("/booking-requests/{id}/confirm")
    @PreAuthorize("hasAuthority('" + DentalPermissions.BOOKINGS_WRITE + "') and hasAuthority('"
        + DentalPermissions.APPOINTMENTS_WRITE + "')")
    public ResponseEntity<CommonResponse<AppointmentView>> confirm(
            @PathVariable("id") UUID id,
            @Valid @RequestBody(required = false) ConfirmRequest request,
            @RequestHeader(value = "If-Match", required = false) String ifMatch) {
        return noStore(CommonResponse.success(bookings.confirm(id, request, ifMatch)));
    }

    @PostMapping("/booking-requests/{id}/decline")
    @PreAuthorize("hasAuthority('" + DentalPermissions.BOOKINGS_WRITE + "')")
    public ResponseEntity<CommonResponse<BookingRequestView>> decline(
            @PathVariable("id") UUID id,
            @Valid @RequestBody(required = false) DeclineRequest request,
            @RequestHeader(value = "If-Match", required = false) String ifMatch) {
        return noStore(CommonResponse.success(bookings.decline(id, request, ifMatch)));
    }

    private static <T> ResponseEntity<CommonResponse<T>> noStore(CommonResponse<T> body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }

    private static BookingStatus status(String value) {
        if (value == null || value.isBlank()) {
            return BookingStatus.PENDING;
        }
        try {
            return BookingStatus.valueOf(value.trim().toUpperCase(java.util.Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw DentalErrors.invalidQuery("status must be PENDING, CONFIRMED, DECLINED or EXPIRED");
        }
    }

    private static LocalDate date(String value, String name) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return LocalDate.parse(value.trim());
        } catch (DateTimeParseException e) {
            throw DentalErrors.invalidQuery(name + " must be YYYY-MM-DD");
        }
    }
}
