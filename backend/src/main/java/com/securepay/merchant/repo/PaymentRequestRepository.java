package com.securepay.merchant.repo;

import com.securepay.merchant.domain.PaymentRequest;
import com.securepay.merchant.domain.PaymentRequestStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface PaymentRequestRepository extends JpaRepository<PaymentRequest, UUID> {

    Optional<PaymentRequest> findByIdAndMerchantUserId(UUID id, UUID merchantUserId);

    Optional<PaymentRequest> findByCode(String code);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM PaymentRequest p WHERE p.code = :code")
    Optional<PaymentRequest> findByCodeForUpdate(@Param("code") String code);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM PaymentRequest p WHERE p.id = :id AND p.merchantUserId = :merchantUserId")
    Optional<PaymentRequest> findByIdAndMerchantUserIdForUpdate(@Param("id") UUID id, @Param("merchantUserId") UUID merchantUserId);

    Optional<PaymentRequest> findByActiveTransactionId(UUID activeTransactionId);

    Optional<PaymentRequest> findByPaidTransactionId(UUID paidTransactionId);

    boolean existsByCode(String code);

    Page<PaymentRequest> findByMerchantUserId(UUID merchantUserId, Pageable pageable);

    Page<PaymentRequest> findByMerchantUserIdAndStatus(UUID merchantUserId, PaymentRequestStatus status, Pageable pageable);

    @Query("SELECT COUNT(p) FROM PaymentRequest p WHERE p.merchantUserId = :merchantUserId AND p.status IN (com.securepay.merchant.domain.PaymentRequestStatus.OPEN, com.securepay.merchant.domain.PaymentRequestStatus.PROCESSING)")
    long countPendingOrProcessingByMerchantUserId(@Param("merchantUserId") UUID merchantUserId);

    @Modifying
    @Query("UPDATE PaymentRequest p SET p.status = com.securepay.merchant.domain.PaymentRequestStatus.EXPIRED, p.updatedAt = :now WHERE p.status = com.securepay.merchant.domain.PaymentRequestStatus.OPEN AND p.expiresAt <= :now")
    int expireOpenRequestsOlderThan(@Param("now") Instant now);
}
