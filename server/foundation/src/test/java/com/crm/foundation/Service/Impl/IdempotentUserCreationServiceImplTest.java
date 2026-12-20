package com.crm.foundation.Service.Impl;

import com.crm.foundation.DTO.CreateUserRequest;
import com.crm.foundation.Component.IdempotencyRequestHasher;
import com.crm.foundation.Domain.IdempotencyRequest;
import com.crm.foundation.Domain.User;
import com.crm.foundation.Exception.IdempotencyConflictException;
import com.crm.foundation.Repository.IdempotencyRequestRepository;
import com.crm.foundation.Service.UserService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCrypt;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class IdempotentUserCreationServiceImplTest {

    private static final UUID ACTOR_ID = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final UUID USER_ID = UUID.fromString("00000000-0000-0000-0000-000000000077");
    private static final CreateUserRequest REQUEST =
        new CreateUserRequest("charlie", "charlie@hotel.local", "pass123");
    private static final String PASSWORD_HASH = BCrypt.hashpw("pass123", BCrypt.gensalt(4));

    @Mock IdempotencyRequestRepository idempotencyRequestRepository;
    @Mock UserService userService;
    @Mock IdempotencyRequestHasher requestHasher;
    @InjectMocks IdempotentUserCreationServiceImpl service;

    @Test
    void firstRequestClaimsKeyCreatesUserAndCompletesClaim() {
        IdempotencyRequest claim = claim(null, "request-hash");
        User created = user(USER_ID);
        when(requestHasher.hash(REQUEST)).thenReturn("request-hash");
        when(idempotencyRequestRepository.claim(any(), eq(ACTOR_ID), eq("create-charlie-1"),
            eq("POST:/api/v1/users"), anyString(), any(Instant.class))).thenReturn(1);
        when(idempotencyRequestRepository.findByActorIdAndIdempotencyKey(ACTOR_ID, "create-charlie-1"))
            .thenReturn(Optional.of(claim));
        when(userService.createUser(REQUEST, ACTOR_ID, "127.0.0.1")).thenReturn(created);

        var result = service.createUser("create-charlie-1", REQUEST, ACTOR_ID, "127.0.0.1");

        assertThat(result.replayed()).isFalse();
        assertThat(result.user()).isSameAs(created);
        assertThat(claim.getResourceType()).isEqualTo("User");
        assertThat(claim.getResourceId()).isEqualTo(USER_ID);
        verify(idempotencyRequestRepository).save(claim);
    }

    @Test
    void replayReturnsExistingUserWithoutRepeatingSideEffects() {
        String requestHash = "request-hash";
        IdempotencyRequest completed = claim(USER_ID, requestHash);
        User existing = user(USER_ID);
        when(requestHasher.hash(REQUEST)).thenReturn(requestHash);
        when(idempotencyRequestRepository.claim(any(), eq(ACTOR_ID), eq("create-charlie-1"),
            eq("POST:/api/v1/users"), eq(requestHash), any(Instant.class))).thenReturn(0);
        when(idempotencyRequestRepository.findByActorIdAndIdempotencyKey(ACTOR_ID, "create-charlie-1"))
            .thenReturn(Optional.of(completed));
        when(userService.findById(USER_ID)).thenReturn(Optional.of(existing));

        var result = service.createUser("create-charlie-1", REQUEST, ACTOR_ID, "127.0.0.1");

        assertThat(result.replayed()).isTrue();
        assertThat(result.user()).isSameAs(existing);
        verify(userService, never()).createUser(any(), any(), any());
    }

    @Test
    void reusingKeyForDifferentPayloadIsConflict() {
        IdempotencyRequest completed = claim(USER_ID, "original-hash");
        CreateUserRequest different = new CreateUserRequest("other", "other@example.com", "pass123");
        when(requestHasher.hash(different)).thenReturn("different-hash");
        when(idempotencyRequestRepository.claim(any(), eq(ACTOR_ID), eq("create-charlie-1"),
            eq("POST:/api/v1/users"), anyString(), any(Instant.class))).thenReturn(0);
        when(idempotencyRequestRepository.findByActorIdAndIdempotencyKey(ACTOR_ID, "create-charlie-1"))
            .thenReturn(Optional.of(completed));

        assertThatThrownBy(() ->
            service.createUser("create-charlie-1", different, ACTOR_ID, "127.0.0.1"))
            .isInstanceOf(IdempotencyConflictException.class);

        verify(userService, never()).createUser(any(), any(), any());
    }

    @Test
    void replayWithTheSameKeyButAnotherPasswordIsConflict() {
        IdempotencyRequest completed = claim(USER_ID, "request-hash");
        CreateUserRequest otherPassword = new CreateUserRequest("charlie", "charlie@hotel.local", "other-pass");
        when(requestHasher.hash(otherPassword)).thenReturn("request-hash");
        when(idempotencyRequestRepository.claim(any(), eq(ACTOR_ID), eq("create-charlie-1"),
            eq("POST:/api/v1/users"), eq("request-hash"), any(Instant.class))).thenReturn(0);
        when(idempotencyRequestRepository.findByActorIdAndIdempotencyKey(ACTOR_ID, "create-charlie-1"))
            .thenReturn(Optional.of(completed));
        when(userService.findById(USER_ID)).thenReturn(Optional.of(user(USER_ID)));

        assertThatThrownBy(() ->
            service.createUser("create-charlie-1", otherPassword, ACTOR_ID, "127.0.0.1"))
            .isInstanceOf(IdempotencyConflictException.class);

        verify(userService, never()).createUser(any(), any(), any());
    }

    @Test
    void blankOrOverlongKeyIsRejectedBeforeAnyWrite() {
        assertThatThrownBy(() -> service.createUser("  ", REQUEST, ACTOR_ID, "127.0.0.1"))
            .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.createUser("k".repeat(129), REQUEST, ACTOR_ID, "127.0.0.1"))
            .isInstanceOf(IllegalArgumentException.class);

        verifyNoInteractions(idempotencyRequestRepository, userService);
    }

    private static IdempotencyRequest claim(UUID resourceId, String requestHash) {
        IdempotencyRequest claim = new IdempotencyRequest();
        claim.setActorId(ACTOR_ID);
        claim.setIdempotencyKey("create-charlie-1");
        claim.setOperation("POST:/api/v1/users");
        claim.setRequestHash(requestHash);
        claim.setResourceType(resourceId == null ? null : "User");
        claim.setResourceId(resourceId);
        return claim;
    }

    private static User user(UUID id) {
        User user = new User();
        user.setId(id);
        user.setUsername("charlie");
        user.setEmail("charlie@hotel.local");
        user.setPassword(PASSWORD_HASH);
        user.setEnabled(true);
        return user;
    }
}
