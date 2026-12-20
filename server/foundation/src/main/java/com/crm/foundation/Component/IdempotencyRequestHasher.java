package com.crm.foundation.Component;

import com.crm.foundation.DTO.CreateUserRequest;
import org.springframework.stereotype.Component;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Objects;

/**
 * Fingerprint of a create-user request, stored with its Idempotency-Key so a retry can be told
 * apart from a different request reusing the key. Covers username and email only: the password
 * never goes into the fingerprint (a replay checks it against the created user's BCrypt hash).
 */
@Component
public class IdempotencyRequestHasher {

    public String hash(CreateUserRequest request) {
        Objects.requireNonNull(request, "request");
        MessageDigest digest = sha256();
        update(digest, request.username());
        update(digest, request.email());
        return HexFormat.of().formatHex(digest.digest());
    }

    private static MessageDigest sha256() {
        try {
            return MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is unavailable", ex);
        }
    }

    /** Length-prefixed, so ("ab", "c") and ("a", "bc") hash differently. */
    private static void update(MessageDigest digest, String value) {
        byte[] bytes = Objects.requireNonNull(value).getBytes(StandardCharsets.UTF_8);
        digest.update(ByteBuffer.allocate(Integer.BYTES).putInt(bytes.length).array());
        digest.update(bytes);
    }
}
