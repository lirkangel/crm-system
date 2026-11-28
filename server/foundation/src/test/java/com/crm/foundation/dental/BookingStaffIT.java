package com.crm.foundation.dental;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The staff side of online booking: list, detail, confirm and decline. Shares the booking context of
 * {@link BookingITSupport}. Requests are made through the public endpoint on their own clinic day (today + 2 ..
 * today + 13); every request shares the loopback client key, so booking rows (and what confirming created) are
 * deleted before and after each test.
 */
class BookingStaffIT extends BookingITSupport {

    private static final String SLOTS = DENTAL_API + "/public/booking/slots";
    private static final String PUBLIC_REQUESTS = DENTAL_API + "/public/booking/requests";
    private static final String STAFF = DENTAL_API + "/booking-requests";
    private static final String NOTICE = "booking-2026-11";
    private static final String NOTE = "Sensitive tooth SECRETNOTE";
    private static final String ENTITY = "dental.booking_request";
    private static final AtomicInteger PHONE = new AtomicInteger(1000);

    @BeforeEach
    @AfterEach
    void clean() {
        jdbc.update("DELETE FROM dental.booking_request");
        jdbc.update("DELETE FROM dental.appointment WHERE patient_id IN (SELECT id FROM dental.patient WHERE phone LIKE '+84913%')");
        jdbc.update("DELETE FROM dental.patient WHERE phone LIKE '+84913%'");
    }

