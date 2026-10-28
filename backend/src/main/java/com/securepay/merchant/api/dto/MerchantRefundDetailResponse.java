package com.securepay.merchant.api.dto;

import java.time.Instant;
import java.util.UUID;

public record MerchantRefundDetailResponse(
        UUID id,
        UUID originalTransactionId,
        UUID refundTransactionId,
        String customerName,
        String maskedCustomerEmail,
        Long amountMinor,
        String reason,
        String notes,
        String status,
        Instant createdAt
) {
}
