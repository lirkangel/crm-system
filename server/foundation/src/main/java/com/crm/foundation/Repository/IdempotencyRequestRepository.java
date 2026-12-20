package com.crm.foundation.Repository;

import com.crm.foundation.Domain.IdempotencyRequest;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface IdempotencyRequestRepository extends JpaRepository<IdempotencyRequest, UUID> {

    @Modifying
    @Query(value = """
        INSERT INTO idempotency_request
            (id, actor_id, idempotency_key, operation, request_hash, created_at)
        VALUES
            (:id, :actorId, :idempotencyKey, :operation, :requestHash, :createdAt)
        ON CONFLICT (actor_id, idempotency_key) DO NOTHING
        """, nativeQuery = true)
    int claim(
        @Param("id") UUID id,
        @Param("actorId") UUID actorId,
        @Param("idempotencyKey") String idempotencyKey,
        @Param("operation") String operation,
        @Param("requestHash") String requestHash,
        @Param("createdAt") Instant createdAt);

    Optional<IdempotencyRequest> findByActorIdAndIdempotencyKey(UUID actorId, String idempotencyKey);

    /** Forgets keys claimed before {@code cutoff}; returns how many were removed. */
    @Modifying
    @Query("DELETE FROM IdempotencyRequest r WHERE r.createdAt < :cutoff")
    int deleteCreatedBefore(@Param("cutoff") Instant cutoff);
}
