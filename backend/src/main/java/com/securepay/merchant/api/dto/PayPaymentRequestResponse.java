package com.securepay.merchant.api.dto;

import java.util.UUID;

public record PayPaymentRequestResponse(
        UUID transactionId,
        String status
) {
}
