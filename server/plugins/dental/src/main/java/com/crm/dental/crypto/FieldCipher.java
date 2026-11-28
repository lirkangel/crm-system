package com.crm.dental.crypto;

import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Arrays;

/**
 * AES-256-GCM encryption of single text fields at rest, and keyed digests of public client keys. Output is
 * {@code IV (12 bytes) || ciphertext+tag}, a fresh random IV per call. Never logs plaintext or key material;
 * failures carry fixed messages only.
 */
public final class FieldCipher {

    public static final int KEY_BYTES = 32;
    private static final int IV_BYTES = 12;
    private static final int TAG_BITS = 128;
    private static final String TRANSFORMATION = "AES/GCM/NoPadding";
    private static final SecureRandom RANDOM = new SecureRandom();

    private static final String HMAC = "HmacSHA256";
    /** Domain label of the key derived for client-key digests, so it is never the encryption key itself. */
    private static final byte[] CLIENT_KEY_LABEL = "dental-client-key".getBytes(StandardCharsets.UTF_8);

    private final SecretKeySpec key;
    /** HMAC-SHA256(field key, "dental-client-key"); null when disabled. */
    private final SecretKeySpec clientKeyKey;

    /** A cipher that refuses to work, for when the public route is off and no key is configured. */
    public static FieldCipher disabled() {
        return new FieldCipher(null);
    }

    public FieldCipher(byte[] key) {
        if (key == null) {
            this.key = null;
            this.clientKeyKey = null;
        } else {
            if (key.length != KEY_BYTES) {
                throw new IllegalArgumentException("Field key must be exactly " + KEY_BYTES + " bytes");
            }
            this.key = new SecretKeySpec(Arrays.copyOf(key, key.length), "AES");
            this.clientKeyKey = new SecretKeySpec(hmac(new SecretKeySpec(key, HMAC), CLIENT_KEY_LABEL), HMAC);
        }
    }

    public boolean enabled() {
        return key != null;
    }

    /** Encrypts with no associated data: binds the ciphertext to nothing, so production code uses the AAD form. */
    public byte[] encrypt(String plaintext) {
        return encrypt(plaintext, new byte[0]);
    }

    /**
     * Encrypts and authenticates {@code aad} (not stored): the ciphertext only decrypts with the same bytes, so
     * a value copied to another row or column fails closed.
     */
    public byte[] encrypt(String plaintext, byte[] aad) {
        requireKey();
        try {
            byte[] iv = new byte[IV_BYTES];
            RANDOM.nextBytes(iv);
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, iv));
            cipher.updateAAD(aad);
            byte[] sealed = cipher.doFinal(plaintext.getBytes(StandardCharsets.UTF_8));
            byte[] out = new byte[IV_BYTES + sealed.length];
            System.arraycopy(iv, 0, out, 0, IV_BYTES);
            System.arraycopy(sealed, 0, out, IV_BYTES, sealed.length);
            return out;
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Field encryption failed");
        }
    }

    public String decrypt(byte[] data) {
        return decrypt(data, new byte[0]);
    }

    /** @throws IllegalStateException (fixed message) for tampered data, a wrong key or different {@code aad} */
    public String decrypt(byte[] data, byte[] aad) {
        requireKey();
        if (data == null || data.length < IV_BYTES + TAG_BITS / 8) {
            throw new IllegalStateException("Field decryption failed");
        }
        try {
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, data, 0, IV_BYTES));
            cipher.updateAAD(aad);
            return new String(cipher.doFinal(data, IV_BYTES, data.length - IV_BYTES), StandardCharsets.UTF_8);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Field decryption failed");
        }
    }

    /**
     * A keyed digest of a public client key (an IP address or /64 prefix): HMAC-SHA256 under a key derived from the
     * field key. Stable for equal input, so it can be counted, but not reversible by trying every IPv4 address
     * without the key, as a plain hash would be.
     */
    public byte[] clientKeyDigest(String clientKey) {
        requireKey();
        return hmac(clientKeyKey, clientKey.getBytes(StandardCharsets.UTF_8));
    }

    private static byte[] hmac(SecretKeySpec macKey, byte[] data) {
        try {
            Mac mac = Mac.getInstance(HMAC);
            mac.init(macKey);
            return mac.doFinal(data);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Keyed digest failed");
        }
    }

    private void requireKey() {
        if (key == null) {
            throw new IllegalStateException("Field encryption is not configured");
        }
    }
}
