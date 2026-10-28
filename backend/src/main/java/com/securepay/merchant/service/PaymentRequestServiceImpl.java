package com.securepay.merchant.service;

import com.securepay.audit.service.AuditService;
import com.securepay.common.appconfig.ConfigService;
import com.securepay.common.event.KafkaTopicConstants;
import com.securepay.common.idempotency.IdempotencyRecord;
import com.securepay.common.idempotency.IdempotencyService;
import com.securepay.identity.domain.UserProfile;
import com.securepay.identity.service.IdentityService;
import com.securepay.ledger.domain.EntryDirection;
import com.securepay.ledger.domain.LedgerAccount;
import com.securepay.ledger.service.JournalEntryRequest;
import com.securepay.ledger.service.JournalRequest;
import com.securepay.ledger.service.LedgerService;
import com.securepay.merchant.api.dto.*;
import com.securepay.merchant.domain.PaymentRequest;
import com.securepay.merchant.domain.PaymentRequestStatus;
import com.securepay.merchant.repo.PaymentRequestRepository;
import com.securepay.merchant.service.exception.PaymentRequestExpiredException;
import com.securepay.merchant.service.exception.PaymentRequestNotFoundException;
import com.securepay.merchant.service.exception.PaymentRequestNotPayableException;
import com.securepay.outbox.service.OutboxService;
import com.securepay.transfer.saga.SagaInstance;
import com.securepay.transfer.saga.SagaInstanceRepository;
import com.securepay.transfer.saga.SagaState;
import com.securepay.transfer.service.exception.DailyLimitExceededException;
import com.securepay.transfer.service.exception.InvalidAmountException;
import com.securepay.wallet.domain.Transaction;
import com.securepay.wallet.domain.TransactionStatus;
import com.securepay.wallet.domain.TransactionType;
import com.securepay.wallet.repo.TransactionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class PaymentRequestServiceImpl implements PaymentRequestService {

    private static final Logger log = LoggerFactory.getLogger(PaymentRequestServiceImpl.class);

    private final PaymentRequestRepository paymentRequestRepository;
    private final TransactionRepository transactionRepository;
    private final SagaInstanceRepository sagaInstanceRepository;
    private final LedgerService ledgerService;
    private final OutboxService outboxService;
    private final AuditService auditService;
    private final IdempotencyService idempotencyService;
    private final ConfigService configService;
    private final IdentityService identityService;
    private final PaymentRequestRateLimiter rateLimiter;
    private final JsonMapper objectMapper;

    public PaymentRequestServiceImpl(
            PaymentRequestRepository paymentRequestRepository,
            TransactionRepository transactionRepository,
            SagaInstanceRepository sagaInstanceRepository,
            LedgerService ledgerService,
            OutboxService outboxService,
            AuditService auditService,
            IdempotencyService idempotencyService,
            ConfigService configService,
            IdentityService identityService,
            PaymentRequestRateLimiter rateLimiter
    ) {
        this.paymentRequestRepository = paymentRequestRepository;
        this.transactionRepository = transactionRepository;
        this.sagaInstanceRepository = sagaInstanceRepository;
        this.ledgerService = ledgerService;
        this.outboxService = outboxService;
        this.auditService = auditService;
        this.idempotencyService = idempotencyService;
        this.configService = configService;
        this.identityService = identityService;
        this.rateLimiter = rateLimiter;
        this.objectMapper = JsonMapper.builder().build();
    }

    @Override
    @Transactional
    public PaymentRequestResponse createPaymentRequest(
            UUID merchantUserId,
            String idempotencyKey,
            CreatePaymentRequestDto request
    ) {
        long amountMinor = request.amountMinor();
        long minAmount = configService.getLong("transfer.min_amount_minor", 100L);
        long maxAmount = configService.getLong("transfer.max_amount_minor", 5000000L);

        if (amountMinor < minAmount || amountMinor > maxAmount) {
            throw new InvalidAmountException(
                    "Payment request amount " + amountMinor + " minor units is out of bounds (" + minAmount + " to " + maxAmount + ")"
            );
        }

        int expiresInMinutes = request.resolveExpiresInMinutes();

        // Idempotency check
        String payloadJson = String.format("{\"amountMinor\":%d,\"reference\":\"%s\",\"expiresInMinutes\":%d}",
                amountMinor, request.reference().trim(), expiresInMinutes);

        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            Optional<IdempotencyRecord> existing = idempotencyService.check(merchantUserId.toString(), idempotencyKey, payloadJson);
            if (existing.isPresent()) {
                try {
                    return objectMapper.readValue(existing.get().getResponseBody(), PaymentRequestResponse.class);
                } catch (Exception e) {
                    log.error("Failed to deserialize cached idempotency response: {}", e.getMessage());
                }
            }
        }

        // Generate unique code with retry on collision
        String code = null;
        for (int i = 0; i < 5; i++) {
            String candidate = PaymentRequestCodeGenerator.generateCode();
            if (!paymentRequestRepository.existsByCode(candidate)) {
                code = candidate;
                break;
            }
        }
        if (code == null) {
            throw new IllegalStateException("Failed to generate a unique payment request code");
        }

        Instant expiresAt = Instant.now().plus(Duration.ofMinutes(expiresInMinutes));
        String description = request.description() != null ? request.description().trim() : null;

        PaymentRequest pr = new PaymentRequest(
                UUID.randomUUID(),
                code,
                merchantUserId,
                amountMinor,
                "INR",
                request.reference().trim(),
                description,
                PaymentRequestStatus.OPEN,
                expiresAt
        );

        pr = paymentRequestRepository.save(pr);

        PaymentRequestResponse response = mapToResponse(pr);

        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            try {
                idempotencyService.record(
                        merchantUserId.toString(),
                        idempotencyKey,
                        payloadJson,
                        201,
                        objectMapper.writeValueAsString(response)
                );
            } catch (Exception e) {
                log.warn("Failed to serialize idempotency response: {}", e.getMessage());
            }
        }

        return response;
    }

    @Override
    @Transactional(readOnly = true)
    public PaymentRequestPageResponse getPaymentRequests(
            UUID merchantUserId,
            PaymentRequestStatus status,
            Pageable pageable
    ) {
        Page<PaymentRequest> page = (status == null)
                ? paymentRequestRepository.findByMerchantUserId(merchantUserId, pageable)
                : paymentRequestRepository.findByMerchantUserIdAndStatus(merchantUserId, status, pageable);

        List<PaymentRequestResponse> items = page.getContent().stream()
                .map(this::mapToResponse)
                .toList();

        return new PaymentRequestPageResponse(
                items,
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages()
        );
    }

    @Override
    @Transactional(readOnly = true)
    public PaymentRequestResponse getPaymentRequest(UUID merchantUserId, UUID id) {
        PaymentRequest pr = paymentRequestRepository.findByIdAndMerchantUserId(id, merchantUserId)
                .orElseThrow(() -> new PaymentRequestNotFoundException("Payment request not found: " + id));

        return mapToResponse(pr);
    }

    @Override
    @Transactional
    public PaymentRequestResponse cancelPaymentRequest(UUID merchantUserId, UUID id) {
        PaymentRequest pr = paymentRequestRepository.findByIdAndMerchantUserIdForUpdate(id, merchantUserId)
                .orElseThrow(() -> new PaymentRequestNotFoundException("Payment request not found: " + id));

        if (pr.getStatus() != PaymentRequestStatus.OPEN) {
            throw new PaymentRequestNotPayableException(
                    "Cannot cancel payment request in status: " + pr.getStatus()
            );
        }

        pr.setStatus(PaymentRequestStatus.CANCELLED);
        pr.setUpdatedAt(Instant.now());
        paymentRequestRepository.save(pr);

        return mapToResponse(pr);
    }

    @Override
    @Transactional
    public CustomerPaymentRequestResponse getPaymentRequestByCode(UUID customerUserId, String code) {
        rateLimiter.checkRateLimit(customerUserId);

        PaymentRequest pr = paymentRequestRepository.findByCode(code)
                .orElseThrow(() -> new PaymentRequestNotFoundException("Payment request not found for code: " + code));

        // Lazily update status to EXPIRED if past expiry and still OPEN
        if (pr.getStatus() == PaymentRequestStatus.OPEN && Instant.now().isAfter(pr.getExpiresAt())) {
            pr.setStatus(PaymentRequestStatus.EXPIRED);
            pr.setUpdatedAt(Instant.now());
            paymentRequestRepository.save(pr);
        }

        String merchantName = identityService.findById(pr.getMerchantUserId())
                .map(UserProfile::getFullName)
                .orElse("Merchant");

        return new CustomerPaymentRequestResponse(
                pr.getCode(),
                merchantName,
                pr.getAmountMinor(),
                pr.getCurrency(),
                pr.getReference(),
                pr.getDescription(),
                pr.getStatus().name(),
                pr.getExpiresAt()
        );
    }

    @Override
    @Transactional
    public PayPaymentRequestResponse payPaymentRequest(
            UUID customerUserId,
            String code,
            String idempotencyKey,
            String clientIp,
            String userAgent
    ) {
        // Idempotency check
        String payloadJson = String.format("{\"code\":\"%s\",\"action\":\"pay\"}", code);
        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            Optional<IdempotencyRecord> existing = idempotencyService.check(customerUserId.toString(), idempotencyKey, payloadJson);
            if (existing.isPresent()) {
                try {
                    return objectMapper.readValue(existing.get().getResponseBody(), PayPaymentRequestResponse.class);
                } catch (Exception e) {
                    log.error("Failed to deserialize cached pay idempotency response: {}", e.getMessage());
                }
            }
        }

        // Lock payment request
        PaymentRequest pr = paymentRequestRepository.findByCodeForUpdate(code)
                .orElseThrow(() -> new PaymentRequestNotFoundException("Payment request not found for code: " + code));

        Instant now = Instant.now();
        if (pr.getStatus() == PaymentRequestStatus.EXPIRED || now.isAfter(pr.getExpiresAt())) {
            if (pr.getStatus() == PaymentRequestStatus.OPEN) {
                pr.setStatus(PaymentRequestStatus.EXPIRED);
                pr.setUpdatedAt(now);
                paymentRequestRepository.save(pr);
            }
            throw new PaymentRequestExpiredException("Payment request has expired");
        }

        if (pr.getStatus() != PaymentRequestStatus.OPEN) {
            throw new PaymentRequestNotPayableException(
                    "Payment request is not payable in status: " + pr.getStatus()
            );
        }

        if (pr.getMerchantUserId().equals(customerUserId)) {
            throw new InvalidAmountException("Cannot pay own payment request");
        }

        long amountMinor = pr.getAmountMinor();
        long minAmount = configService.getLong("transfer.min_amount_minor", 100L);
        long maxAmount = configService.getLong("transfer.max_amount_minor", 5000000L);
        if (amountMinor < minAmount || amountMinor > maxAmount) {
            throw new InvalidAmountException(
                    "Payment amount " + amountMinor + " minor units is out of bounds (" + minAmount + " to " + maxAmount + ")"
            );
        }

        // Daily limit validation since midnight Kolkata
        long dailyLimit = configService.getLong("transfer.daily_limit_minor", 10000000L);
        Instant midnightKolkata = ZonedDateTime.now(ZoneId.of("Asia/Kolkata"))
                .toLocalDate()
                .atStartOfDay(ZoneId.of("Asia/Kolkata"))
                .toInstant();

        long dailyTotal = transactionRepository.sumNonFailedTransfersByUserIdSince(customerUserId, midnightKolkata);
        if (dailyTotal + amountMinor > dailyLimit) {
            throw new DailyLimitExceededException(
                    "Payment would exceed daily limit of " + dailyLimit + " minor units (current total: " + dailyTotal + ")"
            );
        }

        // 1. Transaction row (PENDING, type MERCHANT_PAYMENT)
        UUID transactionId = UUID.randomUUID();
        Transaction tx = new Transaction(
                transactionId,
                TransactionType.MERCHANT_PAYMENT,
                TransactionStatus.PENDING,
                customerUserId,
                pr.getMerchantUserId(),
                amountMinor,
                pr.getCurrency(),
                pr.getReference()
        );
        transactionRepository.save(tx);

        // 2. Saga instance row (RISK_PENDING)
        SagaInstance saga = new SagaInstance(
                UUID.randomUUID(),
                transactionId,
                SagaState.RISK_PENDING
        );
        saga.setRiskRequestedAt(now);
        sagaInstanceRepository.save(saga);

        // 3. Update payment request to PROCESSING with active_transaction_id
        pr.setStatus(PaymentRequestStatus.PROCESSING);
        pr.setActiveTransactionId(transactionId);
        pr.setUpdatedAt(now);
        paymentRequestRepository.save(pr);

        // 4. Double-entry ledger journal: DEBIT customer wallet, CREDIT TRANSFER_HOLD
        LedgerAccount customerWallet = ledgerService.getWalletAccount(customerUserId);
        LedgerAccount holdAccount = ledgerService.getSystemAccount("TRANSFER_HOLD");
        List<JournalEntryRequest> entries = List.of(
                new JournalEntryRequest(customerWallet.getId(), EntryDirection.DEBIT, amountMinor),
                new JournalEntryRequest(holdAccount.getId(), EntryDirection.CREDIT, amountMinor)
        );
        ledgerService.post(new JournalRequest(transactionId, "MERCHANT_PAYMENT_HOLD", entries));

        // 5. Outbox event (TRANSFER_REQUESTED on transfer.events)
        UUID eventId = UUID.randomUUID();
        String outboxPayload = String.format(
                "{\"eventId\":\"%s\",\"eventType\":\"TRANSFER_REQUESTED\",\"schemaVersion\":1,\"aggregateId\":\"%s\",\"occurredAt\":\"%s\",\"payload\":{\"transactionId\":\"%s\",\"senderUserId\":\"%s\",\"recipientUserId\":\"%s\",\"amountMinor\":%d,\"occurredAt\":\"%s\"}}",
                eventId,
                transactionId,
                now,
                transactionId,
                customerUserId,
                pr.getMerchantUserId(),
                amountMinor,
                now
        );
        outboxService.recordEvent(KafkaTopicConstants.TRANSFER_EVENTS, transactionId.toString(), "TRANSFER_REQUESTED", outboxPayload);

        // 6. Audit log
        auditService.record(
                customerUserId.toString(),
                "MERCHANT_PAYMENT_INITIATED",
                "TRANSACTION",
                transactionId.toString(),
                clientIp,
                userAgent,
                "Paid payment request " + pr.getCode() + " for " + amountMinor + " minor units"
        );

        PayPaymentRequestResponse response = new PayPaymentRequestResponse(
                transactionId,
                TransactionStatus.PENDING.name()
        );

        // 7. Save idempotency record
        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            try {
                idempotencyService.record(
                        customerUserId.toString(),
                        idempotencyKey,
                        payloadJson,
                        202,
                        objectMapper.writeValueAsString(response)
                );
            } catch (Exception e) {
                log.warn("Failed to serialize pay idempotency response: {}", e.getMessage());
            }
        }

        return response;
    }

    private PaymentRequestResponse mapToResponse(PaymentRequest pr) {
        return new PaymentRequestResponse(
                pr.getId(),
                pr.getCode(),
                pr.getAmountMinor(),
                pr.getCurrency(),
                pr.getReference(),
                pr.getDescription(),
                pr.getStatus().name(),
                pr.getExpiresAt(),
                pr.getCreatedAt()
        );
    }
}
