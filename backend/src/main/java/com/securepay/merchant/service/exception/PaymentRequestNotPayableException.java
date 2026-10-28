package com.securepay.merchant.service.exception;

public class PaymentRequestNotPayableException extends RuntimeException {
    public PaymentRequestNotPayableException(String message) {
        super(message);
    }
}
