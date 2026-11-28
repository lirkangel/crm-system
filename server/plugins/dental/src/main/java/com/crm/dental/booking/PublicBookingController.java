package com.crm.dental.booking;

import com.crm.dental.DentalErrors;
import com.crm.dental.DentalSite;
import com.crm.foundation.DTO.CommonResponse;
import com.crm.foundation.Plugin.PublicEndpoint;
import com.crm.foundation.Plugin.PublicRequests;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Online booking for patients, under {@code /api/v1/plugins/dental/public/booking}: no login. Both routes answer
 * 404 {@code DENTAL_NOT_FOUND} unless the public route and online booking are both switched on. Foundation adds
 * {@code Cache-Control: no-store} and {@code X-Robots-Tag: noindex} and applies the public rate limit.
 */
@RestController
@RequiredArgsConstructor
public class PublicBookingController {

    private final BookingService bookings;
    private final BookingSettings bookingSettings;
    private final DentalSite dentalSite;

    @GetMapping("/public/booking/slots")
    @PublicEndpoint
    public CommonResponse<SlotsView> slots() {
        requireOpen();
        return CommonResponse.success(bookings.slots());
    }

    /** 201 with the reference; the body is optional here so a switched-off route answers 404 to any POST. */
    @PostMapping("/public/booking/requests")
    @PublicEndpoint
    public ResponseEntity<CommonResponse<BookingCreated>> create(
            @RequestBody(required = false) BookingRequestBody body,
            @RequestAttribute(name = PublicRequests.CLIENT_KEY_ATTRIBUTE, required = false) String clientKey) {
        requireOpen();
        if (clientKey == null) {
            // Impossible behind Foundation's public filter, which always sets it
            throw DentalErrors.invalidForm("The request could not be attributed to a client");
        }
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore())
            .body(CommonResponse.success(bookings.create(body, clientKey)));
    }

    private void requireOpen() {
        if (!dentalSite.publicEnabled() || !bookingSettings.enabled()) {
            throw DentalErrors.notFound("Not found");
        }
    }
}
