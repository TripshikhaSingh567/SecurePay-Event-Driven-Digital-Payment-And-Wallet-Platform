package com.securepay.merchant.service;

import com.securepay.audit.service.AuditService;
import com.securepay.common.event.KafkaTopicConstants;
import com.securepay.common.idempotency.IdempotencyRecord;
import com.securepay.common.idempotency.IdempotencyService;
import com.securepay.common.util.EmailMasker;
import com.securepay.identity.domain.UserProfile;
import com.securepay.identity.service.IdentityService;
import com.securepay.ledger.domain.EntryDirection;
import com.securepay.ledger.domain.LedgerAccount;
import com.securepay.ledger.service.JournalEntryRequest;
import com.securepay.ledger.service.JournalRequest;
import com.securepay.ledger.service.LedgerService;
import com.securepay.merchant.api.dto.*;
import com.securepay.merchant.domain.PaymentRequest;
import com.securepay.merchant.domain.Refund;
import com.securepay.merchant.domain.RefundStatus;
import com.securepay.merchant.repo.PaymentRequestRepository;
import com.securepay.merchant.repo.RefundRepository;
import com.securepay.merchant.service.exception.RefundExceedsRefundableException;
import com.securepay.outbox.service.OutboxService;
import com.securepay.transfer.service.exception.InvalidAmountException;
import com.securepay.wallet.domain.Transaction;
import com.securepay.wallet.domain.TransactionStatus;
import com.securepay.wallet.domain.TransactionType;
import com.securepay.wallet.repo.TransactionRepository;
import com.securepay.wallet.service.TransactionNotFoundException;
import jakarta.persistence.criteria.Predicate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class MerchantRefundServiceImpl implements MerchantRefundService {

    private static final Logger log = LoggerFactory.getLogger(MerchantRefundServiceImpl.class);

    private final TransactionRepository transactionRepository;
    private final RefundRepository refundRepository;
    private final PaymentRequestRepository paymentRequestRepository;
    private final LedgerService ledgerService;
    private final OutboxService outboxService;
    private final AuditService auditService;
    private final IdempotencyService idempotencyService;
    private final IdentityService identityService;
    private final JsonMapper objectMapper;

    public MerchantRefundServiceImpl(
            TransactionRepository transactionRepository,
            RefundRepository refundRepository,
            PaymentRequestRepository paymentRequestRepository,
            LedgerService ledgerService,
            OutboxService outboxService,
            AuditService auditService,
            IdempotencyService idempotencyService,
            IdentityService identityService
    ) {
        this.transactionRepository = transactionRepository;
        this.refundRepository = refundRepository;
        this.paymentRequestRepository = paymentRequestRepository;
        this.ledgerService = ledgerService;
        this.outboxService = outboxService;
        this.auditService = auditService;
        this.idempotencyService = idempotencyService;
        this.identityService = identityService;
        this.objectMapper = JsonMapper.builder().build();
    }

    @Override
    @Transactional
    public MerchantRefundDetailResponse createRefund(
            UUID merchantUserId,
            UUID transactionId,
            String idempotencyKey,
            CreateRefundRequestDto request,
            String clientIp,
            String userAgent
    ) {
        long amountMinor = request.amountMinor();
        if (amountMinor <= 0) {
            throw new InvalidAmountException("Refund amount must be positive");
        }

        String reason = request.reason().trim();
        String notes = request.notes() != null ? request.notes().trim() : null;

        // Idempotency check
        String payloadJson = String.format("{\"transactionId\":\"%s\",\"amountMinor\":%d,\"reason\":\"%s\"}",
                transactionId, amountMinor, reason);

        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            Optional<IdempotencyRecord> existing = idempotencyService.check(merchantUserId.toString(), idempotencyKey, payloadJson);
            if (existing.isPresent()) {
                try {
                    return objectMapper.readValue(existing.get().getResponseBody(), MerchantRefundDetailResponse.class);
                } catch (Exception e) {
                    log.error("Failed to deserialize cached refund idempotency response: {}", e.getMessage());
                }
            }
        }

        // Lock the original payment transaction
        Transaction originalTx = transactionRepository.findSuccessfulMerchantPaymentByIdAndMerchantUserIdForUpdate(transactionId, merchantUserId)
                .orElseThrow(() -> new TransactionNotFoundException("Payment transaction not found or not owned by merchant: " + transactionId));

        // Calculate refundable cap
        long sumCompletedRefunds = refundRepository.sumCompletedRefundsByOriginalTransactionId(transactionId);
        long refundableMinor = originalTx.getAmountMinor() - sumCompletedRefunds;

        if (amountMinor > refundableMinor) {
            throw new RefundExceedsRefundableException(
                    "Refund amount " + amountMinor + " minor units exceeds refundable balance " + refundableMinor + " minor units"
            );
        }

        // Create REFUND Transaction row first so foreign key constraint on ledger_journal is satisfied
        UUID refundTxId = UUID.randomUUID();
        Transaction refundTx = new Transaction(
                refundTxId,
                TransactionType.REFUND,
                TransactionStatus.SUCCESSFUL,
                merchantUserId,
                originalTx.getUserId(),
                amountMinor,
                "INR",
                "Refund for " + originalTx.getReference() + ": " + reason
        );
        transactionRepository.save(refundTx);

        // Direct ledger journal: DEBIT merchant wallet, CREDIT customer wallet
        LedgerAccount merchantWallet = ledgerService.getWalletAccount(merchantUserId);
        LedgerAccount customerWallet = ledgerService.getOrCreateWalletAccount(originalTx.getUserId());

        List<JournalEntryRequest> entries = List.of(
                new JournalEntryRequest(merchantWallet.getId(), EntryDirection.DEBIT, amountMinor),
                new JournalEntryRequest(customerWallet.getId(), EntryDirection.CREDIT, amountMinor)
        );
        ledgerService.post(new JournalRequest(refundTxId, "REFUND", entries));

        // Create Refund record
        UUID refundId = UUID.randomUUID();
        Refund refund = new Refund(
                refundId,
                transactionId,
                refundTxId,
                merchantUserId,
                originalTx.getUserId(),
                amountMinor,
                reason,
                notes,
                RefundStatus.COMPLETED
        );
        refundRepository.save(refund);

        // Outbox event: REFUND_COMPLETED on payment.events
        UUID eventId = UUID.randomUUID();
        Instant now = Instant.now();
        String outboxPayload = String.format(
                "{\"eventId\":\"%s\",\"eventType\":\"REFUND_COMPLETED\",\"schemaVersion\":1,\"aggregateId\":\"%s\",\"occurredAt\":\"%s\",\"payload\":{\"refundId\":\"%s\",\"originalTransactionId\":\"%s\",\"refundTransactionId\":\"%s\",\"merchantUserId\":\"%s\",\"customerUserId\":\"%s\",\"amountMinor\":%d,\"reason\":\"%s\",\"occurredAt\":\"%s\"}}",
                eventId,
                refundId,
                now,
                refundId,
                transactionId,
                refundTxId,
                merchantUserId,
                originalTx.getUserId(),
                amountMinor,
                reason,
                now
        );
        outboxService.recordEvent(KafkaTopicConstants.PAYMENT_EVENTS, refundId.toString(), "REFUND_COMPLETED", outboxPayload);

        // Audit log
        auditService.record(
                merchantUserId.toString(),
                "REFUND_COMPLETED",
                "REFUND",
                refundId.toString(),
                clientIp,
                userAgent,
                "Issued refund of " + amountMinor + " minor units for transaction " + transactionId
        );

        // Build response
        String customerName = "Customer";
        String maskedCustomerEmail = "";
        Optional<UserProfile> customerOpt = identityService.findById(originalTx.getUserId());
        if (customerOpt.isPresent()) {
            customerName = customerOpt.get().getFullName();
            maskedCustomerEmail = EmailMasker.mask(customerOpt.get().getEmail());
        }

        MerchantRefundDetailResponse response = new MerchantRefundDetailResponse(
                refund.getId(),
                refund.getOriginalTransactionId(),
                refund.getRefundTransactionId(),
                customerName,
                maskedCustomerEmail,
                refund.getAmountMinor(),
                refund.getReason(),
                refund.getNotes(),
                refund.getStatus().name(),
                refund.getCreatedAt()
        );

        // Save idempotency record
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
                log.warn("Failed to serialize refund idempotency response: {}", e.getMessage());
            }
        }

        return response;
    }

    @Override
    @Transactional(readOnly = true)
    public MerchantPaymentPageResponse getMerchantPayments(
            UUID merchantUserId,
            TransactionStatus status,
            Instant from,
            Instant to,
            String q,
            Pageable pageable
    ) {
        Specification<Transaction> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("counterpartyUserId"), merchantUserId));
            predicates.add(cb.equal(root.get("type"), TransactionType.MERCHANT_PAYMENT));
            predicates.add(cb.equal(root.get("status"), TransactionStatus.SUCCESSFUL));

            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (from != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), from));
            }
            if (to != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), to));
            }
            if (q != null && !q.isBlank()) {
                String pattern = "%" + q.trim().toLowerCase() + "%";
                Predicate refPredicate = cb.like(cb.lower(root.get("reference")), pattern);
                Predicate idPredicate = cb.like(root.get("id").as(String.class), "%" + q.trim() + "%");
                predicates.add(cb.or(refPredicate, idPredicate));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Page<Transaction> page = transactionRepository.findAll(spec, pageable);

        List<MerchantPaymentItemResponse> items = page.getContent().stream()
                .map(this::mapToPaymentItem)
                .toList();

        return new MerchantPaymentPageResponse(
                items,
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages()
        );
    }

    @Override
    @Transactional(readOnly = true)
    public MerchantPaymentDetailResponse getMerchantPayment(UUID merchantUserId, UUID transactionId) {
        Transaction tx = transactionRepository.findSuccessfulMerchantPaymentByIdAndMerchantUserId(transactionId, merchantUserId)
                .orElseThrow(() -> new TransactionNotFoundException("Payment transaction not found: " + transactionId));

        MerchantPaymentItemResponse base = mapToPaymentItem(tx);

        String prReference = paymentRequestRepository.findByPaidTransactionId(transactionId)
                .map(PaymentRequest::getReference)
                .orElse(tx.getReference());

        List<Refund> refunds = refundRepository.findByOriginalTransactionIdOrderByCreatedAtDesc(transactionId);
        List<MerchantRefundItemResponse> refundItems = refunds.stream()
                .map(r -> new MerchantRefundItemResponse(
                        r.getId(),
                        r.getAmountMinor(),
                        r.getReason(),
                        r.getNotes(),
                        r.getStatus().name(),
                        r.getCreatedAt()
                ))
                .toList();

        return new MerchantPaymentDetailResponse(
                base.id(),
                base.customerName(),
                base.maskedCustomerEmail(),
                base.amountMinor(),
                base.refundedMinor(),
                base.refundableMinor(),
                base.status(),
                base.reference(),
                prReference,
                refundItems,
                base.createdAt()
        );
    }

    @Override
    @Transactional(readOnly = true)
    public MerchantRefundPageResponse getMerchantRefunds(UUID merchantUserId, Pageable pageable) {
        Page<Refund> page = refundRepository.findByMerchantUserIdOrderByCreatedAtDesc(merchantUserId, pageable);

        List<MerchantRefundDetailResponse> items = page.getContent().stream()
                .map(r -> {
                    String customerName = "Customer";
                    String maskedEmail = "";
                    Optional<UserProfile> customerOpt = identityService.findById(r.getCustomerUserId());
                    if (customerOpt.isPresent()) {
                        customerName = customerOpt.get().getFullName();
                        maskedEmail = EmailMasker.mask(customerOpt.get().getEmail());
                    }
                    return new MerchantRefundDetailResponse(
                            r.getId(),
                            r.getOriginalTransactionId(),
                            r.getRefundTransactionId(),
                            customerName,
                            maskedEmail,
                            r.getAmountMinor(),
                            r.getReason(),
                            r.getNotes(),
                            r.getStatus().name(),
                            r.getCreatedAt()
                    );
                })
                .toList();

        return new MerchantRefundPageResponse(
                items,
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages()
        );
    }

    @Override
    @Transactional(readOnly = true)
    public MerchantSummaryResponse getMerchantSummary(UUID merchantUserId) {
        long gross = transactionRepository.sumSuccessfulMerchantPaymentsByMerchantUserId(merchantUserId);
        long successfulCount = transactionRepository.countSuccessfulMerchantPaymentsByMerchantUserId(merchantUserId);
        long pendingCount = paymentRequestRepository.countPendingOrProcessingByMerchantUserId(merchantUserId);
        long refunded = refundRepository.sumCompletedRefundsByMerchantUserId(merchantUserId);
        long net = gross - refunded;

        long balance = ledgerService.getOrCreateWalletAccount(merchantUserId).getBalanceMinor();

        // 6-month series in Asia/Kolkata
        ZoneId zone = ZoneId.of("Asia/Kolkata");
        YearMonth currentYm = YearMonth.now(zone);
        List<MonthlyRevenueResponse> monthlySeries = new ArrayList<>();

        for (int i = 5; i >= 0; i--) {
            YearMonth ym = currentYm.minusMonths(i);
            Instant start = ym.atDay(1).atStartOfDay(zone).toInstant();
            Instant end = ym.atEndOfMonth().atTime(23, 59, 59, 999_999_999).atZone(zone).toInstant();

            long monthlyGross = transactionRepository.sumSuccessfulMerchantPaymentsBetween(merchantUserId, start, end);
            long monthlyRefunded = refundRepository.sumCompletedRefundsBetween(merchantUserId, start, end);
            long monthlyNet = monthlyGross - monthlyRefunded;

            monthlySeries.add(new MonthlyRevenueResponse(ym.toString(), monthlyGross, monthlyRefunded, monthlyNet));
        }

        return new MerchantSummaryResponse(
                gross,
                successfulCount,
                pendingCount,
                refunded,
                net,
                balance,
                monthlySeries
        );
    }

    private MerchantPaymentItemResponse mapToPaymentItem(Transaction tx) {
        String customerName = "Customer";
        String maskedEmail = "";
        Optional<UserProfile> customerOpt = identityService.findById(tx.getUserId());
        if (customerOpt.isPresent()) {
            customerName = customerOpt.get().getFullName();
            maskedEmail = EmailMasker.mask(customerOpt.get().getEmail());
        }

        long refundedMinor = refundRepository.sumCompletedRefundsByOriginalTransactionId(tx.getId());
        long refundableMinor = tx.getAmountMinor() - refundedMinor;

        return new MerchantPaymentItemResponse(
                tx.getId(),
                customerName,
                maskedEmail,
                tx.getAmountMinor(),
                refundedMinor,
                refundableMinor,
                tx.getStatus().name(),
                tx.getReference(),
                tx.getCreatedAt()
        );
    }
}
