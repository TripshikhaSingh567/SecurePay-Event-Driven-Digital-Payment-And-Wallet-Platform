package com.securepay.wallet.repo;

import com.securepay.wallet.domain.PaymentAttempt;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.UUID;

public interface PaymentAttemptRepository extends JpaRepository<PaymentAttempt, UUID> {

    @Query("SELECT COUNT(p) FROM PaymentAttempt p WHERE p.userId = :userId AND p.outcome <> 'SUCCESS' AND p.createdAt >= :since")
    long countFailedAttemptsByUserIdSince(@Param("userId") UUID userId, @Param("since") Instant since);
}
