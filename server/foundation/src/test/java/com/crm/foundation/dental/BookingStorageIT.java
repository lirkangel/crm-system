package com.crm.foundation.dental;

import com.crm.foundation.Plugin.PluginContexts;
import com.crm.foundation.Plugin.PluginHost;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.dao.DataIntegrityViolationException;

import java.lang.reflect.Method;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Booking request storage: the table's checks, the holds that block slots, and the hourly upkeep. */
class BookingStorageIT extends DentalDefaultITSupport {

    @Autowired
    private PluginHost host;

    private static final Instant NOW = Instant.now().truncatedTo(ChronoUnit.MICROS);

    /** Patients inserted with their appointments, removed after each test with the requests. */
    private final List<UUID> patients = new ArrayList<>();

    @AfterEach
    void deleteRows() {
        jdbc.update("DELETE FROM dental.booking_request");
        for (UUID patient : patients) {
            jdbc.update("DELETE FROM dental.appointment WHERE patient_id = ?", patient);
            jdbc.update("DELETE FROM dental.patient WHERE id = ?", patient);
        }
        patients.clear();
    }

    @Test
    void migration_creates_booking_request_with_checks() {
        assertThatThrownBy(() -> insertRequest("MAYBE", NOW.plus(1, ChronoUnit.DAYS), null))
            .isInstanceOf(DataIntegrityViolationException.class);
        insertRequest("PENDING", NOW.plus(1, ChronoUnit.DAYS), null);
    }

    @Test
    void holds_count_booked_and_future_pending_only() {
        Instant base = NOW.plus(4000, ChronoUnit.DAYS);
        Instant booked = base;
        Instant pending = base.plus(2, ChronoUnit.HOURS);
        insertAppointment("BOOKED", booked);
        insertAppointment("CANCELLED", base.plus(4, ChronoUnit.HOURS));
        insertRequest("PENDING", pending, null);
        insertRequest("DECLINED", base.plus(6, ChronoUnit.HOURS), NOW);
        insertRequest("PENDING", NOW.minus(1, ChronoUnit.DAYS), null); // past: never a hold

        List<Instant> taken = taken(base.minus(1, ChronoUnit.HOURS), base.plus(10, ChronoUnit.HOURS), null);

        assertThat(taken).containsExactlyInAnyOrder(booked, pending);
        // A window ending at the start of a hold does not overlap it ([from, to) is half open)
        assertThat(taken(base.minus(2, ChronoUnit.HOURS), base, null)).isEmpty();
    }

    @Test
    void holds_exclude_given_request() {
        Instant start = NOW.plus(4100, ChronoUnit.DAYS);
        UUID mine = insertRequest("PENDING", start, null);
        insertRequest("PENDING", start.plus(2, ChronoUnit.HOURS), null);

        List<Instant> taken = taken(start.minus(1, ChronoUnit.HOURS), start.plus(5, ChronoUnit.HOURS), mine);

        assertThat(taken).containsExactly(start.plus(2, ChronoUnit.HOURS));
    }

    @Test
    void upkeep_marks_past_pending_expired_and_deletes_old_decided() {
        UUID old = insertRequest("DECLINED", NOW.minus(50, ChronoUnit.DAYS), NOW.minus(40, ChronoUnit.DAYS));
        UUID recent = insertRequest("DECLINED", NOW.minus(20, ChronoUnit.DAYS), NOW.minus(10, ChronoUnit.DAYS));
        Instant past = NOW.minus(3, ChronoUnit.HOURS);
        UUID stale = insertRequest("PENDING", past, null);
        UUID future = insertRequest("PENDING", NOW.plus(3, ChronoUnit.DAYS), null);

        invokeUpkeep();

        assertThat(exists(old)).as("40-day-old decided row is deleted").isFalse();
        assertThat(exists(recent)).isTrue();
        assertThat(jdbc.queryForObject("SELECT status FROM dental.booking_request WHERE id = ?", String.class, stale))
            .isEqualTo("EXPIRED");
        assertThat(jdbc.queryForObject("SELECT decided_at = starts_at FROM dental.booking_request WHERE id = ?",
            Boolean.class, stale)).isTrue();
        assertThat(jdbc.queryForObject("SELECT version FROM dental.booking_request WHERE id = ?", Long.class, stale))
            .as("expiring is a change: a staff decision made on the pending version must fail").isEqualTo(1L);
        assertThat(jdbc.queryForObject("SELECT status FROM dental.booking_request WHERE id = ?", String.class, future))
            .isEqualTo("PENDING");
    }

    // ── helpers ──────────────────────────────────────────────────────────────────────────────────

    private UUID insertRequest(String status, Instant startsAt, Instant decidedAt) {
        UUID id = UUID.randomUUID();
        String reference = UUID.randomUUID().toString().replace("-", "").substring(0, 6).toUpperCase();
        jdbc.update("""
            INSERT INTO dental.booking_request (id, reference, full_name, phone, date_of_birth, reason_code, starts_at,
                duration_minutes, status, client_key_hash, consent_at, notice_version, decided_at)
            VALUES (?, ?, 'Test Patient', '+84912000111', DATE '1990-01-01', 'CHECKUP', ?, 30, ?, ?, now(), 'v1', ?)
            """, id, reference, java.sql.Timestamp.from(startsAt), status, new byte[] {1, 2, 3},
            decidedAt == null ? null : java.sql.Timestamp.from(decidedAt));
        return id;
    }

    private void insertAppointment(String status, Instant startsAt) {
        UUID patient = UUID.randomUUID();
        patients.add(patient);
        jdbc.update("INSERT INTO dental.patient (id, full_name, name_search, phone, date_of_birth)"
            + " VALUES (?, 'Booked Patient', 'booked patient', '+84912000222', DATE '1990-01-01')", patient);
        jdbc.update("INSERT INTO dental.appointment (id, patient_id, starts_at, duration_minutes, status)"
            + " VALUES (gen_random_uuid(), ?, ?, 30, ?)", patient, java.sql.Timestamp.from(startsAt), status);
    }

    private boolean exists(UUID id) {
        return jdbc.queryForObject("SELECT count(*) FROM dental.booking_request WHERE id = ?", Integer.class, id) == 1;
    }

    private ConfigurableApplicationContext dental() {
        return PluginContexts.running(host, DENTAL_PLUGIN_ID);
    }

    /** The start instants of Holds.taken: the dental classes live in the plugin's class loader, so go by reflection. */
    private List<Instant> taken(Instant from, Instant to, UUID exclude) {
        try {
            ConfigurableApplicationContext ctx = dental();
            Object holds = ctx.getBean(Class.forName("com.crm.dental.booking.Holds", true, ctx.getClassLoader()));
            Method taken = holds.getClass().getMethod("taken", Instant.class, Instant.class, UUID.class);
            List<?> intervals = (List<?>) taken.invoke(holds, from, to, exclude);
            Method start = Class.forName("com.crm.dental.booking.BookingCalendar$Interval", true, ctx.getClassLoader())
                .getMethod("start");
            return intervals.stream().map(i -> {
                try {
                    return (Instant) start.invoke(i);
                } catch (ReflectiveOperationException e) {
                    throw new IllegalStateException(e);
                }
            }).toList();
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
    }

    private void invokeUpkeep() {
        try {
            ConfigurableApplicationContext ctx = dental();
            Class<?> type = Class.forName("com.crm.dental.booking.BookingUpkeepJob", true, ctx.getClassLoader());
            Object job = ctx.getBean(type);
            Method run = type.getDeclaredMethod("run");
            run.setAccessible(true);
            run.invoke(job);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
    }
}
