package com.securepay.merchant.service.exception;

public class RefundExceedsRefundableException extends RuntimeException {
    public RefundExceedsRefundableException(String message) {
        super(message);
    }
}
