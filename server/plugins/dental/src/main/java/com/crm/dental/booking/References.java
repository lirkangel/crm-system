package com.crm.dental.booking;

import java.security.SecureRandom;
import java.util.function.Predicate;

/** Short booking references a patient can read out on the phone: no 0/O, 1/I/L. */
public final class References {

    static final String ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
    static final int LENGTH = 6;
    static final int ATTEMPTS = 10;
    private static final SecureRandom RANDOM = new SecureRandom();

    private References() {
    }

    /**
     * A random reference that {@code taken} does not reject.
     *
     * @throws IllegalStateException after {@value #ATTEMPTS} taken candidates in a row
     */
    public static String next(Predicate<String> taken) {
        for (int attempt = 0; attempt < ATTEMPTS; attempt++) {
            String candidate = random();
            if (!taken.test(candidate)) {
                return candidate;
            }
        }
        throw new IllegalStateException("No free booking reference after " + ATTEMPTS + " attempts");
    }

    private static String random() {
        char[] out = new char[LENGTH];
        for (int i = 0; i < LENGTH; i++) {
            out[i] = ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length()));
        }
        return new String(out);
    }
}
