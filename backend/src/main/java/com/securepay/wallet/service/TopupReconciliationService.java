package com.securepay.wallet.service;

import com.securepay.audit.service.AuditService;
import com.securepay.wallet.domain.PaymentOrder;
import com.securepay.wallet.domain.PaymentOrderStatus;
import com.securepay.wallet.domain.Transaction;
import com.securepay.wallet.domain.TransactionStatus;
import com.securepay.wallet.repo.PaymentOrderRepository;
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

@Service
public class TopupReconciliationService {

    private static final Logger log = LoggerFactory.getLogger(TopupReconciliationService.class);

    private final TransactionRepository transactionRepository;
    private final PaymentOrderRepository paymentOrderRepository;
    private final RazorpayGateway razorpayGateway;
    private final WalletService walletService;
    private final AuditService auditService;
    private volatile Instant lastReconciliationRun;

    public TopupReconciliationService(
            TransactionRepository transactionRepository,
            PaymentOrderRepository paymentOrderRepository,
            RazorpayGateway razorpayGateway,
            WalletService walletService,
            AuditService auditService
    ) {
        this.transactionRepository = transactionRepository;
        this.paymentOrderRepository = paymentOrderRepository;
        this.razorpayGateway = razorpayGateway;
        this.walletService = walletService;
        this.auditService = auditService;
    }

    @Scheduled(fixedDelayString = "${securepay.reconciliation.interval-ms:120000}", initialDelay = 60000)
    public void reconcilePendingTopups() {
        this.lastReconciliationRun = Instant.now();
        Instant now = Instant.now();
        Instant fiveMinutesAgo = now.minus(Duration.ofMinutes(5));
        Instant thirtyMinutesAgo = now.minus(Duration.ofMinutes(30));

        List<Transaction> pendingTopups = transactionRepository.findPendingTopupsOlderThan(fiveMinutesAgo);
        if (pendingTopups.isEmpty()) {
            return;
        }

        log.info("Found {} pending top-ups older than 5 minutes to reconcile", pendingTopups.size());

        for (Transaction tx : pendingTopups) {
            try {
                reconcileSingleTopup(tx, thirtyMinutesAgo);
            } catch (Exception e) {
                log.warn("Error reconciling top-up transaction {}: {}", tx.getId(), e.getMessage());
            }
        }
    }

    public void reconcileSingleTopup(Transaction tx, Instant staleThreshold) {
        Optional<PaymentOrder> orderOpt = paymentOrderRepository.findByTransactionId(tx.getId());
        if (orderOpt.isEmpty()) {
            log.warn("No payment order found for pending top-up {}", tx.getId());
            return;
        }

        PaymentOrder paymentOrder = orderOpt.get();
        List<RazorpayPayment> payments;
        try {
            payments = razorpayGateway.fetchOrderPayments(paymentOrder.getRazorpayOrderId());
        } catch (Exception e) {
            log.warn("Razorpay unreachable or failed for order {}: {}. Leaving transaction {} in PENDING",
                    paymentOrder.getRazorpayOrderId(), e.getMessage(), tx.getId());
            return;
        }

        Optional<RazorpayPayment> matchedPayment = payments.stream()
                .filter(p -> p.amount() == tx.getAmountMinor())
                .filter(p -> "captured".equalsIgnoreCase(p.status()) || "authorized".equalsIgnoreCase(p.status()))
                .findFirst();

        if (matchedPayment.isPresent()) {
            RazorpayPayment payment = matchedPayment.get();
            if ("authorized".equalsIgnoreCase(payment.status())) {
                try {
                    payment = razorpayGateway.capturePayment(payment.id(), tx.getAmountMinor(), "INR");
                } catch (Exception e) {
                    log.warn("Failed to capture payment {} during reconciliation: {}", payment.id(), e.getMessage());
                    return;
                }
            }

            log.info("Reconciling top-up {}: completing with payment {}", tx.getId(), payment.id());
            walletService.completeTopup(tx.getId(), payment.id());
            return;
        }

        if (tx.getCreatedAt().isBefore(staleThreshold)) {
            log.info("Pending top-up {} is older than 30 minutes with no payment; marking FAILED", tx.getId());
            markFailed(tx, paymentOrder, "Reconciliation timeout: no payment found within 30 minutes");
        }
    }

    @Transactional
    public void markFailed(Transaction tx, PaymentOrder paymentOrder, String reason) {
        tx.transitionTo(TransactionStatus.FAILED);
        transactionRepository.save(tx);

        paymentOrder.setStatus(PaymentOrderStatus.FAILED);
        paymentOrderRepository.save(paymentOrder);

        auditService.record(
                tx.getUserId().toString(),
                "TOPUP_RECONCILIATION_FAILED",
                "TRANSACTION",
                tx.getId().toString(),
                "127.0.0.1",
                "reconciliation-job",
                reason
        );
    }

    public Instant getLastReconciliationRun() {
        return lastReconciliationRun;
    }
}
