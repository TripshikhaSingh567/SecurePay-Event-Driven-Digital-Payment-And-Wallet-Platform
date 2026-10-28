package com.securepay.fraud.repo;

import com.securepay.fraud.domain.FraudAlert;
import com.securepay.fraud.domain.FraudAlertStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface FraudAlertRepository extends JpaRepository<FraudAlert, UUID> {

    Optional<FraudAlert> findByTransactionId(UUID transactionId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT a FROM FraudAlert a WHERE a.id = :id")
    Optional<FraudAlert> findByIdForUpdate(@Param("id") UUID id);

    Page<FraudAlert> findByStatusOrderByCreatedAtDesc(FraudAlertStatus status, Pageable pageable);

    Page<FraudAlert> findAllByOrderByCreatedAtDesc(Pageable pageable);

    long countByStatus(FraudAlertStatus status);

    @Query("SELECT MAX(a.createdAt) FROM FraudAlert a")
    Optional<Instant> findMaxCreatedAt();

    @Query("SELECT COUNT(a) FROM FraudAlert a, Transaction t " +
           "WHERE a.transactionId = t.id AND (t.userId = :userId OR t.counterpartyUserId = :userId) AND a.status = :status")
    long countByUserIdAndStatus(@Param("userId") UUID userId, @Param("status") FraudAlertStatus status);
}
