package com.crm.foundation.Component;

import com.crm.foundation.DTO.CreateUserRequest;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class IdempotencyRequestHasherTest {

    private final IdempotencyRequestHasher hasher = new IdempotencyRequestHasher();

    @Test
    void hashIsStableForTheSameRequest() {
        CreateUserRequest request =
            new CreateUserRequest("alice", "alice@example.com", "secret");

        assertThat(hasher.hash(request))
            .hasSize(64)
            .isEqualTo(hasher.hash(request));
    }

    @Test
    void passwordIsNotPartOfTheFingerprint() {
        CreateUserRequest first =
            new CreateUserRequest("alice", "alice@example.com", "secret-one");
        CreateUserRequest second =
            new CreateUserRequest("alice", "alice@example.com", "secret-two");

        assertThat(hasher.hash(first)).isEqualTo(hasher.hash(second));
    }

    @Test
    void hashChangesWhenUsernameOrEmailChanges() {
        String base = hasher.hash(new CreateUserRequest("alice", "alice@example.com", "secret"));

        assertThat(hasher.hash(new CreateUserRequest("alicia", "alice@example.com", "secret"))).isNotEqualTo(base);
        assertThat(hasher.hash(new CreateUserRequest("alice", "alicia@example.com", "secret"))).isNotEqualTo(base);
    }

    @Test
    void fieldBoundariesCannotBeShifted() {
        assertThat(hasher.hash(new CreateUserRequest("ab", "c@x.io", "p")))
            .isNotEqualTo(hasher.hash(new CreateUserRequest("a", "bc@x.io", "p")));
    }
}
