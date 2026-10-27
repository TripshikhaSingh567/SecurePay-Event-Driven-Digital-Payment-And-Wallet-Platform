package com.securepay.wallet.api;

import jakarta.validation.constraints.NotNull;

public record TopupInitRequest(
        @NotNull(message = "amountMinor is required")
        Long amountMinor
) {
}
