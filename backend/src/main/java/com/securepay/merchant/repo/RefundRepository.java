package com.securepay.merchant.repo;

import com.securepay.merchant.domain.Refund;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface RefundRepository extends JpaRepository<Refund, UUID> {

    List<Refund> findByOriginalTransactionIdOrderByCreatedAtDesc(UUID originalTransactionId);

    Page<Refund> findByMerchantUserIdOrderByCreatedAtDesc(UUID merchantUserId, Pageable pageable);

    @Query("SELECT COALESCE(SUM(r.amountMinor), 0) FROM Refund r WHERE r.originalTransactionId = :originalTransactionId AND r.status = com.securepay.merchant.domain.RefundStatus.COMPLETED")
    long sumCompletedRefundsByOriginalTransactionId(@Param("originalTransactionId") UUID originalTransactionId);

    @Query("SELECT COALESCE(SUM(r.amountMinor), 0) FROM Refund r WHERE r.merchantUserId = :merchantUserId AND r.status = com.securepay.merchant.domain.RefundStatus.COMPLETED")
    long sumCompletedRefundsByMerchantUserId(@Param("merchantUserId") UUID merchantUserId);

    @Query("SELECT COALESCE(SUM(r.amountMinor), 0) FROM Refund r WHERE r.merchantUserId = :merchantUserId AND r.status = com.securepay.merchant.domain.RefundStatus.COMPLETED AND r.createdAt >= :start AND r.createdAt <= :end")
    long sumCompletedRefundsBetween(@Param("merchantUserId") UUID merchantUserId, @Param("start") Instant start, @Param("end") Instant end);
}
