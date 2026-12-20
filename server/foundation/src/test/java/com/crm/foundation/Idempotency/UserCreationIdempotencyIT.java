package com.crm.foundation.Idempotency;

import com.crm.foundation.Component.IdempotencyRequestCleanup;
import com.crm.foundation.DTO.CreateUserRequest;
import com.crm.foundation.Exception.IdempotencyConflictException;
import com.crm.foundation.Domain.User;
import com.crm.foundation.Repository.UserRepository;
import com.crm.foundation.Service.IdempotentUserCreationService;
import com.crm.foundation.config.TestContainersConfig;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCrypt;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@Tag("integration")
@EnabledIf(
    value = "com.crm.foundation.support.DockerTestSupport#dockerAvailable",
    disabledReason = "Docker not available for Testcontainers")
@SpringBootTest
@Import(TestContainersConfig.class)
class UserCreationIdempotencyIT {

    @Autowired IdempotentUserCreationService idempotentUserCreationService;
    @Autowired UserRepository userRepository;
    @Autowired IdempotencyRequestCleanup cleanup;
    @Autowired JdbcTemplate jdbc;

    @Test
    void retryReturnsSameUserWithoutDuplicateBusinessOrEventWrites() {
        User actor = actor();
        String suffix = UUID.randomUUID().toString();
        String username = "idem-" + suffix;
        CreateUserRequest request =
            new CreateUserRequest(username, username + "@example.com", "pass123");
        String key = "create-user-" + suffix;

        var first = idempotentUserCreationService.createUser(key, request, actor.getId(), "127.0.0.1");
        var replay = idempotentUserCreationService.createUser(key, request, actor.getId(), "127.0.0.1");

        assertThat(first.replayed()).isFalse();
        assertThat(replay.replayed()).isTrue();
        assertThat(replay.user().getId()).isEqualTo(first.user().getId());
        assertThat(userCount(username)).isOne();
        assertThat(changeEventCount(first.user().getId())).isOne();
        assertThat(auditEventCount(first.user().getId())).isOne();
    }

    @Test
    void sameKeyWithAnotherPasswordIsConflictAndCreatesNothing() {
        User actor = actor();
        String suffix = UUID.randomUUID().toString();
        String username = "idem-" + suffix;
        String key = "create-user-" + suffix;
        idempotentUserCreationService.createUser(
            key, new CreateUserRequest(username, username + "@example.com", "pass123"), actor.getId(), "127.0.0.1");

        assertThatThrownBy(() -> idempotentUserCreationService.createUser(
            key, new CreateUserRequest(username, username + "@example.com", "another"), actor.getId(), "127.0.0.1"))
            .isInstanceOf(IdempotencyConflictException.class);
        assertThat(userCount(username)).isOne();
    }

    @Test
    void cleanupDeletesOnlyExpiredKeys() {
        User actor = actor();
        String suffix = UUID.randomUUID().toString();
        String username = "idem-" + suffix;
        var created = idempotentUserCreationService.createUser(
            "fresh-" + suffix, new CreateUserRequest(username, username + "@example.com", "pass123"),
            actor.getId(), "127.0.0.1");
        jdbc.update("""
            INSERT INTO idempotency_request
                (id, actor_id, idempotency_key, operation, request_hash, resource_type, resource_id, created_at)
            VALUES (?, ?, ?, 'POST:/api/v1/users', ?, 'User', ?, NOW() - INTERVAL '25 hours')
            """, UUID.randomUUID(), actor.getId(), "stale-" + suffix, "0".repeat(64), created.user().getId());

        cleanup.deleteExpired();

        assertThat(keyCount("stale-" + suffix)).isZero();
        assertThat(keyCount("fresh-" + suffix)).isOne();
    }

    private int keyCount(String key) {
        return jdbc.queryForObject(
            "SELECT count(*) FROM idempotency_request WHERE idempotency_key = ?", Integer.class, key);
    }

    private User actor() {
        String username = "idem-actor";
        return userRepository.findByUsername(username).orElseGet(() -> {
            User user = new User();
            user.setUsername(username);
            user.setEmail(username + "@example.com");
            user.setPassword(BCrypt.hashpw("unused", BCrypt.gensalt(4)));
            return userRepository.save(user);
        });
    }

    private int userCount(String username) {
        return jdbc.queryForObject(
            "SELECT count(*) FROM users WHERE username = ?", Integer.class, username);
    }

    private int changeEventCount(UUID userId) {
        return jdbc.queryForObject(
            "SELECT count(*) FROM change_event WHERE entity_type = 'User' AND entity_id = ?",
            Integer.class, userId);
    }

    private int auditEventCount(UUID userId) {
        return jdbc.queryForObject(
            "SELECT count(*) FROM audit_event WHERE op = 'USER_CREATE' AND entity_id = ?",
            Integer.class, userId);
    }
}
