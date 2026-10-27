package com.securepay.transfer.service;

import com.securepay.common.event.KafkaTopicConstants;
import com.securepay.outbox.service.OutboxService;
import com.securepay.transfer.saga.SagaInstance;
import com.securepay.transfer.saga.SagaInstanceRepository;
import com.securepay.transfer.saga.SagaState;
import com.securepay.wallet.domain.Transaction;
import com.securepay.wallet.repo.TransactionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class TransferSagaRecoveryService {

    private static final Logger log = LoggerFactory.getLogger(TransferSagaRecoveryService.class);

    private final SagaInstanceRepository sagaInstanceRepository;
    private final TransactionRepository transactionRepository;
    private final OutboxService outboxService;

    public TransferSagaRecoveryService(
            SagaInstanceRepository sagaInstanceRepository,
            TransactionRepository transactionRepository,
            OutboxService outboxService
    ) {
        this.sagaInstanceRepository = sagaInstanceRepository;
        this.transactionRepository = transactionRepository;
        this.outboxService = outboxService;
    }

    @Scheduled(fixedDelayString = "${securepay.transfer.recovery.interval-ms:60000}")
    @Transactional
    public void recoverStuckSagas() {
        Instant cutoff = Instant.now().minus(Duration.ofMinutes(2));
        List<SagaInstance> stuckSagas = sagaInstanceRepository.findByStateAndRiskRequestedAtBefore(SagaState.RISK_PENDING, cutoff);

        if (stuckSagas.isEmpty()) {
            return;
        }

        log.warn("Found {} stuck transfer saga instances in RISK_PENDING state older than 2 minutes", stuckSagas.size());

        for (SagaInstance saga : stuckSagas) {
            Optional<Transaction> txOpt = transactionRepository.findById(saga.getTransactionId());
            if (txOpt.isEmpty()) {
                log.error("Transaction not found for stuck saga: {}", saga.getId());
                continue;
            }

            Transaction tx = txOpt.get();
            UUID eventId = UUID.randomUUID();
            Instant now = Instant.now();

            String outboxPayload = String.format(
                    "{\"eventId\":\"%s\",\"eventType\":\"TRANSFER_REQUESTED\",\"schemaVersion\":1,\"aggregateId\":\"%s\",\"occurredAt\":\"%s\",\"payload\":{\"transactionId\":\"%s\",\"senderUserId\":\"%s\",\"recipientUserId\":\"%s\",\"amountMinor\":%d,\"occurredAt\":\"%s\"}}",
                    eventId,
                    tx.getId(),
                    now,
                    tx.getId(),
                    tx.getUserId(),
                    tx.getCounterpartyUserId(),
                    tx.getAmountMinor(),
                    now
            );

            outboxService.recordEvent(KafkaTopicConstants.TRANSFER_EVENTS, tx.getId().toString(), "TRANSFER_REQUESTED", outboxPayload);
            saga.setRiskRequestedAt(now);
            saga.setUpdatedAt(now);
            sagaInstanceRepository.save(saga);

            log.info("Republished TRANSFER_REQUESTED outbox event for stuck saga id={} txId={}", saga.getId(), tx.getId());
        }
    }
}
