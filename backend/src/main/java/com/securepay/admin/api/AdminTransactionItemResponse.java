package com.securepay.admin.api;

import com.securepay.wallet.domain.Transaction;
import com.securepay.wallet.domain.TransactionStatus;
import com.securepay.wallet.domain.TransactionType;

import java.time.Instant;
import java.util.UUID;

public record AdminTransactionItemResponse(
        UUID id,
        TransactionType type,
        TransactionStatus status,
        UUID userId,
        UUID counterpartyUserId,
        long amountMinor,
        String currency,
        String reference,
        Instant createdAt,
        Instant updatedAt
) {
    public static AdminTransactionItemResponse from(Transaction t) {
        return new AdminTransactionItemResponse(
                t.getId(),
                t.getType(),
                t.getStatus(),
                t.getUserId(),
                t.getCounterpartyUserId(),
                t.getAmountMinor(),
                t.getCurrency(),
                t.getReference(),
                t.getCreatedAt(),
                t.getUpdatedAt()
        );
    }
}
