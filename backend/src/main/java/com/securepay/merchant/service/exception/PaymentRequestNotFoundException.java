package com.securepay.merchant.service.exception;

public class PaymentRequestNotFoundException extends RuntimeException {
    public PaymentRequestNotFoundException(String message) {
        super(message);
    }
}
