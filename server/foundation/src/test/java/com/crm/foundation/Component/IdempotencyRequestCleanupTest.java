package com.crm.foundation.Component;

import com.crm.foundation.Repository.IdempotencyRequestRepository;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class IdempotencyRequestCleanupTest {

    private static final Instant NOW = Instant.parse("2026-12-20T03:30:00Z");

    private final IdempotencyRequestRepository repository = mock(IdempotencyRequestRepository.class);

    @Test
    void deletesKeysOlderThanTheRetentionWindow() {
        var cleanup = new IdempotencyRequestCleanup(repository, 24, Clock.fixed(NOW, ZoneOffset.UTC));
        when(repository.deleteCreatedBefore(Instant.parse("2026-12-19T03:30:00Z"))).thenReturn(3);

        assertThat(cleanup.deleteExpired()).isEqualTo(3);
        verify(repository).deleteCreatedBefore(Instant.parse("2026-12-19T03:30:00Z"));
    }

    @Test
    void retentionBelowOneHourIsRefused() {
        assertThatThrownBy(() -> new IdempotencyRequestCleanup(repository, 0, Clock.systemUTC()))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("retention-hours");
    }
}
