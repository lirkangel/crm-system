package com.crm.dental.booking;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface BookingRequestRepository extends JpaRepository<BookingRequest, UUID> {

    /** Pending requests of one phone that have not started yet. */
    @Query("select count(r) from DentalBookingRequest r where r.phone = :phone and r.status = 'PENDING' and r.startsAt > :now")
    long countPendingFutureByPhone(@Param("phone") String phone, @Param("now") Instant now);

    long countByClientKeyHashAndCreatedAtGreaterThanEqual(byte[] hash, Instant since);

    @Query("select count(r) from DentalBookingRequest r where r.status = 'PENDING' and r.startsAt > :now")
    long countPendingFuture(@Param("now") Instant now);

    boolean existsByReference(String reference);

    /** Requests of one decided status (or pending and not yet started) starting in {@code [from, to)}, by start. */
    @Query("select r from DentalBookingRequest r where r.status = :status and r.startsAt >= :from and r.startsAt < :to order by r.startsAt, r.id")
    List<BookingRequest> findByStatusBetween(@Param("status") BookingStatus status, @Param("from") Instant from,
                                             @Param("to") Instant to);

    @Query("select r from DentalBookingRequest r where r.status = 'PENDING' and r.startsAt > :now and r.startsAt >= :from and r.startsAt < :to order by r.startsAt, r.id")
    List<BookingRequest> findOpenBetween(@Param("now") Instant now, @Param("from") Instant from, @Param("to") Instant to);

    /** Expired ones: marked so, or pending with the start passed (not yet marked by the hourly upkeep). */
    @Query("select r from DentalBookingRequest r where (r.status = 'EXPIRED' or (r.status = 'PENDING' and r.startsAt <= :now)) and r.startsAt >= :from and r.startsAt < :to order by r.startsAt, r.id")
    List<BookingRequest> findExpiredBetween(@Param("now") Instant now, @Param("from") Instant from, @Param("to") Instant to);

    /** Pending, not yet started requests starting in {@code (after, before)}: the candidates that may hold a slot. */
    @Query("""
        select r from DentalBookingRequest r
        where r.status = 'PENDING' and r.startsAt > :now and r.startsAt > :after and r.startsAt < :before
        """)
    List<BookingRequest> findHolding(@Param("now") Instant now, @Param("after") Instant after,
                                     @Param("before") Instant before);

    /**
     * A pending request whose start has passed was never decided: it expires, decided at its start time. The
     * version moves on, so a staff decision made on the pending version fails.
     */
    @Transactional
    @Modifying
    @Query("""
        update DentalBookingRequest r set r.status = 'EXPIRED', r.decidedAt = r.startsAt, r.version = r.version + 1
        where r.status = 'PENDING' and r.startsAt <= :now
        """)
    int markExpired(@Param("now") Instant now);

    @Transactional
    @Modifying
    @Query("delete from DentalBookingRequest r where r.status <> 'PENDING' and r.decidedAt < :cutoff")
    int deleteDecidedBefore(@Param("cutoff") Instant cutoff);
}
