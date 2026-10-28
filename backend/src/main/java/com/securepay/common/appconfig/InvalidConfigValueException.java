package com.securepay.common.appconfig;

public class InvalidConfigValueException extends RuntimeException {
    public InvalidConfigValueException(String message) {
        super(message);
    }
}
