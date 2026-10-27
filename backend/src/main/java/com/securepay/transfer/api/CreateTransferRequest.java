package com.securepay.transfer.api;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;

public record CreateTransferRequest(
        @NotNull(message = "Beneficiary ID is required")
        UUID beneficiaryId,

        @NotNull(message = "Amount is required")
        Long amountMinor,

        @Size(max = 140, message = "Note cannot exceed 140 characters")
        String note
) {}
