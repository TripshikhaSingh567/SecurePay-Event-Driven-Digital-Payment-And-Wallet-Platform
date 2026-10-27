package com.securepay.transfer.service.exception;

public class RecipientNotAvailableException extends RuntimeException {
    public RecipientNotAvailableException(String message) {
        super(message);
    }
}
