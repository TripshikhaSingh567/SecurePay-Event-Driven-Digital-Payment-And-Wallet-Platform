package com.securepay.identity.api;

public class IdentityProviderUnavailableException extends RuntimeException {
    public IdentityProviderUnavailableException(String message) {
        super(message);
    }
}
