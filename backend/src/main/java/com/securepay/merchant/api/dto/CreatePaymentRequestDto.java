package com.securepay.merchant.api.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public record CreatePaymentRequestDto(
        @NotNull(message = "amountMinor is required")
        @Positive(message = "amountMinor must be positive")
        Long amountMinor,

        @NotBlank(message = "reference is required")
        @Size(max = 80, message = "reference cannot exceed 80 characters")
        String reference,

        @Size(max = 140, message = "description cannot exceed 140 characters")
        String description,

        @Min(value = 5, message = "expiresInMinutes must be at least 5")
        @Max(value = 1440, message = "expiresInMinutes cannot exceed 1440 (24 hours)")
        Integer expiresInMinutes
) {
    public int resolveExpiresInMinutes() {
        return expiresInMinutes != null ? expiresInMinutes : 60;
    }
}
