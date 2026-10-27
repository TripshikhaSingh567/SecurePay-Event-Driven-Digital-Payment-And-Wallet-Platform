package com.securepay.ledger.service;

public class LedgerAccountNotFoundException extends RuntimeException {
    public LedgerAccountNotFoundException(String message) {
        super(message);
    }
}
