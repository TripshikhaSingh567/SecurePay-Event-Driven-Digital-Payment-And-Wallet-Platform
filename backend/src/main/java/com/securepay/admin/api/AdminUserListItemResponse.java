package com.securepay.admin.api;

import java.time.Instant;

public record AdminUserListItemResponse(
        String id,
        String fullName,
        String email,
        String accountType,
        String status,
        Instant createdAt,
        long walletBalanceMinor
) {
}
