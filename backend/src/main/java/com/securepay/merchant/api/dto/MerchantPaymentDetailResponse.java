package com.securepay.merchant.api.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record MerchantPaymentDetailResponse(
        UUID id,
        String customerName,
        String maskedCustomerEmail,
        Long amountMinor,
        Long refundedMinor,
        Long refundableMinor,
        String status,
        String reference,
        String paymentRequestReference,
        List<MerchantRefundItemResponse> refunds,
        Instant createdAt
) {
}
