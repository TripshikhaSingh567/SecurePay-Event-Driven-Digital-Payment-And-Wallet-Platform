package com.securepay.wallet.api;

import java.time.Instant;
import java.util.UUID;

public record TransactionItemResponse(
        UUID id,
        String type,
        String status,
        long amountMinor,
        String currency,
        String direction,
        String reference,
        String counterpartyName,
        Instant createdAt
) {
}
