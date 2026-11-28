package com.crm.dental.booking;

import com.crm.dental.previsit.ReasonCode;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** One online booking request. The note is kept encrypted; the client key only as a keyed digest (HMAC). */
@Entity(name = "DentalBookingRequest")
@Table(schema = "dental", name = "booking_request")
@Getter
@Setter
public class BookingRequest {

    @Id
    private UUID id = UUID.randomUUID();

    @Column(nullable = false, length = 6, unique = true)
    private String reference;

    @Column(name = "full_name", nullable = false, length = 200)
    private String fullName;

    @Column(nullable = false, length = 20)
    private String phone;

    @Column(name = "date_of_birth", nullable = false)
    private LocalDate dateOfBirth;

    @Enumerated(EnumType.STRING)
    @Column(name = "reason_code", nullable = false, length = 16)
    private ReasonCode reasonCode;

    /** IV || AES-GCM ciphertext of the patient's note. */
    @Column(name = "note_enc")
    private byte[] noteEnc;

    @Column(name = "starts_at", nullable = false)
    private Instant startsAt;

    @Column(name = "duration_minutes", nullable = false)
    private int durationMinutes;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private BookingStatus status = BookingStatus.PENDING;

    @Column(name = "client_key_hash", nullable = false)
    private byte[] clientKeyHash;

    @Column(name = "consent_at", nullable = false)
    private Instant consentAt;

    @Column(name = "notice_version", nullable = false, length = 32)
    private String noticeVersion;

    /** Set from the dental clock when the request is made. */
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "decided_at")
    private Instant decidedAt;

    /** Foundation user id of the deciding staff member (a plain id: no association across schemas). */
    @Column(name = "decided_by")
    private UUID decidedBy;

    @Column(name = "decline_reason", length = 200)
    private String declineReason;

    @Column(name = "appointment_id")
    private UUID appointmentId;

    @Version
    private Long version;
}
