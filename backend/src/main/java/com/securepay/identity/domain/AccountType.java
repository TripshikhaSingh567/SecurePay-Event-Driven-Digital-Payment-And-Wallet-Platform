package com.securepay.identity.domain;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import com.securepay.identity.api.InvalidAccountTypeException;

public enum AccountType {
    CUSTOMER,
    MERCHANT;

    @JsonCreator
    public static AccountType fromString(String value) {
        if (value != null) {
            for (AccountType type : values()) {
                if (type.name().equalsIgnoreCase(value.trim())) {
                    return type;
                }
            }
        }
        throw new InvalidAccountTypeException("Invalid account type: " + value + ". Allowed values: CUSTOMER, MERCHANT");
    }

    @JsonValue
    public String toValue() {
        return name();
    }
}
