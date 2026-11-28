package com.crm.foundation.dental;

import com.crm.foundation.Config.PublicRateLimitFilter;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The public online booking API: free slots, requests that hold a slot, and the caps. The slot rules are global
 * (one chair), so each test uses its own clinic day (today + 2 .. today + 13) and times other than 10:00 and
 * 10:30 (where the pre-visit ITs of this context book and reschedule to). Every test shares one client key
 * (the loopback address), so booking requests are deleted before and after each test.
 */
class PublicBookingIT extends BookingITSupport {

    private static final String SLOTS = DENTAL_API + "/public/booking/slots";
    private static final String REQUESTS = DENTAL_API + "/public/booking/requests";
    private static final String NOTICE = "booking-2026-11";
    private static final String NOTE = "Sensitive tooth SECRETNOTE";
    private static final AtomicInteger PHONE = new AtomicInteger(1000);

    private final List<UUID> appointments = new ArrayList<>();

    @BeforeEach
    @AfterEach
    void clearRequestsAndBookings() {
        jdbc.update("DELETE FROM dental.booking_request");
        for (UUID id : appointments) {
            UUID patient = jdbc.queryForObject("SELECT patient_id FROM dental.appointment WHERE id = ?", UUID.class, id);
            jdbc.update("DELETE FROM dental.appointment WHERE id = ?", id);
            jdbc.update("DELETE FROM dental.patient WHERE id = ?", patient);
        }
        appointments.clear();
    }

