package com.securepay.merchant.service;

import com.securepay.audit.service.AuditService;
import com.securepay.common.event.KafkaTopicConstants;
import com.securepay.merchant.domain.PaymentRequest;
import com.securepay.merchant.domain.PaymentRequestStatus;
import com.securepay.merchant.repo.PaymentRequestRepository;
import com.securepay.outbox.service.OutboxService;
import com.securepay.wallet.domain.Transaction;
import com.securepay.wallet.repo.TransactionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

@Service
public class MerchantPaymentSagaHookImpl implements MerchantPaymentSagaHook {

    private static final Logger log = LoggerFactory.getLogger(MerchantPaymentSagaHookImpl.class);

    private final PaymentRequestRepository paymentRequestRepository;
    private final TransactionRepository transactionRepository;
    private final OutboxService outboxService;
    private final AuditService auditService;

    public MerchantPaymentSagaHookImpl(
            PaymentRequestRepository paymentRequestRepository,
            TransactionRepository transactionRepository,
            OutboxService outboxService,
            AuditService auditService
    ) {
        this.paymentRequestRepository = paymentRequestRepository;
        this.transactionRepository = transactionRepository;
        this.outboxService = outboxService;
        this.auditService = auditService;
    }

    @Override
    @Transactional
    public void onTransactionCompleted(UUID transactionId) {
        Optional<PaymentRequest> opt = paymentRequestRepository.findByActiveTransactionId(transactionId);
        if (opt.isEmpty()) {
            return;
        }

        PaymentRequest pr = opt.get();
        pr.setStatus(PaymentRequestStatus.PAID);
        pr.setPaidTransactionId(transactionId);
        pr.setActiveTransactionId(null);
        pr.setUpdatedAt(Instant.now());
        paymentRequestRepository.save(pr);

        log.info("PaymentRequest {} (code={}) transitioned to PAID for transaction {}",
                pr.getId(), pr.getCode(), transactionId);

        Optional<Transaction> txOpt = transactionRepository.findById(transactionId);
        UUID customerUserId = txOpt.map(Transaction::getUserId).orElse(null);
        long amountMinor = txOpt.map(Transaction::getAmountMinor).orElse(pr.getAmountMinor());

        // Emit outbox event PAYMENT_RECEIVED
        UUID eventId = UUID.randomUUID();
        Instant now = Instant.now();
        String outboxPayload = String.format(
                "{\"eventId\":\"%s\",\"eventType\":\"PAYMENT_RECEIVED\",\"schemaVersion\":1,\"aggregateId\":\"%s\",\"occurredAt\":\"%s\",\"payload\":{\"paymentRequestId\":\"%s\",\"transactionId\":\"%s\",\"merchantUserId\":\"%s\",\"customerUserId\":\"%s\",\"amountMinor\":%d,\"occurredAt\":\"%s\"}}",
                eventId,
                pr.getId(),
                now,
                pr.getId(),
                transactionId,
                pr.getMerchantUserId(),
                customerUserId != null ? customerUserId.toString() : "",
                amountMinor,
                now
        );
        outboxService.recordEvent(KafkaTopicConstants.PAYMENT_EVENTS, pr.getId().toString(), "PAYMENT_RECEIVED", outboxPayload);

        auditService.record(
                pr.getMerchantUserId().toString(),
                "PAYMENT_RECEIVED",
                "PAYMENT_REQUEST",
                pr.getId().toString(),
                "127.0.0.1",
                "SecurePay-Saga",
                "Received payment for request " + pr.getCode() + ", tx " + transactionId
        );
    }

    @Override
    @Transactional
    public void onTransactionReversed(UUID transactionId) {
        Optional<PaymentRequest> opt = paymentRequestRepository.findByActiveTransactionId(transactionId);
        if (opt.isEmpty()) {
            return;
        }

        PaymentRequest pr = opt.get();
        PaymentRequestStatus targetStatus = Instant.now().isAfter(pr.getExpiresAt())
                ? PaymentRequestStatus.EXPIRED
                : PaymentRequestStatus.OPEN;

        pr.setStatus(targetStatus);
        pr.setActiveTransactionId(null);
        pr.setUpdatedAt(Instant.now());
        paymentRequestRepository.save(pr);

        log.info("PaymentRequest {} (code={}) returned to {} following transaction reversal {}",
                pr.getId(), pr.getCode(), targetStatus, transactionId);

        auditService.record(
                pr.getMerchantUserId().toString(),
                "PAYMENT_REVERSED",
                "PAYMENT_REQUEST",
                pr.getId().toString(),
                "127.0.0.1",
                "SecurePay-Saga",
                "Payment reversed for request " + pr.getCode() + ", status now " + targetStatus
        );
    }

    @Override
    @Transactional
    public void onTransactionFailed(UUID transactionId) {
        Optional<PaymentRequest> opt = paymentRequestRepository.findByActiveTransactionId(transactionId);
        if (opt.isEmpty()) {
            return;
        }

        PaymentRequest pr = opt.get();
        PaymentRequestStatus targetStatus = Instant.now().isAfter(pr.getExpiresAt())
                ? PaymentRequestStatus.EXPIRED
                : PaymentRequestStatus.OPEN;

        pr.setStatus(targetStatus);
        pr.setActiveTransactionId(null);
        pr.setUpdatedAt(Instant.now());
        paymentRequestRepository.save(pr);

        log.info("PaymentRequest {} (code={}) returned to {} following transaction failure {}",
                pr.getId(), pr.getCode(), targetStatus, transactionId);
    }
}
