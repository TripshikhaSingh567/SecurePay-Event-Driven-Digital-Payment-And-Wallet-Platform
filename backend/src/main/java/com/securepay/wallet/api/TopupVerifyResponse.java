package com.securepay.wallet.api;

import java.util.UUID;

public record TopupVerifyResponse(
        UUID transactionId,
        String status,
        long balanceMinor,
        String currency
) {
}
