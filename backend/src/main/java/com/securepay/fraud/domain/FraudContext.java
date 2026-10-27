package com.securepay.fraud.domain;

public record FraudContext(
        long amountMinor,
        int transfersInVelocityWindowCount,
        long aggregateTransfers24hMinor,
        int failedTopups24hCount,
        boolean isFirstTransferToRecipient
) {}
