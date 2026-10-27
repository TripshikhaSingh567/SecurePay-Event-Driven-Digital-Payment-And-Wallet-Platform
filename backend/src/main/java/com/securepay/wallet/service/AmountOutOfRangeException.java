package com.securepay.wallet.service;

public class AmountOutOfRangeException extends RuntimeException {
    public AmountOutOfRangeException(String message) {
        super(message);
    }
}
