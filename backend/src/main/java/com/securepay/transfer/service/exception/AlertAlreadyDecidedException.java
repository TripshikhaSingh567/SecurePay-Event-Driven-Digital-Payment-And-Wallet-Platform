package com.securepay.transfer.service.exception;

public class AlertAlreadyDecidedException extends RuntimeException {
    public AlertAlreadyDecidedException(String message) {
        super(message);
    }
}
