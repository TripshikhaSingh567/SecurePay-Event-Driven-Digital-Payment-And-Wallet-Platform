package com.securepay.merchant.service;

import com.securepay.merchant.api.dto.*;
import com.securepay.wallet.domain.TransactionStatus;
import org.springframework.data.domain.Pageable;

import java.time.Instant;
import java.util.UUID;

public interface MerchantRefundService {

    MerchantRefundDetailResponse createRefund(
            UUID merchantUserId,
            UUID transactionId,
            String idempotencyKey,
            CreateRefundRequestDto request,
            String clientIp,
            String userAgent
    );

    MerchantPaymentPageResponse getMerchantPayments(
            UUID merchantUserId,
            TransactionStatus status,
            Instant from,
            Instant to,
            String q,
            Pageable pageable
    );

    MerchantPaymentDetailResponse getMerchantPayment(UUID merchantUserId, UUID transactionId);

    MerchantRefundPageResponse getMerchantRefunds(UUID merchantUserId, Pageable pageable);

    MerchantSummaryResponse getMerchantSummary(UUID merchantUserId);
}
