package com.crm.foundation.Component;

import com.crm.foundation.Repository.IdempotencyRequestRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;

/** Deletes Idempotency-Key claims older than the retention window, so the table does not grow forever. */
@Component
public class IdempotencyRequestCleanup {

    private static final Logger log = LoggerFactory.getLogger(IdempotencyRequestCleanup.class);

    private final IdempotencyRequestRepository repository;
    private final Duration retention;
    private final Clock clock;

    @Autowired
    public IdempotencyRequestCleanup(
            IdempotencyRequestRepository repository,
            @Value("${foundation.idempotency.retention-hours:24}") long retentionHours) {
        this(repository, retentionHours, Clock.systemUTC());
    }

    public IdempotencyRequestCleanup(IdempotencyRequestRepository repository, long retentionHours, Clock clock) {
        if (retentionHours < 1) {
            throw new IllegalArgumentException("foundation.idempotency.retention-hours must be at least 1");
        }
        this.repository = repository;
        this.retention = Duration.ofHours(retentionHours);
        this.clock = clock;
    }

    @Scheduled(cron = "${foundation.idempotency.cleanup-cron:0 30 3 * * *}")
    @Transactional
    public int deleteExpired() {
        Instant cutoff = clock.instant().minus(retention);
        int deleted = repository.deleteCreatedBefore(cutoff);
        if (deleted > 0) {
            log.info("Deleted {} expired idempotency keys (claimed before {})", deleted, cutoff);
        }
        return deleted;
    }
}
