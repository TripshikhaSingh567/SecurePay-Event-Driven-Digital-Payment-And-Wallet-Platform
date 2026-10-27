package com.securepay.wallet.service;

public record RazorpayPayment(
        String id,
        String orderId,
        long amount,
        String status,
        String method
) {
}
