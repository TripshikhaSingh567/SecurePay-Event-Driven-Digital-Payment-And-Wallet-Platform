package com.securepay.ledger.service;

import com.securepay.ledger.domain.EntryDirection;

import java.util.UUID;

public record JournalEntryRequest(
        UUID accountId,
        EntryDirection direction,
        long amountMinor
) {
    public JournalEntryRequest {
        if (accountId == null) {
            throw new IllegalArgumentException("accountId cannot be null");
        }
        if (direction == null) {
            throw new IllegalArgumentException("direction cannot be null");
        }
        if (amountMinor <= 0) {
            throw new IllegalArgumentException("amountMinor must be positive");
        }
    }
}
