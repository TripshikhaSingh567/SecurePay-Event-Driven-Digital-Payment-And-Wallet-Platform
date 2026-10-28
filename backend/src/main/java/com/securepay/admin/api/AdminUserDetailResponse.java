package com.securepay.admin.api;

import java.time.Instant;

public record AdminUserDetailResponse(
        ProfileData profile,
        long walletBalanceMinor,
        long transactionCount,
        long openAlertCount
) {
    public record ProfileData(
            String id,
            String fullName,
            String email,
            String accountType,
            String status,
            Instant createdAt,
            Instant updatedAt
    ) {}
}
