package com.securepay.merchant.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public record CreateRefundRequestDto(
        @NotNull(message = "amountMinor is required")
        @Positive(message = "amountMinor must be positive")
        Long amountMinor,

        @NotBlank(message = "reason is required")
        @Size(max = 200, message = "reason cannot exceed 200 characters")
        String reason,

        @Size(max = 500, message = "notes cannot exceed 500 characters")
        String notes
) {
}
