package com.securepay.merchant.api.dto;

import java.time.Instant;
import java.util.UUID;

public record MerchantRefundItemResponse(
        UUID id,
        Long amountMinor,
        String reason,
        String notes,
        String status,
        Instant createdAt
) {
}
