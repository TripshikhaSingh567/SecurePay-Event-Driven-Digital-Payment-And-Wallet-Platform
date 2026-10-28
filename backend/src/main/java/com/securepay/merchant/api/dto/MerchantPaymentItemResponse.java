package com.securepay.merchant.api.dto;

import java.time.Instant;
import java.util.UUID;

public record MerchantPaymentItemResponse(
        UUID id,
        String customerName,
        String maskedCustomerEmail,
        Long amountMinor,
        Long refundedMinor,
        Long refundableMinor,
        String status,
        String reference,
        Instant createdAt
) {
}
