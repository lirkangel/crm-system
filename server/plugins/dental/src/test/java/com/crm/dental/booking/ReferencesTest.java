package com.crm.dental.booking;

import org.junit.jupiter.api.Test;

import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ReferencesTest {

    @Test
    void six_characters_from_the_readable_alphabet() {
        for (int i = 0; i < 200; i++) {
            assertThat(References.next(r -> false)).matches("^[2-9A-HJKMNP-Z]{6}$");
        }
    }

    @Test
    void retries_a_taken_reference() {
        AtomicInteger asked = new AtomicInteger();

        String reference = References.next(r -> asked.incrementAndGet() < 3);

        assertThat(asked.get()).isEqualTo(3);
        assertThat(reference).hasSize(6);
    }

    @Test
    void gives_up_after_ten_taken() {
        AtomicInteger asked = new AtomicInteger();

        assertThatThrownBy(() -> References.next(r -> {
            asked.incrementAndGet();
            return true;
        })).isInstanceOf(IllegalStateException.class);
        assertThat(asked.get()).isEqualTo(10);
    }
}
