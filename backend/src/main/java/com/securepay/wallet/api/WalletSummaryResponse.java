package com.securepay.wallet.api;

public record WalletSummaryResponse(
        long balanceMinor,
        String currency,
        long totalTopupsMinor,
        long pendingTopupsCount
) {
}
