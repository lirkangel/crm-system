package com.crm.dental.booking;

import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Serializes everything that decides whether a slot is free (staff booking, public request, confirm) with one
 * transaction-scoped Postgres advisory lock, released at commit or rollback. Re-entrant within a session, so a
 * transaction that already holds it may call another method that acquires it.
 */
@Component
public class BookingLock {

    /** "dentalB" as a long. */
    static final long KEY = 0x64656E74616C42L;

    private final EntityManager entityManager;

    BookingLock(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    /** Blocks until the lock is held; must run inside a transaction. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void acquire() {
        entityManager.createNativeQuery("SELECT 1 FROM (SELECT pg_advisory_xact_lock(:key)) AS locked")
            .setParameter("key", KEY)
            .getSingleResult();
    }
}
