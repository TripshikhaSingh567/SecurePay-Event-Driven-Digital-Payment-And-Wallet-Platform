package com.securepay.merchant.service.exception;

public class PaymentRequestExpiredException extends RuntimeException {
    public PaymentRequestExpiredException(String message) {
        super(message);
    }
}
