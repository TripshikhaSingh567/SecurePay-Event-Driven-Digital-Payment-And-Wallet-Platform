package com.securepay.transfer.service.exception;

public class DuplicateBeneficiaryException extends RuntimeException {
    public DuplicateBeneficiaryException(String message) {
        super(message);
    }
}
