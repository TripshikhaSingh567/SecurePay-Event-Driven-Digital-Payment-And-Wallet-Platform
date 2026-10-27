package com.securepay.wallet.service;

import com.securepay.identity.domain.UserProfile;
import com.securepay.identity.service.IdentityService;

import com.securepay.audit.service.AuditService;
import com.securepay.common.idempotency.IdempotencyRecord;
import com.securepay.common.idempotency.IdempotencyService;
import com.securepay.ledger.domain.EntryDirection;
import com.securepay.ledger.domain.LedgerAccount;
import com.securepay.ledger.service.JournalEntryRequest;
import com.securepay.ledger.service.JournalRequest;
import com.securepay.ledger.service.LedgerService;
import com.securepay.outbox.service.OutboxService;
import com.securepay.wallet.api.*;
import com.securepay.wallet.domain.*;
import com.securepay.wallet.repo.PaymentAttemptRepository;
import com.securepay.wallet.repo.PaymentOrderRepository;
import com.securepay.wallet.repo.TransactionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class WalletServiceImpl implements WalletService {

    private static final Logger log = LoggerFactory.getLogger(WalletServiceImpl.class);

    private final TransactionRepository transactionRepository;
    private final PaymentOrderRepository paymentOrderRepository;
    private final PaymentAttemptRepository paymentAttemptRepository;
    private final LedgerService ledgerService;
    private final RazorpayGateway razorpayGateway;
    private final IdempotencyService idempotencyService;
    private final OutboxService outboxService;
    private final AuditService auditService;
    private final IdentityService identityService;
    private final ObjectMapper objectMapper;

    public WalletServiceImpl(
            TransactionRepository transactionRepository,
            PaymentOrderRepository paymentOrderRepository,
            PaymentAttemptRepository paymentAttemptRepository,
            LedgerService ledgerService,
            RazorpayGateway razorpayGateway,
            IdempotencyService idempotencyService,
            OutboxService outboxService,
            AuditService auditService,
            IdentityService identityService
    ) {
        this.transactionRepository = transactionRepository;
        this.paymentOrderRepository = paymentOrderRepository;
        this.paymentAttemptRepository = paymentAttemptRepository;
        this.ledgerService = ledgerService;
        this.razorpayGateway = razorpayGateway;
        this.idempotencyService = idempotencyService;
        this.outboxService = outboxService;
        this.auditService = auditService;
        this.identityService = identityService;
        this.objectMapper = JsonMapper.builder().build();
    }

    @Override
    @Transactional(readOnly = true)
    public WalletResponse getWallet(UUID userId) {
        LedgerAccount account = ledgerService.getOrCreateWalletAccount(userId);
        return new WalletResponse(account.getId(), account.getBalanceMinor(), account.getCurrency());
    }

    @Override
    @Transactional(readOnly = true)
    public WalletSummaryResponse getSummary(UUID userId) {
        LedgerAccount account = ledgerService.getOrCreateWalletAccount(userId);
        long totalTopups = transactionRepository.sumSuccessfulTopupsByUserId(userId);
        long pendingCount = transactionRepository.countPendingTopupsByUserId(userId);
        return new WalletSummaryResponse(account.getBalanceMinor(), account.getCurrency(), totalTopups, pendingCount);
    }

    @Override
    @Transactional
    public TopupInitResponse createTopup(UUID userId, String idempotencyKey, TopupInitRequest request) {
        if (request == null || request.amountMinor() == null) {
            throw new AmountOutOfRangeException("amountMinor is required");
        }
        long amountMinor = request.amountMinor();
        if (amountMinor < 1000L || amountMinor > 5000000L) {
            throw new AmountOutOfRangeException("Top-up amount must be between ₹10 and ₹50,000 (1000 to 5000000 paise)");
        }

        String payloadJson = "{\"amountMinor\":" + amountMinor + "}";

        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            Optional<IdempotencyRecord> existing = idempotencyService.check(userId.toString(), idempotencyKey, payloadJson);
            if (existing.isPresent()) {
                try {
                    return objectMapper.readValue(existing.get().getResponseBody(), TopupInitResponse.class);
                } catch (Exception e) {
                    log.warn("Failed to deserialize cached response body", e);
                }
            }
        }

        ledgerService.getOrCreateWalletAccount(userId);

        Transaction tx = new Transaction(
                UUID.randomUUID(),
                TransactionType.TOPUP,
                TransactionStatus.PENDING,
                userId,
                null,
                amountMinor,
                "INR",
                "Wallet Top-up"
        );
        tx = transactionRepository.save(tx);

        RazorpayOrder razorpayOrder = razorpayGateway.createOrder(amountMinor, "INR", "topup_" + tx.getId());

        PaymentOrder paymentOrder = new PaymentOrder(
                UUID.randomUUID(),
                tx.getId(),
                razorpayOrder.id(),
                null,
                PaymentOrderStatus.CREATED,
                null
        );
        paymentOrderRepository.save(paymentOrder);

        TopupInitResponse response = new TopupInitResponse(
                tx.getId(),
                razorpayOrder.id(),
                amountMinor,
                "INR",
                razorpayGateway.getKeyId()
        );

        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            try {
                String responseJson = objectMapper.writeValueAsString(response);
                idempotencyService.record(userId.toString(), idempotencyKey, payloadJson, 200, responseJson);
            } catch (Exception e) {
                log.error("Failed to record idempotency for top-up", e);
            }
        }

        return response;
    }

    @Override
    @Transactional
    public TopupVerifyResponse verifyTopup(
            UUID userId,
            UUID transactionId,
            TopupVerifyRequest request,
            String clientIp,
            String userAgent
    ) {
        Transaction tx = transactionRepository.findByIdAndUserIdForUpdate(transactionId, userId)
                .orElseThrow(() -> new TransactionNotFoundException("Transaction not found: " + transactionId));

        PaymentOrder paymentOrder = paymentOrderRepository.findByTransactionId(transactionId)
                .orElseThrow(() -> new TransactionNotFoundException("Payment order not found for transaction: " + transactionId));

        if (!paymentOrder.getRazorpayOrderId().equals(request.razorpayOrderId())) {
            paymentAttemptRepository.save(new PaymentAttempt(UUID.randomUUID(), userId, transactionId, "ORDER_MISMATCH"));
            throw new InvalidSignatureException("Payment order mismatch");
        }

        if (tx.getStatus() == TransactionStatus.SUCCESSFUL) {
            LedgerAccount wallet = ledgerService.getWalletAccount(userId);
            return new TopupVerifyResponse(transactionId, "SUCCESSFUL", wallet.getBalanceMinor(), wallet.getCurrency());
        }

        boolean validSignature = razorpayGateway.verifySignature(
                request.razorpayOrderId(),
                request.razorpayPaymentId(),
                request.razorpaySignature()
        );
        if (!validSignature) {
            paymentAttemptRepository.save(new PaymentAttempt(UUID.randomUUID(), userId, transactionId, "INVALID_SIGNATURE"));
            throw new InvalidSignatureException("Invalid payment signature");
        }

        RazorpayPayment payment = razorpayGateway.fetchPayment(request.razorpayPaymentId());
        if (payment.amount() != tx.getAmountMinor()) {
            paymentAttemptRepository.save(new PaymentAttempt(UUID.randomUUID(), userId, transactionId, "AMOUNT_MISMATCH"));
            throw new InvalidSignatureException("Payment amount mismatch: expected " + tx.getAmountMinor() + ", got " + payment.amount());
        }

        if ("authorized".equalsIgnoreCase(payment.status())) {
            payment = razorpayGateway.capturePayment(payment.id(), tx.getAmountMinor(), "INR");
        }

        return doCompleteTopup(tx, paymentOrder, request.razorpayPaymentId(), clientIp, userAgent);
    }

    @Override
    @Transactional
    public TopupVerifyResponse completeTopup(UUID transactionId, String razorpayPaymentId) {
        Transaction tx = transactionRepository.findByIdForUpdate(transactionId)
                .orElseThrow(() -> new TransactionNotFoundException("Transaction not found: " + transactionId));

        if (tx.getStatus() == TransactionStatus.SUCCESSFUL) {
            LedgerAccount wallet = ledgerService.getWalletAccount(tx.getUserId());
            return new TopupVerifyResponse(transactionId, "SUCCESSFUL", wallet.getBalanceMinor(), wallet.getCurrency());
        }

        PaymentOrder paymentOrder = paymentOrderRepository.findByTransactionId(transactionId)
                .orElseThrow(() -> new TransactionNotFoundException("Payment order not found for transaction: " + transactionId));

        return doCompleteTopup(tx, paymentOrder, razorpayPaymentId, "SYSTEM", "reconciliation-job");
    }

    private TopupVerifyResponse doCompleteTopup(
            Transaction tx,
            PaymentOrder paymentOrder,
            String razorpayPaymentId,
            String clientIp,
            String userAgent
    ) {
        tx.transitionTo(TransactionStatus.SUCCESSFUL);
        transactionRepository.save(tx);

        paymentOrder.setStatus(PaymentOrderStatus.PAID);
        paymentOrder.setRazorpayPaymentId(razorpayPaymentId);
        paymentOrder.setSignatureVerifiedAt(Instant.now());
        paymentOrderRepository.save(paymentOrder);

        // Double-entry ledger
        LedgerAccount clearing = ledgerService.getSystemAccount("RAZORPAY_CLEARING");
        LedgerAccount wallet = ledgerService.getWalletAccount(tx.getUserId());

        List<JournalEntryRequest> entries = List.of(
                new JournalEntryRequest(clearing.getId(), EntryDirection.DEBIT, tx.getAmountMinor()),
                new JournalEntryRequest(wallet.getId(), EntryDirection.CREDIT, tx.getAmountMinor())
        );
        ledgerService.post(new JournalRequest(tx.getId(), "TOPUP", entries));

        LedgerAccount updatedWallet = ledgerService.getWalletAccount(tx.getUserId());

        // Outbox event
        String outboxPayload = String.format(
                "{\"eventId\":\"%s\",\"eventType\":\"WALLET_CREDITED\",\"schemaVersion\":1,\"aggregateId\":\"%s\",\"occurredAt\":\"%s\",\"payload\":{\"userId\":\"%s\",\"amountMinor\":%d,\"currency\":\"%s\",\"transactionId\":\"%s\"}}",
                UUID.randomUUID(),
                tx.getId(),
                Instant.now(),
                tx.getUserId(),
                tx.getAmountMinor(),
                tx.getCurrency(),
                tx.getId()
        );
        outboxService.recordEvent("wallet.events", tx.getId().toString(), "WALLET_CREDITED", outboxPayload);

        // Audit log
        auditService.record(
                tx.getUserId().toString(),
                "TOPUP_VERIFIED",
                "TRANSACTION",
                tx.getId().toString(),
                clientIp,
                userAgent,
                "Razorpay payment id: " + razorpayPaymentId
        );

        paymentAttemptRepository.save(new PaymentAttempt(UUID.randomUUID(), tx.getUserId(), tx.getId(), "SUCCESS"));

        return new TopupVerifyResponse(tx.getId(), "SUCCESSFUL", updatedWallet.getBalanceMinor(), updatedWallet.getCurrency());
    }

    @Override
    @Transactional(readOnly = true)
    public TransactionPageResponse getTransactions(UUID userId, Pageable pageable) {
        Page<Transaction> page = transactionRepository.findVisibleTransactionsByUserId(userId, pageable);
        List<TransactionItemResponse> items = page.getContent().stream()
                .map(t -> new TransactionItemResponse(
                        t.getId(),
                        t.getType().name(),
                        t.getStatus().name(),
                        t.getAmountMinor(),
                        t.getCurrency(),
                        resolveDirection(userId, t),
                        t.getReference(),
                        resolveCounterpartyName(userId, t),
                        t.getCreatedAt()
                ))
                .toList();

        return new TransactionPageResponse(
                items,
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages()
        );
    }

    @Override
    @Transactional(readOnly = true)
    public TransactionDetailResponse getTransaction(UUID userId, UUID transactionId) {
        Transaction t = transactionRepository.findVisibleTransactionByIdAndUserId(transactionId, userId)
                .orElseThrow(() -> new TransactionNotFoundException("Transaction not found: " + transactionId));

        PaymentOrder po = paymentOrderRepository.findByTransactionId(transactionId).orElse(null);

        return new TransactionDetailResponse(
                t.getId(),
                t.getType().name(),
                t.getStatus().name(),
                t.getAmountMinor(),
                t.getCurrency(),
                resolveDirection(userId, t),
                t.getReference(),
                resolveCounterpartyName(userId, t),
                po != null ? po.getRazorpayOrderId() : null,
                po != null ? po.getRazorpayPaymentId() : null,
                t.getCreatedAt(),
                t.getUpdatedAt()
        );
    }

    private String resolveDirection(UUID currentUserId, Transaction t) {
        if (currentUserId.equals(t.getCounterpartyUserId())) {
            return "CREDIT";
        }
        return t.getType() == TransactionType.TOPUP ? "CREDIT" : "DEBIT";
    }

    private String resolveCounterpartyName(UUID currentUserId, Transaction t) {
        if (t.getType() == TransactionType.TOPUP) {
            return "SecurePay";
        }
        UUID counterpartyId = currentUserId.equals(t.getUserId()) ? t.getCounterpartyUserId() : t.getUserId();
        if (counterpartyId == null) {
            return "SecurePay";
        }
        return identityService.findById(counterpartyId)
                .map(UserProfile::getFullName)
                .orElse("Unknown User");
    }
}
