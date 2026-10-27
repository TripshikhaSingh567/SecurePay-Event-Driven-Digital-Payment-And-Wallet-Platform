package com.securepay.wallet.api;

import java.util.UUID;

public record WalletResponse(
        UUID id,
        long balanceMinor,
        String currency
) {
}
