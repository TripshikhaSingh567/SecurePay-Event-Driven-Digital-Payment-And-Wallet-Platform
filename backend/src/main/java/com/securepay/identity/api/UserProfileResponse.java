package com.securepay.identity.api;

import com.securepay.identity.domain.AccountType;
import java.time.Instant;
import java.util.UUID;

public record UserProfileResponse(
        UUID id,
        String email,
        String fullName,
        AccountType accountType,
        Instant createdAt,
        Instant updatedAt,
        Boolean mfaEnabled
) {}
