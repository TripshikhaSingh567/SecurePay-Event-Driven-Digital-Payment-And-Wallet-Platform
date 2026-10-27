package com.securepay.fraud.domain;

public class FraudAlertNotFoundException extends RuntimeException {
    public FraudAlertNotFoundException(String message) {
        super(message);
    }
}
