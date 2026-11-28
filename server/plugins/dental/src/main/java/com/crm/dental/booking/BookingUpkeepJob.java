package com.crm.dental.booking;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;

/** Hourly: undecided requests whose start has passed expire; decided ones are deleted after 30 days. */
@Slf4j
@ConditionalOnProperty(name = "dental.purge.enabled", havingValue = "true", matchIfMissing = true)
@Component
class BookingUpkeepJob {

    static final int RETENTION_DAYS = 30;

    private final BookingRequestRepository requests;
    private final Clock dentalClock;

    BookingUpkeepJob(BookingRequestRepository requests, @Qualifier("dentalClock") Clock dentalClock) {
        this.requests = requests;
        this.dentalClock = dentalClock;
    }

    /** At minute 10, apart from the ID scan purge (minute 5) and the hotel's (minute 0). */
    @Scheduled(cron = "0 10 * * * *", zone = "Asia/Ho_Chi_Minh")
    void run() {
        try {
            Instant now = dentalClock.instant();
            int expired = requests.markExpired(now);
            int deleted = requests.deleteDecidedBefore(now.minus(RETENTION_DAYS, ChronoUnit.DAYS));
            log.info("Booking upkeep: {} requests expired, {} decided requests deleted", expired, deleted);
        } catch (RuntimeException e) {
            // The next hour retries; the statements bind only instants, so nothing personal is logged
            log.error("Booking upkeep failed", e);
        }
    }
}
