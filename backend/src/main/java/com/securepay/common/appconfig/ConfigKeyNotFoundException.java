package com.securepay.common.appconfig;

public class ConfigKeyNotFoundException extends RuntimeException {
    public ConfigKeyNotFoundException(String message) {
        super(message);
    }
}
