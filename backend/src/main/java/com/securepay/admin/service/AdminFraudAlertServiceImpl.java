package com.securepay.admin.service;

import com.securepay.admin.api.AdminFraudAlertPageResponse;
import com.securepay.admin.api.AdminFraudAlertResponse;
import com.securepay.admin.api.AdminFraudDecisionRequest;
import com.securepay.audit.service.AuditService;
import com.securepay.common.event.KafkaTopicConstants;
import com.securepay.common.util.EmailMasker;
import com.securepay.fraud.domain.FraudAlert;
import com.securepay.fraud.domain.FraudAlertNotFoundException;
import com.securepay.fraud.domain.FraudAlertStatus;
import com.securepay.fraud.repo.FraudAlertRepository;
import com.securepay.identity.domain.UserProfile;
import com.securepay.identity.service.IdentityService;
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
import com.securepay.transfer.service.exception.AlertAlreadyDecidedException;
import com.securepay.wallet.domain.Transaction;
import com.securepay.wallet.domain.TransactionStatus;
import com.securepay.wallet.repo.TransactionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class AdminFraudAlertServiceImpl implements AdminFraudAlertService {

    private static final Logger log = LoggerFactory.getLogger(AdminFraudAlertServiceImpl.class);

    private final FraudAlertRepository fraudAlertRepository;
    private final TransactionRepository transactionRepository;
    private final SagaInstanceRepository sagaInstanceRepository;
    private final IdentityService identityService;
    private final LedgerService ledgerService;
    private final OutboxService outboxService;
    private final AuditService auditService;
    private final MerchantPaymentSagaHook merchantPaymentSagaHook;
    private final JsonMapper objectMapper;

    public AdminFraudAlertServiceImpl(
            FraudAlertRepository fraudAlertRepository,
            TransactionRepository transactionRepository,
            SagaInstanceRepository sagaInstanceRepository,
            IdentityService identityService,
            LedgerService ledgerService,
            OutboxService outboxService,
            AuditService auditService,
            MerchantPaymentSagaHook merchantPaymentSagaHook
    ) {
        this.fraudAlertRepository = fraudAlertRepository;
        this.transactionRepository = transactionRepository;
        this.sagaInstanceRepository = sagaInstanceRepository;
        this.identityService = identityService;
        this.ledgerService = ledgerService;
        this.outboxService = outboxService;
        this.auditService = auditService;
        this.merchantPaymentSagaHook = merchantPaymentSagaHook;
        this.objectMapper = JsonMapper.builder().build();
    }

    @Override
    @Transactional(readOnly = true)
    public AdminFraudAlertPageResponse getFraudAlerts(FraudAlertStatus status, Pageable pageable) {
        Page<FraudAlert> page = (status == null)
                ? fraudAlertRepository.findAllByOrderByCreatedAtDesc(pageable)
                : fraudAlertRepository.findByStatusOrderByCreatedAtDesc(status, pageable);

        List<AdminFraudAlertResponse> items = page.getContent().stream()
                .map(this::mapToResponse)
                .toList();

        return new AdminFraudAlertPageResponse(
                items,
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages()
        );
    }

    @Override
    @Transactional(readOnly = true)
    public AdminFraudAlertResponse getFraudAlert(UUID alertId) {
        FraudAlert alert = fraudAlertRepository.findById(alertId)
                .orElseThrow(() -> new FraudAlertNotFoundException("Fraud alert not found: " + alertId));

        return mapToResponse(alert);
    }

    @Override
    @Transactional
    public AdminFraudAlertResponse approveAlert(
            UUID adminUserId,
            UUID alertId,
            AdminFraudDecisionRequest request,
            String clientIp,
            String userAgent
    ) {
        FraudAlert alert = fraudAlertRepository.findByIdForUpdate(alertId)
                .orElseThrow(() -> new FraudAlertNotFoundException("Fraud alert not found: " + alertId));

        if (alert.getStatus() != FraudAlertStatus.OPEN) {
            throw new AlertAlreadyDecidedException("Alert has already been decided with status: " + alert.getStatus());
        }

        Transaction tx = transactionRepository.findByIdForUpdate(alert.getTransactionId())
                .orElseThrow(() -> new IllegalStateException("Transaction not found for alert: " + alertId));

        SagaInstance saga = sagaInstanceRepository.findByTransactionIdForUpdate(alert.getTransactionId())
                .orElseThrow(() -> new IllegalStateException("SagaInstance not found for alert: " + alertId));

        long amountMinor = tx.getAmountMinor();
        UUID recipientUserId = tx.getCounterpartyUserId();

        // DEBIT TRANSFER_HOLD, CREDIT recipient wallet
        LedgerAccount holdAccount = ledgerService.getSystemAccount("TRANSFER_HOLD");
        LedgerAccount recipientWallet = ledgerService.getOrCreateWalletAccount(recipientUserId);

        List<JournalEntryRequest> entries = List.of(
                new JournalEntryRequest(holdAccount.getId(), EntryDirection.DEBIT, amountMinor),
                new JournalEntryRequest(recipientWallet.getId(), EntryDirection.CREDIT, amountMinor)
        );
        ledgerService.post(new JournalRequest(tx.getId(), "TRANSFER_APPROVED_ADMIN", entries));

        tx.transitionTo(TransactionStatus.SUCCESSFUL);
        transactionRepository.save(tx);

        saga.setState(SagaState.COMPLETED);
        merchantPaymentSagaHook.onTransactionCompleted(tx.getId());
        saga.setUpdatedAt(Instant.now());
        sagaInstanceRepository.save(saga);

        String note = (request != null && request.note() != null) ? request.note().trim() : null;
        alert.setStatus(FraudAlertStatus.APPROVED);
        alert.setDecidedBy(adminUserId);
        alert.setDecidedAt(Instant.now());
        alert.setDecisionNote(note);
        fraudAlertRepository.save(alert);

        // Outbox event
        UUID outboxEventId = UUID.randomUUID();
        Instant now = Instant.now();
        String outboxPayload = String.format(
                "{\"eventId\":\"%s\",\"eventType\":\"TRANSFER_COMPLETED\",\"schemaVersion\":1,\"aggregateId\":\"%s\",\"occurredAt\":\"%s\",\"payload\":{\"transactionId\":\"%s\",\"senderUserId\":\"%s\",\"recipientUserId\":\"%s\",\"amountMinor\":%d,\"occurredAt\":\"%s\",\"approvedBy\":\"%s\"}}",
                outboxEventId, tx.getId(), now, tx.getId(), tx.getUserId(), recipientUserId, amountMinor, now, adminUserId
        );
        outboxService.recordEvent(KafkaTopicConstants.TRANSFER_EVENTS, tx.getId().toString(), "TRANSFER_COMPLETED", outboxPayload);

        auditService.record(
                adminUserId.toString(),
                "TRANSFER_APPROVED_ADMIN",
                "FRAUD_ALERT",
                alert.getId().toString(),
                clientIp,
                userAgent,
                "Approved held transfer: " + tx.getId() + (note != null ? " (" + note + ")" : "")
        );

        return mapToResponse(alert, tx);
    }

    @Override
    @Transactional
    public AdminFraudAlertResponse rejectAlert(
            UUID adminUserId,
            UUID alertId,
            AdminFraudDecisionRequest request,
            String clientIp,
            String userAgent
    ) {
        FraudAlert alert = fraudAlertRepository.findByIdForUpdate(alertId)
                .orElseThrow(() -> new FraudAlertNotFoundException("Fraud alert not found: " + alertId));

        if (alert.getStatus() != FraudAlertStatus.OPEN) {
            throw new AlertAlreadyDecidedException("Alert has already been decided with status: " + alert.getStatus());
        }

        Transaction tx = transactionRepository.findByIdForUpdate(alert.getTransactionId())
                .orElseThrow(() -> new IllegalStateException("Transaction not found for alert: " + alertId));

        SagaInstance saga = sagaInstanceRepository.findByTransactionIdForUpdate(alert.getTransactionId())
                .orElseThrow(() -> new IllegalStateException("SagaInstance not found for alert: " + alertId));

        long amountMinor = tx.getAmountMinor();
        UUID senderUserId = tx.getUserId();

        // DEBIT TRANSFER_HOLD, CREDIT sender wallet (reversal refund)
        LedgerAccount holdAccount = ledgerService.getSystemAccount("TRANSFER_HOLD");
        LedgerAccount senderWallet = ledgerService.getWalletAccount(senderUserId);

        List<JournalEntryRequest> entries = List.of(
                new JournalEntryRequest(holdAccount.getId(), EntryDirection.DEBIT, amountMinor),
                new JournalEntryRequest(senderWallet.getId(), EntryDirection.CREDIT, amountMinor)
        );
        ledgerService.post(new JournalRequest(tx.getId(), "TRANSFER_REVERSED_ADMIN", entries));

        tx.transitionTo(TransactionStatus.REVERSED);
        transactionRepository.save(tx);

        saga.setState(SagaState.REVERSED);
        merchantPaymentSagaHook.onTransactionReversed(tx.getId());
        saga.setUpdatedAt(Instant.now());
        sagaInstanceRepository.save(saga);

        String note = (request != null && request.note() != null) ? request.note().trim() : null;
        alert.setStatus(FraudAlertStatus.REJECTED);
        alert.setDecidedBy(adminUserId);
        alert.setDecidedAt(Instant.now());
        alert.setDecisionNote(note);
        fraudAlertRepository.save(alert);

        // Outbox event
        UUID outboxEventId = UUID.randomUUID();
        Instant now = Instant.now();
        String outboxPayload = String.format(
                "{\"eventId\":\"%s\",\"eventType\":\"TRANSFER_REVERSED\",\"schemaVersion\":1,\"aggregateId\":\"%s\",\"occurredAt\":\"%s\",\"payload\":{\"transactionId\":\"%s\",\"senderUserId\":\"%s\",\"recipientUserId\":\"%s\",\"amountMinor\":%d,\"occurredAt\":\"%s\",\"rejectedBy\":\"%s\"}}",
                outboxEventId, tx.getId(), now, tx.getId(), senderUserId, tx.getCounterpartyUserId(), amountMinor, now, adminUserId
        );
        outboxService.recordEvent(KafkaTopicConstants.TRANSFER_EVENTS, tx.getId().toString(), "TRANSFER_REVERSED", outboxPayload);

        auditService.record(
                adminUserId.toString(),
                "TRANSFER_REJECTED_ADMIN",
                "FRAUD_ALERT",
                alert.getId().toString(),
                clientIp,
                userAgent,
                "Rejected held transfer: " + tx.getId() + (note != null ? " (" + note + ")" : "")
        );

        return mapToResponse(alert, tx);
    }

    private AdminFraudAlertResponse mapToResponse(FraudAlert alert) {
        Transaction tx = transactionRepository.findById(alert.getTransactionId())
                .orElse(null);
        return mapToResponse(alert, tx);
    }

    private AdminFraudAlertResponse mapToResponse(FraudAlert alert, Transaction tx) {
        long amountMinor = tx != null ? tx.getAmountMinor() : 0L;
        String currency = tx != null ? tx.getCurrency() : "INR";
        UUID senderUserId = tx != null ? tx.getUserId() : null;
        UUID recipientUserId = tx != null ? tx.getCounterpartyUserId() : null;

        String senderName = "Unknown Sender";
        String senderEmailMasked = "";
        if (senderUserId != null) {
            Optional<UserProfile> senderOpt = identityService.findById(senderUserId);
            if (senderOpt.isPresent()) {
                senderName = senderOpt.get().getFullName();
                senderEmailMasked = EmailMasker.mask(senderOpt.get().getEmail());
            }
        }

        String recipientName = "Unknown Recipient";
        String recipientEmailMasked = "";
        if (recipientUserId != null) {
            Optional<UserProfile> recipientOpt = identityService.findById(recipientUserId);
            if (recipientOpt.isPresent()) {
                recipientName = recipientOpt.get().getFullName();
                recipientEmailMasked = EmailMasker.mask(recipientOpt.get().getEmail());
            }
        }

        Object parsedRules;
        try {
            parsedRules = objectMapper.readTree(alert.getTriggeredRules());
        } catch (Exception e) {
            parsedRules = alert.getTriggeredRules();
        }

        return new AdminFraudAlertResponse(
                alert.getId(),
                alert.getTransactionId(),
                amountMinor,
                currency,
                senderUserId,
                senderName,
                senderEmailMasked,
                recipientUserId,
                recipientName,
                recipientEmailMasked,
                alert.getRiskScore(),
                alert.getSeverity(),
                parsedRules,
                alert.getStatus(),
                alert.getDecidedBy(),
                alert.getDecidedAt(),
                alert.getDecisionNote(),
                alert.getCreatedAt()
        );
    }
}
