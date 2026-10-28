package com.securepay.fraud.service;

import com.securepay.audit.service.AuditService;
import com.securepay.common.appconfig.ConfigService;
import com.securepay.common.consumer.ProcessedEvent;
import com.securepay.common.consumer.ProcessedEventRepository;
import com.securepay.common.event.KafkaTopicConstants;
import com.securepay.fraud.domain.FraudAlert;
import com.securepay.fraud.domain.FraudAlertStatus;
import com.securepay.fraud.domain.FraudConfig;
import com.securepay.fraud.domain.FraudContext;
import com.securepay.fraud.domain.FraudEngine;
import com.securepay.fraud.domain.FraudEvaluationResult;
import com.securepay.fraud.repo.FraudAlertRepository;
import com.securepay.ledger.domain.EntryDirection;
import com.securepay.ledger.domain.LedgerAccount;
import com.securepay.ledger.service.JournalEntryRequest;
import com.securepay.ledger.service.JournalRequest;
import com.securepay.ledger.service.LedgerService;
import com.securepay.merchant.service.MerchantPaymentSagaHook;
import com.securepay.outbox.service.OutboxService;
import com.securepay.transfer.saga.SagaInstance;
import com.securepay.transfer.saga.SagaInstanceRepository;
import com.securepay.transfer.saga.SagaState;
import com.securepay.wallet.domain.Transaction;
import com.securepay.wallet.domain.TransactionStatus;
import com.securepay.wallet.repo.TransactionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class TransferFraudConsumer {

    private static final Logger log = LoggerFactory.getLogger(TransferFraudConsumer.class);
    private static final String CONSUMER_NAME = "securepay-fraud";
    private static volatile Instant lastFraudEvaluationTimestamp;

    private final ProcessedEventRepository processedEventRepository;
    private final SagaInstanceRepository sagaInstanceRepository;
    private final TransactionRepository transactionRepository;
    private final FraudAlertRepository fraudAlertRepository;
    private final FraudContextBuilder fraudContextBuilder;
    private final LedgerService ledgerService;
    private final OutboxService outboxService;
    private final AuditService auditService;
    private final ConfigService configService;
    private final MerchantPaymentSagaHook merchantPaymentSagaHook;
    private final JsonMapper objectMapper;

    public TransferFraudConsumer(
            ProcessedEventRepository processedEventRepository,
            SagaInstanceRepository sagaInstanceRepository,
            TransactionRepository transactionRepository,
            FraudAlertRepository fraudAlertRepository,
            FraudContextBuilder fraudContextBuilder,
            LedgerService ledgerService,
            OutboxService outboxService,
            AuditService auditService,
            ConfigService configService,
            MerchantPaymentSagaHook merchantPaymentSagaHook
    ) {
        this.processedEventRepository = processedEventRepository;
        this.sagaInstanceRepository = sagaInstanceRepository;
        this.transactionRepository = transactionRepository;
        this.fraudAlertRepository = fraudAlertRepository;
        this.fraudContextBuilder = fraudContextBuilder;
        this.ledgerService = ledgerService;
        this.outboxService = outboxService;
        this.auditService = auditService;
        this.configService = configService;
        this.merchantPaymentSagaHook = merchantPaymentSagaHook;
        this.objectMapper = JsonMapper.builder().build();
    }

    public static Instant getLastFraudEvaluationTimestamp() {
        return lastFraudEvaluationTimestamp;
    }

    @KafkaListener(topics = KafkaTopicConstants.TRANSFER_EVENTS, groupId = CONSUMER_NAME)
    @Transactional
    public void onTransferEvent(String message) {
        if (message == null || message.isBlank()) {
            return;
        }

        JsonNode root;
        try {
            root = objectMapper.readTree(message);
        } catch (Exception e) {
            log.error("Failed to parse Kafka message: {}", e.getMessage());
            return;
        }

        String eventId = root.path("eventId").asString();
        String eventType = root.path("eventType").asString();

        if (!"TRANSFER_REQUESTED".equals(eventType)) {
            // Other events (TRANSFER_COMPLETED, TRANSFER_HELD, etc.) are ignored by fraud consumer
            return;
        }

        // Deduplication
        if (eventId != null && !eventId.isBlank() && processedEventRepository.existsByEventIdAndConsumer(eventId, CONSUMER_NAME)) {
            log.debug("Event {} already processed by {}", eventId, CONSUMER_NAME);
            return;
        }

        JsonNode payload = root.path("payload");
        UUID transactionId = UUID.fromString(payload.path("transactionId").asString());
        UUID senderUserId = UUID.fromString(payload.path("senderUserId").asString());
        UUID recipientUserId = UUID.fromString(payload.path("recipientUserId").asString());
        long amountMinor = payload.path("amountMinor").asLong();

        // Lock SagaInstance
        Optional<SagaInstance> sagaOpt = sagaInstanceRepository.findByTransactionIdForUpdate(transactionId);
        if (sagaOpt.isEmpty()) {
            log.warn("SagaInstance not found for transaction: {}", transactionId);
            return;
        }

        SagaInstance saga = sagaOpt.get();
        if (saga.getState() != SagaState.RISK_PENDING) {
            log.warn("SagaInstance {} not in RISK_PENDING state (current: {}). Skipping.", saga.getId(), saga.getState());
            if (eventId != null && !eventId.isBlank()) {
                processedEventRepository.save(new ProcessedEvent(eventId, CONSUMER_NAME));
            }
            return;
        }

        // Lock Transaction
        Optional<Transaction> txOpt = transactionRepository.findByIdForUpdate(transactionId);
        if (txOpt.isEmpty()) {
            log.error("Transaction not found for transactionId: {}", transactionId);
            return;
        }
        Transaction tx = txOpt.get();

        // Build FraudConfig from database configuration
        FraudConfig config = new FraudConfig(
                configService.getLong("fraud.amount_threshold_minor", 2500000L),
                configService.getInt("fraud.velocity_count", 5),
                configService.getInt("fraud.velocity_window_minutes", 10),
                configService.getLong("fraud.aggregate_limit_minor", 5000000L),
                configService.getInt("fraud.failed_topups_threshold", 3),
                configService.getInt("fraud.hold_score_threshold", 50)
        );

        // Build context and evaluate
        FraudContext context = fraudContextBuilder.buildContext(senderUserId, recipientUserId, amountMinor, config);
        FraudEvaluationResult result = FraudEngine.evaluate(context, config);
        lastFraudEvaluationTimestamp = Instant.now();

        if (!result.isHeld()) {
            // LOW RISK: Complete transfer
            LedgerAccount holdAccount = ledgerService.getSystemAccount("TRANSFER_HOLD");
            LedgerAccount recipientWallet = ledgerService.getOrCreateWalletAccount(recipientUserId);

            List<JournalEntryRequest> entries = List.of(
                    new JournalEntryRequest(holdAccount.getId(), EntryDirection.DEBIT, amountMinor),
                    new JournalEntryRequest(recipientWallet.getId(), EntryDirection.CREDIT, amountMinor)
            );
            ledgerService.post(new JournalRequest(transactionId, "TRANSFER_COMPLETE", entries));

            tx.transitionTo(TransactionStatus.SUCCESSFUL);
            transactionRepository.save(tx);

            saga.setState(SagaState.COMPLETED);
            merchantPaymentSagaHook.onTransactionCompleted(transactionId);
            saga.setUpdatedAt(Instant.now());
            sagaInstanceRepository.save(saga);

            // Outbox event
            UUID outboxEventId = UUID.randomUUID();
            Instant now = Instant.now();
            String outboxPayload = String.format(
                    "{\"eventId\":\"%s\",\"eventType\":\"TRANSFER_COMPLETED\",\"schemaVersion\":1,\"aggregateId\":\"%s\",\"occurredAt\":\"%s\",\"payload\":{\"transactionId\":\"%s\",\"senderUserId\":\"%s\",\"recipientUserId\":\"%s\",\"amountMinor\":%d,\"occurredAt\":\"%s\"}}",
                    outboxEventId, transactionId, now, transactionId, senderUserId, recipientUserId, amountMinor, now
            );
            outboxService.recordEvent(KafkaTopicConstants.TRANSFER_EVENTS, transactionId.toString(), "TRANSFER_COMPLETED", outboxPayload);

            auditService.record(
                    senderUserId.toString(),
                    "TRANSFER_APPROVED_AUTOMATIC",
                    "TRANSACTION",
                    transactionId.toString(),
                    "127.0.0.1",
                    "SecurePay-FraudEngine",
                    "Risk score: " + result.riskScore()
            );
        } else {
            // HELD FOR REVIEW
            String triggeredRulesJson;
            try {
                triggeredRulesJson = objectMapper.writeValueAsString(result.triggeredRules());
            } catch (Exception e) {
                triggeredRulesJson = "[]";
            }

            UUID alertId = UUID.randomUUID();
            FraudAlert alert = new FraudAlert(
                    alertId,
                    transactionId,
                    result.riskScore(),
                    result.severity(),
                    triggeredRulesJson,
                    FraudAlertStatus.OPEN
            );
            fraudAlertRepository.save(alert);

            tx.transitionTo(TransactionStatus.HELD);
            transactionRepository.save(tx);

            saga.setState(SagaState.HELD_FOR_REVIEW);
            saga.setUpdatedAt(Instant.now());
            sagaInstanceRepository.save(saga);

            // Outbox event
            UUID outboxEventId = UUID.randomUUID();
            Instant now = Instant.now();
            String outboxPayload = String.format(
                    "{\"eventId\":\"%s\",\"eventType\":\"TRANSFER_HELD\",\"schemaVersion\":1,\"aggregateId\":\"%s\",\"occurredAt\":\"%s\",\"payload\":{\"transactionId\":\"%s\",\"alertId\":\"%s\",\"riskScore\":%d,\"severity\":\"%s\",\"triggeredRules\":%s}}",
                    outboxEventId, transactionId, now, transactionId, alertId, result.riskScore(), result.severity().name(), triggeredRulesJson
            );
            outboxService.recordEvent(KafkaTopicConstants.TRANSFER_EVENTS, transactionId.toString(), "TRANSFER_HELD", outboxPayload);

            auditService.record(
                    senderUserId.toString(),
                    "TRANSFER_HELD_FOR_REVIEW",
                    "TRANSACTION",
                    transactionId.toString(),
                    "127.0.0.1",
                    "SecurePay-FraudEngine",
                    "Risk score: " + result.riskScore() + ", severity: " + result.severity()
            );
        }

        // Mark processed
        if (eventId != null && !eventId.isBlank()) {
            processedEventRepository.save(new ProcessedEvent(eventId, CONSUMER_NAME));
        }
    }
}
