package com.crm.foundation.Service.Impl;

import com.crm.foundation.Component.IdempotencyRequestHasher;
import com.crm.foundation.DTO.CreateUserRequest;
import com.crm.foundation.Domain.IdempotencyRequest;
import com.crm.foundation.Domain.User;
import com.crm.foundation.Exception.IdempotencyConflictException;
import com.crm.foundation.Repository.IdempotencyRequestRepository;
import com.crm.foundation.Service.IdempotentUserCreationService;
import com.crm.foundation.Service.UserService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.bcrypt.BCrypt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/**
 * Creates a user at most once per (actor, Idempotency-Key). The claim row is inserted with
 * {@code ON CONFLICT DO NOTHING} in the same transaction as the user, so a concurrent retry
 * waits for the first one and then replays its result; a rolled-back attempt leaves no claim.
 */
@Service
@RequiredArgsConstructor
public class IdempotentUserCreationServiceImpl implements IdempotentUserCreationService {

    static final String OPERATION = "POST:/api/v1/users";
    private static final int MAX_KEY_LENGTH = 128;
    private static final String KEY_REUSED = "Idempotency-Key was already used for another request";

    private final IdempotencyRequestRepository idempotencyRequestRepository;
    private final UserService userService;
    private final IdempotencyRequestHasher requestHasher;

    @Override
    @Transactional
    public Result createUser(
            String idempotencyKey,
            CreateUserRequest request,
            UUID actorId,
            String sourceIp) {
        String key = validateKey(idempotencyKey);
        UUID requiredActorId = Objects.requireNonNull(actorId, "Authenticated actor is required");
        String hash = requestHasher.hash(request);

        int claimed = idempotencyRequestRepository.claim(
            UUID.randomUUID(), requiredActorId, key, OPERATION, hash, Instant.now());
        IdempotencyRequest stored = idempotencyRequestRepository
            .findByActorIdAndIdempotencyKey(requiredActorId, key)
            .orElseThrow(() -> new IllegalStateException("Idempotency claim was not persisted"));

        if (claimed == 0) {
            return new Result(replay(stored, hash, request), true);
        }

        User created = userService.createUser(request, requiredActorId, sourceIp);
        stored.setResourceType("User");
        stored.setResourceId(created.getId());
        idempotencyRequestRepository.save(stored);
        return new Result(created, false);
    }

    private static String validateKey(String idempotencyKey) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            throw new IllegalArgumentException("Idempotency-Key header is required");
        }
        String key = idempotencyKey.strip();
        if (key.length() > MAX_KEY_LENGTH) {
            throw new IllegalArgumentException("Idempotency-Key must be at most 128 characters");
        }
        return key;
    }

    /** The user the first request created, if this request is really the same one. */
    private User replay(IdempotencyRequest stored, String requestHash, CreateUserRequest request) {
        if (!OPERATION.equals(stored.getOperation()) || !requestHash.equals(stored.getRequestHash())) {
            throw new IdempotencyConflictException(KEY_REUSED);
        }
        if (stored.getResourceId() == null) {
            throw new IllegalStateException("Idempotency claim is incomplete");
        }
        User existing = userService.findById(stored.getResourceId())
            .orElseThrow(() -> new IllegalStateException("Idempotent result no longer exists"));
        // The fingerprint leaves the password out; a retry must still carry the same one.
        if (!BCrypt.checkpw(request.password(), existing.getPassword())) {
            throw new IdempotencyConflictException(KEY_REUSED);
        }
        return existing;
    }
}
