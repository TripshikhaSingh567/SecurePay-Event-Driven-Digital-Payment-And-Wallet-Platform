package com.securepay.transfer.service;

import com.securepay.audit.service.AuditService;
import com.securepay.common.appconfig.ConfigService;
import com.securepay.common.event.KafkaTopicConstants;
import com.securepay.common.idempotency.IdempotencyRecord;
import com.securepay.common.idempotency.IdempotencyService;
import com.securepay.ledger.domain.EntryDirection;
import com.securepay.ledger.domain.LedgerAccount;
import com.securepay.ledger.service.JournalEntryRequest;
import com.securepay.ledger.service.JournalRequest;
import com.securepay.ledger.service.LedgerService;
import com.securepay.outbox.service.OutboxService;
import com.securepay.transfer.api.CreateTransferRequest;
import com.securepay.transfer.api.TransferInitResponse;
import com.securepay.transfer.beneficiary.domain.Beneficiary;
import com.securepay.transfer.beneficiary.domain.BeneficiaryStatus;
import com.securepay.transfer.beneficiary.repo.BeneficiaryRepository;
import com.securepay.transfer.saga.SagaInstance;
import com.securepay.transfer.saga.SagaInstanceRepository;
import com.securepay.transfer.saga.SagaState;
import com.securepay.transfer.service.exception.BeneficiaryBlockedException;
import com.securepay.transfer.service.exception.BeneficiaryNotFoundException;
import com.securepay.transfer.service.exception.DailyLimitExceededException;
import com.securepay.transfer.service.exception.InvalidAmountException;
import com.securepay.wallet.domain.Transaction;
import com.securepay.wallet.domain.TransactionStatus;
import com.securepay.wallet.domain.TransactionType;
import com.securepay.wallet.repo.TransactionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class TransferServiceImpl implements TransferService {

    private static final Logger log = LoggerFactory.getLogger(TransferServiceImpl.class);

    private final BeneficiaryRepository beneficiaryRepository;
    private final TransactionRepository transactionRepository;
    private final SagaInstanceRepository sagaInstanceRepository;
    private final LedgerService ledgerService;
    private final OutboxService outboxService;
    private final AuditService auditService;
    private final IdempotencyService idempotencyService;
    private final ConfigService configService;
    private final JsonMapper objectMapper;

    public TransferServiceImpl(
            BeneficiaryRepository beneficiaryRepository,
            TransactionRepository transactionRepository,
            SagaInstanceRepository sagaInstanceRepository,
            LedgerService ledgerService,
            OutboxService outboxService,
            AuditService auditService,
            IdempotencyService idempotencyService,
            ConfigService configService
    ) {
        this.beneficiaryRepository = beneficiaryRepository;
        this.transactionRepository = transactionRepository;
        this.sagaInstanceRepository = sagaInstanceRepository;
        this.ledgerService = ledgerService;
        this.outboxService = outboxService;
        this.auditService = auditService;
        this.idempotencyService = idempotencyService;
        this.configService = configService;
        this.objectMapper = JsonMapper.builder().build();
    }

    @Override
    @Transactional
    public TransferInitResponse initiateTransfer(
            UUID senderUserId,
            String idempotencyKey,
            CreateTransferRequest request,
            String clientIp,
            String userAgent
    ) {
        if (request == null || request.beneficiaryId() == null) {
            throw new IllegalArgumentException("Transfer request and beneficiaryId must not be null");
        }

        long amountMinor = request.amountMinor() != null ? request.amountMinor() : 0L;
        long minAmount = configService.getLong("transfer.min_amount_minor", 100L);
        long maxAmount = configService.getLong("transfer.max_amount_minor", 5000000L);

        if (amountMinor < minAmount || amountMinor > maxAmount) {
            throw new InvalidAmountException(
                    "Transfer amount " + amountMinor + " minor units is out of bounds (" + minAmount + " to " + maxAmount + ")"
            );
        }

        // Beneficiary validation
        Beneficiary beneficiary = beneficiaryRepository.findByIdAndOwnerUserId(request.beneficiaryId(), senderUserId)
                .orElseThrow(() -> new BeneficiaryNotFoundException("Beneficiary not found: " + request.beneficiaryId()));

        if (beneficiary.getStatus() != BeneficiaryStatus.ACTIVE) {
            throw new BeneficiaryBlockedException("Beneficiary is blocked");
        }

        // Daily limit validation since midnight Kolkata
        long dailyLimit = configService.getLong("transfer.daily_limit_minor", 10000000L);
        Instant midnightKolkata = ZonedDateTime.now(ZoneId.of("Asia/Kolkata"))
                .toLocalDate()
                .atStartOfDay(ZoneId.of("Asia/Kolkata"))
                .toInstant();

        long dailyTotal = transactionRepository.sumNonFailedTransfersByUserIdSince(senderUserId, midnightKolkata);
        if (dailyTotal + amountMinor > dailyLimit) {
            throw new DailyLimitExceededException(
                    "Transfer would exceed daily limit of " + dailyLimit + " minor units (current total: " + dailyTotal + ")"
            );
        }

        // Idempotency check
        String payloadJson = String.format("{\"beneficiaryId\":\"%s\",\"amountMinor\":%d}", request.beneficiaryId(), amountMinor);
        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            Optional<IdempotencyRecord> existing = idempotencyService.check(senderUserId.toString(), idempotencyKey, payloadJson);
            if (existing.isPresent()) {
                try {
                    return objectMapper.readValue(existing.get().getResponseBody(), TransferInitResponse.class);
                } catch (Exception e) {
                    log.error("Failed to deserialize cached idempotency response: {}", e.getMessage());
                }
            }
        }

        // 1. Transaction row (PENDING)
        UUID transactionId = UUID.randomUUID();
        String note = (request.note() != null && !request.note().isBlank()) ? request.note().trim() : ("Transfer to " + beneficiary.getBeneficiaryUserId());
        Transaction tx = new Transaction(
                transactionId,
                TransactionType.TRANSFER,
                TransactionStatus.PENDING,
                senderUserId,
                beneficiary.getBeneficiaryUserId(),
                amountMinor,
                "INR",
                note
        );
        transactionRepository.save(tx);

        // 2. Saga instance row (RISK_PENDING)
        SagaInstance saga = new SagaInstance(
                UUID.randomUUID(),
                transactionId,
                SagaState.RISK_PENDING
        );
        saga.setRiskRequestedAt(Instant.now());
        sagaInstanceRepository.save(saga);

        // 3. Double-entry ledger journal: DEBIT sender wallet, CREDIT TRANSFER_HOLD
        LedgerAccount senderWallet = ledgerService.getWalletAccount(senderUserId);
        LedgerAccount holdAccount = ledgerService.getSystemAccount("TRANSFER_HOLD");
        List<JournalEntryRequest> entries = List.of(
                new JournalEntryRequest(senderWallet.getId(), EntryDirection.DEBIT, amountMinor),
                new JournalEntryRequest(holdAccount.getId(), EntryDirection.CREDIT, amountMinor)
        );
        ledgerService.post(new JournalRequest(transactionId, "TRANSFER_HOLD", entries));

        // 4. Outbox event (TRANSFER_REQUESTED)
        UUID eventId = UUID.randomUUID();
        Instant now = Instant.now();
        String outboxPayload = String.format(
                "{\"eventId\":\"%s\",\"eventType\":\"TRANSFER_REQUESTED\",\"schemaVersion\":1,\"aggregateId\":\"%s\",\"occurredAt\":\"%s\",\"payload\":{\"transactionId\":\"%s\",\"senderUserId\":\"%s\",\"recipientUserId\":\"%s\",\"amountMinor\":%d,\"occurredAt\":\"%s\"}}",
                eventId,
                transactionId,
                now,
                transactionId,
                senderUserId,
                beneficiary.getBeneficiaryUserId(),
                amountMinor,
                now
        );
        outboxService.recordEvent(KafkaTopicConstants.TRANSFER_EVENTS, transactionId.toString(), "TRANSFER_REQUESTED", outboxPayload);

        // 5. Audit log
        auditService.record(
                senderUserId.toString(),
                "TRANSFER_INITIATED",
                "TRANSACTION",
                transactionId.toString(),
                clientIp,
                userAgent,
                "Initiated transfer of " + amountMinor + " minor units"
        );

        TransferInitResponse response = new TransferInitResponse(
                transactionId,
                TransactionStatus.PENDING,
                SagaState.RISK_PENDING,
                amountMinor,
                "INR"
        );

        // 6. Save idempotency record
        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            try {
                idempotencyService.record(
                        senderUserId.toString(),
                        idempotencyKey,
                        payloadJson,
                        202,
                        objectMapper.writeValueAsString(response)
                );
            } catch (Exception e) {
                log.warn("Failed to serialize idempotency response: {}", e.getMessage());
            }
        }

        return response;
    }
}
