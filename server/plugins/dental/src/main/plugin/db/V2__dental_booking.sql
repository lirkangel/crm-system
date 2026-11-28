-- Online booking requests from the public page. A PENDING request holds its slot until staff decide or the start
-- time passes. The note is stored encrypted (IV || AES-GCM ciphertext) like the other health answers.

CREATE TABLE booking_request (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reference        VARCHAR(6)   NOT NULL UNIQUE,
    full_name        VARCHAR(200) NOT NULL,
    phone            VARCHAR(20)  NOT NULL,                -- +84...
    date_of_birth    DATE         NOT NULL,
    reason_code      VARCHAR(16)  NOT NULL,
    note_enc         BYTEA,
    starts_at        TIMESTAMPTZ  NOT NULL,
    duration_minutes INT          NOT NULL,
    status           VARCHAR(16)  NOT NULL,
    client_key_hash  BYTEA        NOT NULL,
    consent_at       TIMESTAMPTZ  NOT NULL,
    notice_version   VARCHAR(32)  NOT NULL,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    decided_at       TIMESTAMPTZ,
    decided_by       UUID,
    decline_reason   VARCHAR(200),
    appointment_id   UUID REFERENCES appointment (id) ON DELETE SET NULL,
    version          BIGINT       NOT NULL DEFAULT 0,
    CONSTRAINT booking_request_reason_valid CHECK (reason_code IN ('CHECKUP', 'PAIN', 'CLEANING', 'OTHER')),
    CONSTRAINT booking_request_status_valid CHECK (status IN ('PENDING', 'CONFIRMED', 'DECLINED', 'EXPIRED')),
    CONSTRAINT booking_request_duration_positive CHECK (duration_minutes > 0)
);

CREATE INDEX booking_request_status_starts_idx ON booking_request (status, starts_at);
CREATE INDEX booking_request_phone_status_idx ON booking_request (phone, status);
CREATE INDEX booking_request_client_created_idx ON booking_request (client_key_hash, created_at);
