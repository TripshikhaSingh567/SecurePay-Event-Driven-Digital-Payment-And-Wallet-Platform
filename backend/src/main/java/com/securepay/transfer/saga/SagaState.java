package com.securepay.transfer.saga;

public enum SagaState {
    INITIATED,
    RISK_PENDING,
    APPROVED,
    HELD_FOR_REVIEW,
    COMPLETED,
    REVERSED,
    FAILED
}
