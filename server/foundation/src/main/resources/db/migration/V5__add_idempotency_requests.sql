CREATE TABLE idempotency_request (
    id               UUID         PRIMARY KEY,
    actor_id         UUID         NOT NULL,
    idempotency_key  VARCHAR(128) NOT NULL,
    operation        VARCHAR(128) NOT NULL,
    request_hash     VARCHAR(64)  NOT NULL,
    resource_type    VARCHAR(255),
    resource_id      UUID,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_idempotency_request_actor_key UNIQUE (actor_id, idempotency_key)
);

CREATE INDEX ix_idempotency_request_created_at ON idempotency_request(created_at);
