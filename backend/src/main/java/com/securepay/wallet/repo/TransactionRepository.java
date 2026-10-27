package com.securepay.wallet.repo;

import com.securepay.wallet.domain.Transaction;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TransactionRepository extends JpaRepository<Transaction, UUID> {

    Page<Transaction> findByUserIdOrderByCreatedAtDesc(UUID userId, Pageable pageable);

    Optional<Transaction> findByIdAndUserId(UUID id, UUID userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT t FROM Transaction t WHERE t.id = :id")
    Optional<Transaction> findByIdForUpdate(@Param("id") UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT t FROM Transaction t WHERE t.id = :id AND t.userId = :userId")
    Optional<Transaction> findByIdAndUserIdForUpdate(@Param("id") UUID id, @Param("userId") UUID userId);

    @Query("SELECT COALESCE(SUM(t.amountMinor), 0) FROM Transaction t WHERE t.userId = :userId AND t.type = 'TOPUP' AND t.status = 'SUCCESSFUL'")
    long sumSuccessfulTopupsByUserId(@Param("userId") UUID userId);

    @Query("SELECT COUNT(t) FROM Transaction t WHERE t.userId = :userId AND t.type = 'TOPUP' AND t.status = 'PENDING'")
    long countPendingTopupsByUserId(@Param("userId") UUID userId);

    @Query("SELECT t FROM Transaction t WHERE t.type = 'TOPUP' AND t.status = 'PENDING' AND t.createdAt <= :olderThan")
    List<Transaction> findPendingTopupsOlderThan(@Param("olderThan") Instant olderThan);
}
