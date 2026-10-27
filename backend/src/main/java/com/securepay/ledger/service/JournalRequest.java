package com.securepay.ledger.service;

import java.util.List;
import java.util.UUID;

public record JournalRequest(
        UUID transactionId,
        String kind,
        List<JournalEntryRequest> entries
) {
    public JournalRequest {
        if (transactionId == null) {
            throw new IllegalArgumentException("transactionId cannot be null");
        }
        if (kind == null || kind.isBlank()) {
            throw new IllegalArgumentException("kind cannot be null or blank");
        }
        if (entries == null || entries.isEmpty()) {
            throw new IllegalArgumentException("entries cannot be empty");
        }
    }
}
