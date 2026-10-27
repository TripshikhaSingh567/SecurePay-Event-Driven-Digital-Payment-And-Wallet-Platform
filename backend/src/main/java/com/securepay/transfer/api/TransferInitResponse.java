package com.securepay.transfer.api;

import com.securepay.transfer.saga.SagaState;
import com.securepay.wallet.domain.TransactionStatus;
import java.util.UUID;

public record TransferInitResponse(
        UUID transactionId,
        TransactionStatus status,
        SagaState sagaState,
        long amountMinor,
        String currency
) {}
