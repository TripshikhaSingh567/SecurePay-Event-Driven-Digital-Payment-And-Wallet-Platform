package com.securepay.wallet.repo;

import com.securepay.wallet.domain.Transaction;
import com.securepay.wallet.domain.TransactionStatus;
import com.securepay.wallet.domain.TransactionType;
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

    @Query("SELECT t FROM Transaction t " +
           "WHERE t.userId = :userId OR (t.counterpartyUserId = :userId AND t.type = com.securepay.wallet.domain.TransactionType.TRANSFER AND t.status = com.securepay.wallet.domain.TransactionStatus.SUCCESSFUL) " +
           "ORDER BY t.createdAt DESC")
    Page<Transaction> findVisibleTransactionsByUserId(@Param("userId") UUID userId, Pageable pageable);

    @Query("SELECT t FROM Transaction t " +
           "WHERE t.id = :id AND (t.userId = :userId OR (t.counterpartyUserId = :userId AND t.type = com.securepay.wallet.domain.TransactionType.TRANSFER AND t.status = com.securepay.wallet.domain.TransactionStatus.SUCCESSFUL))")
    Optional<Transaction> findVisibleTransactionByIdAndUserId(@Param("id") UUID id, @Param("userId") UUID userId);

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

    // Transfer daily limits: aggregate query over caller's non-failed transfers since midnight Kolkata
    @Query("SELECT COALESCE(SUM(t.amountMinor), 0) FROM Transaction t " +
           "WHERE t.userId = :userId AND t.type = com.securepay.wallet.domain.TransactionType.TRANSFER " +
           "AND t.status <> com.securepay.wallet.domain.TransactionStatus.FAILED AND t.createdAt >= :since")
    long sumNonFailedTransfersByUserIdSince(@Param("userId") UUID userId, @Param("since") Instant since);

    // Fraud rule R2: count sender transfers in velocity window
    @Query("SELECT COUNT(t) FROM Transaction t " +
           "WHERE t.userId = :userId AND t.type = com.securepay.wallet.domain.TransactionType.TRANSFER " +
           "AND t.createdAt >= :since")
    long countTransfersByUserIdSince(@Param("userId") UUID userId, @Param("since") Instant since);

    // Fraud rule R4: count failed top-up attempts/transactions
    @Query("SELECT COUNT(t) FROM Transaction t " +
           "WHERE t.userId = :userId AND t.type = com.securepay.wallet.domain.TransactionType.TOPUP " +
           "AND t.status = com.securepay.wallet.domain.TransactionStatus.FAILED AND t.createdAt >= :since")
    long countFailedTopupsByUserIdSince(@Param("userId") UUID userId, @Param("since") Instant since);

    // Fraud rule R5: previous successful transfers to recipient
    @Query("SELECT COUNT(t) FROM Transaction t " +
           "WHERE t.userId = :senderUserId AND t.counterpartyUserId = :recipientUserId " +
           "AND t.type = com.securepay.wallet.domain.TransactionType.TRANSFER " +
           "AND t.status = com.securepay.wallet.domain.TransactionStatus.SUCCESSFUL")
    long countSuccessfulTransfersBetween(@Param("senderUserId") UUID senderUserId, @Param("recipientUserId") UUID recipientUserId);
}
