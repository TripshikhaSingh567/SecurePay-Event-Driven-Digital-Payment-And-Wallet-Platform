package com.securepay.merchant.api.dto;

import java.time.Instant;

public record CustomerPaymentRequestResponse(
        String code,
        String merchantName,
        Long amountMinor,
        String currency,
        String reference,
        String description,
        String status,
        Instant expiresAt
) {
}
