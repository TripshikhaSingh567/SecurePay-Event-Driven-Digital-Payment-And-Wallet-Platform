package com.securepay.wallet.api;

import java.util.UUID;

public record TopupInitResponse(
        UUID transactionId,
        String razorpayOrderId,
        long amountMinor,
        String currency,
        String razorpayKeyId
) {
}
