package com.securepay.identity.api;

import com.securepay.identity.domain.AccountType;

public record RegisterResponse(
        String id,
        String email,
        String fullName,
        AccountType accountType,
        String message
) {
}
