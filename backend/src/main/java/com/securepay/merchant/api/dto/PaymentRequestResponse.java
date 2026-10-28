package com.securepay.merchant.api.dto;

import java.time.Instant;
import java.util.UUID;

public record PaymentRequestResponse(
        UUID id,
        String code,
        Long amountMinor,
        String currency,
        String reference,
        String description,
        String status,
        Instant expiresAt,
        Instant createdAt
) {
}