    private static LocalDate clinicDay(int plusDays) {
        return LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).plusDays(plusDays);
    }

    /** A fresh, valid mobile number per call. */
    private static String phone() {
        return "0912" + String.format("%06d", PHONE.getAndIncrement());
    }

    private static Map<String, Object> request(String phone, OffsetDateTime startsAt) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("fullName", "Nguyen Van Dat");
        body.put("phone", phone);
        body.put("dateOfBirth", "1990-05-17");
        body.put("reasonCode", "PAIN");
        body.put("note", NOTE);
        body.put("startsAt", startsAt);
        body.put("consent", true);
        body.put("noticeVersion", NOTICE);
        body.put("website", "");
        return body;
    }

    private static Map<String, Object> with(Map<String, Object> body, String key, Object value) {
        Map<String, Object> copy = new LinkedHashMap<>(body);
        copy.put(key, value);
        return copy;
    }

    private ResponseEntity<String> create(Map<String, Object> body, String... headers) {
        return exchange(HttpMethod.POST, REQUESTS, null, body, headers);
    }

    private List<String> slotsOn(LocalDate day) {
        ResponseEntity<String> response = exchange(HttpMethod.GET, SLOTS, null, null);
        assertThat(response.getStatusCode().value()).as(response.getBody()).isEqualTo(200);
        List<String> slots = new ArrayList<>();
        for (JsonNode d : data(response).path("days")) {
            if (d.path("date").asText().equals(day.toString())) {
                d.path("slots").forEach(s -> slots.add(s.asText()));
            }
        }
        return slots;
    }

    private String code(ResponseEntity<String> response) {
        return json(response).path("code").asText();
    }

    private void assertProblem(ResponseEntity<String> response, int status, String code) {
        assertThat(response.getStatusCode().value()).as(response.getBody()).isEqualTo(status);
        assertThat(code(response)).isEqualTo(code);
    }

    private int requestRows() {
        return jdbc.queryForObject("SELECT count(*) FROM dental.booking_request", Integer.class);
    }

    @Test
    void slots_list_only_free_times() {
        // 16:00 is a time no other IT of this context books, so the slot is known free before the staff booking
        LocalDate day = clinicDay(3);
        assertThat(slotsOn(day)).contains("16:00");
        Map<String, Object> patient = new LinkedHashMap<>();
        patient.put("fullName", "Staff Booked " + tag());
        patient.put("phone", phone());
        patient.put("dateOfBirth", "1985-01-02");
        Map<String, Object> booking = new LinkedHashMap<>();
        booking.put("newPatient", patient);
        booking.put("startsAt", at(day, 16, 0));
        ResponseEntity<String> booked = post(APPOINTMENTS, adminToken(), booking);
        assertThat(booked.getStatusCode().value()).as(booked.getBody()).isEqualTo(201);
        appointments.add(idOf(data(booked)));

        ResponseEntity<String> response = exchange(HttpMethod.GET, SLOTS, null, null);

        assertThat(response.getStatusCode().value()).as(response.getBody()).isEqualTo(200);
        JsonNode view = data(response);
        assertThat(view.path("slotMinutes").asInt()).isEqualTo(30);
        assertThat(view.path("noticeVersion").asText()).isEqualTo(NOTICE);
        assertThat(view.path("clinicName").asText()).isNotBlank();
        assertThat(view.path("clinicPhone").isNull()).as("no DENTAL_DISPLAY_PHONE configured").isTrue();
        assertThat(view.path("days").size()).isGreaterThan(0);
        for (JsonNode d : view.path("days")) {
            assertThat(d.path("slots").size()).as("only days with a free slot").isGreaterThan(0);
        }
        List<String> slots = slotsOn(day);
        assertThat(slots).doesNotContain("16:00").contains("15:30", "16:30");
        assertThat(response.getBody()).as("times only, never counts or names").doesNotContain("Staff Booked");
    }

    @Test
    void create_returns_reference_and_holds_slot() {
        LocalDate day = clinicDay(4);
        assertThat(slotsOn(day)).contains("15:00");

        ResponseEntity<String> created = create(request(phone(), at(day, 15, 0)));

        assertThat(created.getStatusCode().value()).as(created.getBody()).isEqualTo(201);
        JsonNode data = data(created);
        String reference = data.path("reference").asText();
        assertThat(reference).matches("^[2-9A-HJKMNP-Z]{6}$");
        assertThat(OffsetDateTime.parse(data.path("startsAt").asText())).isEqualTo(at(day, 15, 0));
        assertThat(data.path("startsAt").asText()).endsWith("+07:00");
        assertThat(slotsOn(day)).doesNotContain("15:00").contains("14:30", "15:30");

        byte[] noteEnc = jdbc.queryForObject("SELECT note_enc FROM dental.booking_request WHERE reference = ?",
            byte[].class, reference);
        assertThat(noteEnc).isNotNull();
        assertThat(new String(noteEnc, StandardCharsets.ISO_8859_1)).doesNotContain("SECRETNOTE");
        assertThat(jdbc.queryForObject("SELECT status FROM dental.booking_request WHERE reference = ?",
            String.class, reference)).isEqualTo("PENDING");
        assertThat(jdbc.queryForObject("SELECT phone FROM dental.booking_request WHERE reference = ?",
            String.class, reference)).startsWith("+84");
        assertThat(jdbc.queryForObject("SELECT octet_length(client_key_hash) FROM dental.booking_request WHERE reference = ?",
            Integer.class, reference)).isEqualTo(32);
    }

    @Test
    void same_slot_second_request_gets_slot_taken() {
        LocalDate day = clinicDay(5);
        assertThat(create(request(phone(), at(day, 15, 0))).getStatusCode().value()).isEqualTo(201);

        ResponseEntity<String> second = create(request(phone(), at(day, 15, 0)));

        assertProblem(second, 409, "DENTAL_SLOT_TAKEN");
        assertThat(requestRows()).isEqualTo(1);
    }

    @Test
    void concurrent_creates_for_last_chair_one_wins() throws Exception {
        LocalDate day = clinicDay(6);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            List<Future<ResponseEntity<String>>> results = new ArrayList<>();
            for (int i = 0; i < 2; i++) {
                Map<String, Object> body = request(phone(), at(day, 15, 0));
                results.add(pool.submit(() -> {
                    start.await();
                    return create(body);
                }));
            }
            start.countDown();
            List<Integer> statuses = new ArrayList<>();
            List<String> codes = new ArrayList<>();
            for (Future<ResponseEntity<String>> result : results) {
                ResponseEntity<String> response = result.get(30, TimeUnit.SECONDS);
                statuses.add(response.getStatusCode().value());
                if (response.getStatusCode().value() != 201) {
                    codes.add(code(response));
                }
            }
            assertThat(statuses).containsExactlyInAnyOrder(201, 409);
            assertThat(codes).containsExactly("DENTAL_SLOT_TAKEN");
            assertThat(requestRows()).isEqualTo(1);
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void off_grid_time_is_slot_taken() {
        LocalDate day = clinicDay(7);

        assertProblem(create(request(phone(), at(day, 10, 15))), 409, "DENTAL_SLOT_TAKEN");
        assertProblem(create(request(phone(), at(day, 23, 30))), 409, "DENTAL_SLOT_TAKEN");
        assertThat(requestRows()).isZero();
    }

    @Test
    void same_phone_may_hold_several_requests() {
        // No per-phone cap: any answer it gave would tell a stranger whether that phone has bookings
        LocalDate day = clinicDay(8);
        String phone = phone();
        String spaced = "+84 " + phone.substring(1, 4) + " " + phone.substring(4);
        List<String> references = new ArrayList<>();
        for (Map<String, Object> body : List.of(request(phone, at(day, 14, 0)), request(spaced, at(day, 14, 30)),
                request(phone, at(day, 15, 0)))) {
            ResponseEntity<String> created = create(body);
            assertThat(created.getStatusCode().value()).as(created.getBody()).isEqualTo(201);
            references.add(data(created).path("reference").asText());
        }

        assertThat(requestRows()).isEqualTo(3);
        assertThat(jdbc.queryForObject("SELECT count(DISTINCT phone) FROM dental.booking_request WHERE reference IN (?, ?, ?)",
            Integer.class, references.toArray())).as("one normalised phone").isEqualTo(1);
        assertThat(slotsOn(day)).doesNotContain("14:00", "14:30", "15:00").contains("15:30");
    }

    @Test
    void client_key_is_stored_as_keyed_digest() throws Exception {
        LocalDate day = clinicDay(2);
        ResponseEntity<String> created = create(request(phone(), at(day, 14, 0)));
        assertThat(created.getStatusCode().value()).as(created.getBody()).isEqualTo(201);
        byte[] stored = jdbc.queryForObject("SELECT client_key_hash FROM dental.booking_request WHERE reference = ?",
            byte[].class, data(created).path("reference").asText());

        // The test client is the loopback address, as IPv4 or as the /64 key of IPv6 ::1
        List<String> loopback = List.of(PublicRateLimitFilter.normalize("127.0.0.1"),
            PublicRateLimitFilter.normalize("0:0:0:0:0:0:0:1"));
        List<byte[]> keyed = new ArrayList<>();
        for (String key : loopback) {
            assertThat(stored).as("never a plain SHA-256 of the client key")
                .isNotEqualTo(MessageDigest.getInstance("SHA-256").digest(key.getBytes(StandardCharsets.UTF_8)));
            keyed.add(keyedDigest(key));
        }
        assertThat(keyed).anySatisfy(expected -> assertThat(stored).isEqualTo(expected));
    }

    /** HMAC-SHA256 over the client key, keyed by HMAC-SHA256(field key, "dental-client-key"). */
    private static byte[] keyedDigest(String clientKey) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(Base64.getDecoder().decode(TEST_KEY), "HmacSHA256"));
        byte[] derived = mac.doFinal("dental-client-key".getBytes(StandardCharsets.UTF_8));
        mac.init(new SecretKeySpec(derived, "HmacSHA256"));
        return mac.doFinal(clientKey.getBytes(StandardCharsets.UTF_8));
    }

    @Test
    void per_client_cap_gives_booking_limit() {
        LocalDate day = clinicDay(9);
        for (int i = 0; i < 5; i++) {
            // Without the proxy secret X-Client-IP is ignored: every request is the same (remote address) client
            ResponseEntity<String> ok = create(request(phone(), at(day, 14 + i, 0)), "X-Client-IP", "198.51.100." + i);
            assertThat(ok.getStatusCode().value()).as(ok.getBody()).isEqualTo(201);
        }

        ResponseEntity<String> sixth = create(request(phone(), at(day, 20, 0)), "X-Client-IP", "198.51.100.99");

        assertProblem(sixth, 429, "DENTAL_BOOKING_LIMIT");
        assertThat(requestRows()).isEqualTo(5);
    }

    @Test
    void honeypot_pretends_success_and_stores_nothing() {
        LocalDate day = clinicDay(10);
        String phone = phone();
        int before = requestRows();

        ResponseEntity<String> trapped = create(with(request(phone, at(day, 14, 0)), "website", "http://spam.example"));

        assertThat(trapped.getStatusCode().value()).as(trapped.getBody()).isEqualTo(201);
        assertThat(data(trapped).path("reference").asText()).matches("^[2-9A-HJKMNP-Z]{6}$");
        assertThat(requestRows()).isEqualTo(before);
        assertThat(data(trapped).path("startsAt").asText()).endsWith("+07:00");
        assertThat(slotsOn(day)).contains("14:00");
        // Not stored, so the slot is still free for a real request
        assertThat(create(request(phone, at(day, 14, 0))).getStatusCode().value()).isEqualTo(201);
    }

    @Test
    void stale_notice_version_gets_notice_changed() {
        LocalDate day = clinicDay(11);

        ResponseEntity<String> response = create(with(request(phone(), at(day, 14, 0)), "noticeVersion", "booking-2026-01"));

        assertProblem(response, 409, "DENTAL_NOTICE_CHANGED");
        assertThat(requestRows()).isZero();
    }

    @Test
    void invalid_phone_and_future_dob_get_invalid_form() {
        LocalDate day = clinicDay(12);
        Map<String, Object> valid = request(phone(), at(day, 14, 0));

        ResponseEntity<String> badPhone = create(with(valid, "phone", "12345678"));
        ResponseEntity<String> futureDob = create(with(valid, "dateOfBirth", clinicDay(1).toString()));
        ResponseEntity<String> ancientDob = create(with(valid, "dateOfBirth", "1890-01-01"));
        ResponseEntity<String> noConsent = create(with(valid, "consent", false));
        ResponseEntity<String> shortName = create(with(valid, "fullName", " A "));
        ResponseEntity<String> longNote = create(with(valid, "note", "x".repeat(501)));
        ResponseEntity<String> newlineName = create(with(valid, "fullName", "Nguyen\nVan Dat"));
        ResponseEntity<String> tabName = create(with(valid, "fullName", "Nguyen\tVan Dat"));

        assertProblem(badPhone, 400, "DENTAL_INVALID_FORM");
        assertThat(json(badPhone).path("detail").asText()).contains("phone");
        assertThat(badPhone.getBody()).doesNotContain("12345678");
        assertProblem(futureDob, 400, "DENTAL_INVALID_FORM");
        assertThat(json(futureDob).path("detail").asText()).contains("dateOfBirth");
        assertProblem(ancientDob, 400, "DENTAL_INVALID_FORM");
        assertProblem(noConsent, 400, "DENTAL_INVALID_FORM");
        assertThat(json(noConsent).path("detail").asText()).contains("consent");
        assertProblem(shortName, 400, "DENTAL_INVALID_FORM");
        assertThat(json(shortName).path("detail").asText()).contains("fullName");
        assertProblem(newlineName, 400, "DENTAL_INVALID_FORM");
        assertThat(json(newlineName).path("detail").asText()).contains("fullName").doesNotContain("Nguyen");
        assertProblem(tabName, 400, "DENTAL_INVALID_FORM");
        assertProblem(longNote, 400, "DENTAL_INVALID_FORM");
        assertThat(longNote.getBody()).doesNotContain("xxxx");
        assertThat(requestRows()).isZero();
    }
}
