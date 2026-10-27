package com.securepay.fraud.service;

import com.securepay.fraud.domain.FraudConfig;
import com.securepay.fraud.domain.FraudContext;
import com.securepay.wallet.repo.PaymentAttemptRepository;
import com.securepay.wallet.repo.TransactionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

@Service
public class FraudContextBuilder {

    private final TransactionRepository transactionRepository;
    private final PaymentAttemptRepository paymentAttemptRepository;

    public FraudContextBuilder(TransactionRepository transactionRepository, PaymentAttemptRepository paymentAttemptRepository) {
        this.transactionRepository = transactionRepository;
        this.paymentAttemptRepository = paymentAttemptRepository;
    }

    @Transactional(readOnly = true)
    public FraudContext buildContext(UUID senderUserId, UUID recipientUserId, long amountMinor, FraudConfig config) {
        Instant now = Instant.now();
        Instant past24h = now.minus(Duration.ofHours(24));
        Instant velocityStart = now.minus(Duration.ofMinutes(config.velocityWindowMinutes()));

        // Velocity: count transfers in window (including this one if already persisted)
        int velocityCount = (int) transactionRepository.countTransfersByUserIdSince(senderUserId, velocityStart);
        if (velocityCount == 0) {
            velocityCount = 1; // current transfer counts
        }

        // 24h aggregate non-failed transfers
        long aggregate24h = transactionRepository.sumNonFailedTransfersByUserIdSince(senderUserId, past24h);

        // Failed top-ups in 24h
        long failedAttempts = paymentAttemptRepository.countFailedAttemptsByUserIdSince(senderUserId, past24h);
        long failedTx = transactionRepository.countFailedTopupsByUserIdSince(senderUserId, past24h);
        int failedTopupsCount = (int) Math.max(failedAttempts, failedTx);

        // First transfer to this recipient?
        long priorTransfers = transactionRepository.countSuccessfulTransfersBetween(senderUserId, recipientUserId);
        boolean isFirst = (priorTransfers == 0);

        return new FraudContext(
                amountMinor,
                velocityCount,
                aggregate24h,
                failedTopupsCount,
                isFirst
        );
    }
}
