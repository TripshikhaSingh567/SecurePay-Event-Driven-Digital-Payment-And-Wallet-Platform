package com.securepay.wallet.service;

import com.securepay.wallet.api.*;
import org.springframework.data.domain.Pageable;

import java.util.UUID;

public interface WalletService {

    WalletResponse getWallet(UUID userId);

    WalletSummaryResponse getSummary(UUID userId);

    TopupInitResponse createTopup(UUID userId, String idempotencyKey, TopupInitRequest request);

    TopupVerifyResponse verifyTopup(UUID userId, UUID transactionId, TopupVerifyRequest request, String clientIp, String userAgent);

    TopupVerifyResponse completeTopup(UUID transactionId, String razorpayPaymentId);

    TransactionPageResponse getTransactions(UUID userId, Pageable pageable);

    TransactionDetailResponse getTransaction(UUID userId, UUID transactionId);
}
