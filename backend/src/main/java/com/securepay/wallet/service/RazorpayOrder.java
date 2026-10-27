package com.securepay.wallet.service;

public record RazorpayOrder(
        String id,
        long amount,
        String currency,
        String status
) {
}