    private static LocalDate clinicDay(int plusDays) {
        return LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).plusDays(plusDays);
    }

    private static String phone() {
        return "0913" + String.format("%06d", PHONE.getAndIncrement());
    }

    /** Creates a request through the public endpoint; returns its id. */
    private UUID request(String phone, LocalDate day, int hour, int minute) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("fullName", "Nguyen Van Dat");
        body.put("phone", phone);
        body.put("dateOfBirth", "1990-05-17");
        body.put("reasonCode", "PAIN");
        body.put("note", NOTE);
        body.put("startsAt", at(day, hour, minute));
        body.put("consent", true);
        body.put("noticeVersion", NOTICE);
        body.put("website", "");
        ResponseEntity<String> created = post(PUBLIC_REQUESTS, null, body);
        assertThat(created.getStatusCode().value()).as(created.getBody()).isEqualTo(201);
        return jdbc.queryForObject("SELECT id FROM dental.booking_request WHERE reference = ?", UUID.class,
            data(created).path("reference").asText());
    }

    private UUID request(LocalDate day, int hour, int minute) {
        return request(phone(), day, hour, minute);
    }

    private long version(UUID id) {
        return jdbc.queryForObject("SELECT version FROM dental.booking_request WHERE id = ?", Long.class, id);
    }

    private String status(UUID id) {
        return jdbc.queryForObject("SELECT status FROM dental.booking_request WHERE id = ?", String.class, id);
    }

    private ResponseEntity<String> confirm(UUID id, String token, Object body, String ifMatch) {
        return exchange(HttpMethod.POST, STAFF + "/" + id + "/confirm", token, body == null ? Map.of() : body,
            "If-Match", ifMatch);
    }

    private ResponseEntity<String> decline(UUID id, String token, Object body, String ifMatch) {
        return exchange(HttpMethod.POST, STAFF + "/" + id + "/decline", token, body == null ? Map.of() : body,
            "If-Match", ifMatch);
    }

    private List<String> slotsOn(LocalDate day) {
        ResponseEntity<String> response = get(SLOTS, null);
        assertThat(response.getStatusCode().value()).as(response.getBody()).isEqualTo(200);
        List<String> slots = new ArrayList<>();
        for (JsonNode d : data(response).path("days")) {
            if (d.path("date").asText().equals(day.toString())) {
                d.path("slots").forEach(s -> slots.add(s.asText()));
            }
        }
        return slots;
    }

    private void assertProblem(ResponseEntity<String> response, int status, String code) {
        assertThat(response.getStatusCode().value()).as(response.getBody()).isEqualTo(status);
        assertThat(json(response).path("code").asText()).isEqualTo(code);
    }

    private int audits(UUID id, String op) {
        return jdbc.queryForObject(
            "SELECT count(*) FROM audit_event WHERE plugin_id = 'com.crm.dental' AND entity_type = ? AND entity_id = ? AND op = ?",
            Integer.class, ENTITY, id, op);
    }

    private UUID createPatient(String phone) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("fullName", "Existing Patient " + tag());
        body.put("phone", phone);
        body.put("dateOfBirth", "1980-03-04");
        ResponseEntity<String> created = post(DENTAL_API + "/patients", adminToken(), body);
        assertThat(created.getStatusCode().value()).as(created.getBody()).isEqualTo(201);
        return idOf(data(created));
    }

    @Test
    void pending_list_has_no_note_and_sorted() {
        LocalDate day = clinicDay(2);
        UUID late = request(day, 16, 0);
        UUID early = request(day, 14, 0);
        UUID middle = request(day, 15, 0);

        ResponseEntity<String> response = get(STAFF, adminToken());

        assertThat(response.getStatusCode().value()).as(response.getBody()).isEqualTo(200);
        JsonNode list = data(response);
        assertThat(list).hasSize(3);
        assertThat(list.get(0).path("id").asText()).isEqualTo(early.toString());
        assertThat(list.get(1).path("id").asText()).isEqualTo(middle.toString());
        assertThat(list.get(2).path("id").asText()).isEqualTo(late.toString());
        JsonNode first = list.get(0);
        assertThat(first.path("reference").asText()).matches("^[2-9A-HJKMNP-Z]{6}$");
        assertThat(first.path("fullName").asText()).isEqualTo("Nguyen Van Dat");
        assertThat(first.path("phone").asText()).startsWith("+84913");
        assertThat(first.path("dateOfBirth").asText()).isEqualTo("1990-05-17");
        assertThat(first.path("reasonCode").asText()).isEqualTo("PAIN");
        assertThat(OffsetDateTime.parse(first.path("startsAt").asText())).isEqualTo(at(day, 14, 0));
        assertThat(first.path("durationMinutes").asInt()).isEqualTo(30);
        assertThat(first.path("status").asText()).isEqualTo("PENDING");
        assertThat(first.path("createdAt").asText()).isNotBlank();
        assertThat(first.path("version").asLong()).isEqualTo(0);
        assertThat(response.getBody()).doesNotContain("SECRETNOTE").doesNotContain("note");

        ResponseEntity<String> otherDay = get(STAFF + "?from=" + day.plusDays(1) + "&to=" + day.plusDays(2), adminToken());
        assertThat(data(otherDay)).isEmpty();
        ResponseEntity<String> thatDay = get(STAFF + "?from=" + day + "&to=" + day, adminToken());
        assertThat(data(thatDay)).hasSize(3);
        assertThat(data(get(STAFF + "?status=DECLINED", adminToken()))).isEmpty();
        assertThat(get(STAFF, null).getStatusCode().value()).isEqualTo(401);
        assertThat(get(STAFF, tokenWith("booking_nobody", "dental.patients.read")).getStatusCode().value()).isEqualTo(403);
    }

    @Test
    void detail_shows_note_only_with_previsit_read_and_audits() {
        UUID id = request(clinicDay(3), 15, 0);
        String reader = tokenWith("booking_reader_only", "dental.bookings.read");

        ResponseEntity<String> plain = get(STAFF + "/" + id, reader);

        assertThat(plain.getStatusCode().value()).as(plain.getBody()).isEqualTo(200);
        assertThat(data(plain).path("note").isNull()).isTrue();
        assertThat(plain.getBody()).doesNotContain("SECRETNOTE");
        assertThat(data(plain).path("request").path("id").asText()).isEqualTo(id.toString());
        assertThat(audits(id, "BOOKING_NOTE_VIEW")).isZero();

        ResponseEntity<String> full = get(STAFF + "/" + id, adminToken());

        assertThat(full.getStatusCode().value()).as(full.getBody()).isEqualTo(200);
        assertThat(data(full).path("note").asText()).isEqualTo(NOTE);
        assertThat(audits(id, "BOOKING_NOTE_VIEW")).isEqualTo(1);
        Map<String, Object> event = jdbc.queryForMap("""
            SELECT user_id, coalesce(before_json::text, '') AS before, coalesce(after_json::text, '') AS after
            FROM audit_event WHERE plugin_id = 'com.crm.dental' AND entity_id = ? AND op = 'BOOKING_NOTE_VIEW'
            """, id);
        assertThat(event.get("user_id")).isNotNull();
        assertThat(event.get("before").toString() + event.get("after")).isEmpty();
        assertThat(get(STAFF + "/" + UUID.randomUUID(), adminToken()).getStatusCode().value()).isEqualTo(404);
    }

    @Test
    void detail_without_a_note_is_not_audited() {
        UUID id = request(clinicDay(3), 16, 0);
        jdbc.update("UPDATE dental.booking_request SET note_enc = NULL WHERE id = ?", id);

        ResponseEntity<String> response = get(STAFF + "/" + id, adminToken());

        assertThat(response.getStatusCode().value()).as(response.getBody()).isEqualTo(200);
        assertThat(data(response).path("note").isNull()).isTrue();
        assertThat(audits(id, "BOOKING_NOTE_VIEW")).isZero();
    }

    @Test
    void detail_lists_same_phone_matches() {
        String phone = phone();
        UUID patient = createPatient(phone);
        createPatient(phone());
        UUID id = request(phone, clinicDay(4), 15, 0);

        ResponseEntity<String> bookingsOnly = get(STAFF + "/" + id, tokenWith("booking_reader_only", "dental.bookings.read"));
        assertThat(bookingsOnly.getStatusCode().value()).as(bookingsOnly.getBody()).isEqualTo(200);
        assertThat(data(bookingsOnly).path("matches")).isEmpty();
        assertThat(bookingsOnly.getBody()).doesNotContain("Existing Patient");
        ResponseEntity<String> withPatients = get(STAFF + "/" + id,
            tokenWith("booking_reader_patients", "dental.bookings.read", "dental.patients.read"));
        assertThat(data(withPatients).path("matches")).hasSize(1);

        ResponseEntity<String> response = get(STAFF + "/" + id, adminToken());

        assertThat(response.getStatusCode().value()).as(response.getBody()).isEqualTo(200);
        JsonNode matches = data(response).path("matches");
        assertThat(matches).hasSize(1);
        assertThat(matches.get(0).path("patientId").asText()).isEqualTo(patient.toString());
        assertThat(matches.get(0).path("fullName").asText()).startsWith("Existing Patient");
        assertThat(matches.get(0).path("dateOfBirth").asText()).isEqualTo("1980-03-04");
    }

    @Test
    void confirm_creates_patient_and_booked_appointment() {
        LocalDate day = clinicDay(5);
        UUID id = request(day, 15, 0);
        assertThat(slotsOn(day)).doesNotContain("15:00");

        ResponseEntity<String> response = confirm(id, adminToken(), Map.of(), "0");

        assertThat(response.getStatusCode().value()).as(response.getBody()).isEqualTo(200);
        JsonNode appointment = data(response);
        assertThat(appointment.path("status").asText()).isEqualTo("BOOKED");
        assertThat(appointment.path("reason").asText()).isEqualTo("Đau răng");
        assertThat(appointment.path("patientName").asText()).isEqualTo("Nguyen Van Dat");
        assertThat(OffsetDateTime.parse(appointment.path("startsAt").asText())).isEqualTo(at(day, 15, 0));
        assertThat(appointment.path("durationMinutes").asInt()).isEqualTo(30);
        assertThat(response.getBody()).doesNotContain("SECRETNOTE");

        Map<String, Object> row = jdbc.queryForMap(
            "SELECT status, appointment_id, decided_by, decided_at FROM dental.booking_request WHERE id = ?", id);
        assertThat(row.get("status")).isEqualTo("CONFIRMED");
        assertThat(row.get("appointment_id").toString()).isEqualTo(appointment.path("id").asText());
        assertThat(row.get("decided_by")).isNotNull();
        assertThat(row.get("decided_at")).isNotNull();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM dental.patient WHERE id = ?::uuid AND date_of_birth = '1990-05-17'",
            Integer.class, appointment.path("patientId").asText())).isEqualTo(1);
        // The appointment holds the slot now
        assertThat(slotsOn(day)).doesNotContain("15:00").contains("14:30", "15:30");
        assertThat(audits(id, "BOOKING_REQUEST_CONFIRM")).isEqualTo(1);
        String after = jdbc.queryForObject(
            "SELECT after_json::text FROM audit_event WHERE entity_id = ? AND op = 'BOOKING_REQUEST_CONFIRM'", String.class, id);
        assertThat(after).contains(appointment.path("id").asText()).doesNotContain("Nguyen").doesNotContain("SECRETNOTE");

        // The decided request shows in the confirmed list with the appointment, and its detail says so
        JsonNode detail = data(get(STAFF + "/" + id, adminToken()));
        assertThat(detail.path("appointmentId").asText()).isEqualTo(appointment.path("id").asText());
        assertThat(detail.path("request").path("status").asText()).isEqualTo("CONFIRMED");
        assertThat(data(get(STAFF, adminToken()))).isEmpty();
        assertThat(data(get(STAFF + "?status=CONFIRMED", adminToken()))).hasSize(1);
    }

    @Test
    void confirm_with_existing_patient_uses_it() {
        LocalDate day = clinicDay(6);
        String phone = phone();
        UUID patient = createPatient(phone);
        UUID id = request(phone, day, 15, 0);

        assertThat(confirm(id, adminToken(), Map.of("patientId", UUID.randomUUID()), "0").getStatusCode().value())
            .isEqualTo(404);
        assertThat(status(id)).isEqualTo("PENDING");

        ResponseEntity<String> response = confirm(id, adminToken(), Map.of("patientId", patient), "0");

        assertThat(response.getStatusCode().value()).as(response.getBody()).isEqualTo(200);
        assertThat(data(response).path("patientId").asText()).isEqualTo(patient.toString());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM dental.patient WHERE phone = ?", Integer.class,
            jdbc.queryForObject("SELECT phone FROM dental.patient WHERE id = ?", String.class, patient))).isEqualTo(1);
    }

    @Test
    void confirm_can_move_time_duration_and_dentist() {
        LocalDate day = clinicDay(7);
        UUID id = request(day, 15, 0);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("startsAt", at(day, 17, 0));
        body.put("durationMinutes", 60);
        body.put("dentist", "Dr Linh");

        ResponseEntity<String> response = confirm(id, adminToken(), body, "0");

        assertThat(response.getStatusCode().value()).as(response.getBody()).isEqualTo(200);
        assertThat(OffsetDateTime.parse(data(response).path("startsAt").asText())).isEqualTo(at(day, 17, 0));
        assertThat(data(response).path("durationMinutes").asInt()).isEqualTo(60);
        assertThat(data(response).path("dentist").asText()).isEqualTo("Dr Linh");
        // The request's own slot is free again
        assertThat(slotsOn(day)).contains("15:00").doesNotContain("17:00", "17:30");
    }

    @Test
    void confirm_to_full_time_needs_override() {
        LocalDate day = clinicDay(8);
        request(day, 15, 0);
        UUID id = request(day, 16, 0);
        Map<String, Object> toFull = new LinkedHashMap<>();
        toFull.put("startsAt", at(day, 15, 0));

        ResponseEntity<String> refused = confirm(id, adminToken(), toFull, "0");

        assertProblem(refused, 409, "DENTAL_SLOT_FULL");
        assertThat(status(id)).isEqualTo("PENDING");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM dental.appointment WHERE starts_at = ?", Integer.class,
            Timestamp.from(at(day, 15, 0).toInstant()))).isZero();

        toFull.put("override", true);
        ResponseEntity<String> forced = confirm(id, adminToken(), toFull, "0");

        assertThat(forced.getStatusCode().value()).as(forced.getBody()).isEqualTo(200);
        assertThat(status(id)).isEqualTo("CONFIRMED");
    }

    @Test
    void confirm_to_a_past_time_is_rejected() {
        LocalDate day = clinicDay(9);
        UUID id = request(day, 14, 0);

        ResponseEntity<String> response = confirm(id, adminToken(),
            Map.of("startsAt", OffsetDateTime.now().minusHours(2)), "0");

        assertProblem(response, 400, "DENTAL_INVALID_APPOINTMENT");
        assertThat(status(id)).isEqualTo("PENDING");
    }

    @Test
    void confirm_requires_appointments_write() {
        UUID id = request(clinicDay(9), 15, 0);

        ResponseEntity<String> response = confirm(id, tokenWith("booking_writer_only", "dental.bookings.write"), Map.of(), "0");

        assertThat(response.getStatusCode().value()).isEqualTo(403);
        assertThat(status(id)).isEqualTo("PENDING");
        assertThat(decline(id, tokenWith("booking_reader_only", "dental.bookings.read"), Map.of(), "0")
            .getStatusCode().value()).isEqualTo(403);
    }

    @Test
    void confirm_without_if_match_rejected() {
        UUID id = request(clinicDay(10), 15, 0);

        assertProblem(confirm(id, adminToken(), Map.of(), null), 428, "DENTAL_VERSION_REQUIRED");
        assertThat(confirm(id, adminToken(), Map.of(), "7").getStatusCode().value()).isEqualTo(409);
        assertProblem(decline(id, adminToken(), Map.of(), null), 428, "DENTAL_VERSION_REQUIRED");
        assertThat(decline(id, adminToken(), Map.of(), "7").getStatusCode().value()).isEqualTo(409);
        assertThat(status(id)).isEqualTo("PENDING");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM dental.appointment WHERE patient_id IN "
            + "(SELECT id FROM dental.patient WHERE phone LIKE '+84913%')", Integer.class)).isZero();
    }

    @Test
    void decline_closes_and_frees_slot() {
        LocalDate day = clinicDay(11);
        UUID id = request(day, 15, 0);
        assertThat(slotsOn(day)).doesNotContain("15:00");

        ResponseEntity<String> response = decline(id, adminToken(), Map.of("reason", "Phòng khám nghỉ ngày này"), "0");

        assertThat(response.getStatusCode().value()).as(response.getBody()).isEqualTo(200);
        assertThat(data(response).path("status").asText()).isEqualTo("DECLINED");
        assertThat(data(response).path("version").asLong()).isGreaterThan(0);
        assertThat(slotsOn(day)).contains("15:00");
        Map<String, Object> row = jdbc.queryForMap(
            "SELECT decided_by, decided_at, decline_reason FROM dental.booking_request WHERE id = ?", id);
        assertThat(row.get("decided_by")).isNotNull();
        assertThat(row.get("decided_at")).isNotNull();
        assertThat(row.get("decline_reason")).isEqualTo("Phòng khám nghỉ ngày này");
        assertThat(audits(id, "BOOKING_REQUEST_DECLINE")).isEqualTo(1);
        Map<String, Object> event = jdbc.queryForMap("""
            SELECT coalesce(before_json::text, '') AS before, coalesce(after_json::text, '') AS after
            FROM audit_event WHERE entity_id = ? AND op = 'BOOKING_REQUEST_DECLINE'
            """, id);
        assertThat(event.get("before").toString() + event.get("after")).doesNotContain("Phòng").doesNotContain("Nguyen");
        assertThat(data(get(STAFF + "/" + id, adminToken())).path("declineReason").asText())
            .isEqualTo("Phòng khám nghỉ ngày này");
        assertThat(data(get(STAFF + "?status=DECLINED", adminToken()))).hasSize(1);

        UUID other = request(day, 16, 0);
        assertThat(decline(other, adminToken(), Map.of("reason", "x".repeat(201)), "0").getStatusCode().value())
            .isEqualTo(400);
        assertThat(decline(other, adminToken(), null, "0").getStatusCode().value()).isEqualTo(200);
    }

    @Test
    void past_pending_request_cannot_be_confirmed() {
        UUID id = UUID.randomUUID();
        Instant start = Instant.now().minusSeconds(3600);
        jdbc.update("""
            INSERT INTO dental.booking_request (id, reference, full_name, phone, date_of_birth, reason_code, starts_at,
                duration_minutes, status, client_key_hash, consent_at, notice_version, created_at, version)
            VALUES (?, 'ZZ2222', 'Past Person', '+84913999999', '1990-01-01', 'CHECKUP', ?, 30, 'PENDING',
                decode(repeat('ab', 32), 'hex'), now(), 'booking-2026-11', now(), 0)
            """, id, Timestamp.from(start));

        assertThat(data(get(STAFF, adminToken()))).isEmpty();
        JsonNode expired = data(get(STAFF + "?status=EXPIRED", adminToken()));
        assertThat(expired).hasSize(1);
        assertThat(expired.get(0).path("status").asText()).isEqualTo("EXPIRED");

        assertProblem(confirm(id, adminToken(), Map.of(), "0"), 409, "DENTAL_REQUEST_CLOSED");
        assertProblem(decline(id, adminToken(), Map.of(), "0"), 409, "DENTAL_REQUEST_CLOSED");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM dental.appointment WHERE patient_id IN "
            + "(SELECT id FROM dental.patient WHERE phone = '+84913999999')", Integer.class)).isZero();
    }

    @Test
    void second_decision_gets_request_closed() {
        UUID confirmed = request(clinicDay(12), 15, 0);
        assertThat(confirm(confirmed, adminToken(), Map.of(), "0").getStatusCode().value()).isEqualTo(200);
        long after = version(confirmed);

        assertProblem(confirm(confirmed, adminToken(), Map.of(), String.valueOf(after)), 409, "DENTAL_REQUEST_CLOSED");
        assertProblem(decline(confirmed, adminToken(), Map.of(), String.valueOf(after)), 409, "DENTAL_REQUEST_CLOSED");

        UUID declined = request(clinicDay(13), 15, 0);
        assertThat(decline(declined, adminToken(), Map.of(), "0").getStatusCode().value()).isEqualTo(200);
        assertProblem(confirm(declined, adminToken(), Map.of(), String.valueOf(version(declined))), 409,
            "DENTAL_REQUEST_CLOSED");
        assertProblem(decline(declined, adminToken(), Map.of(), String.valueOf(version(declined))), 409,
            "DENTAL_REQUEST_CLOSED");
        assertThat(status(declined)).isEqualTo("DECLINED");
    }
}
