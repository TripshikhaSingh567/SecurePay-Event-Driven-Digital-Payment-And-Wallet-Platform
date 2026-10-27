package com.securepay.transfer.beneficiary.api;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateBeneficiaryRequest(
        @NotBlank(message = "Recipient email is required")
        @Email(message = "Must be a valid email format")
        String email,

        @Size(max = 100, message = "Nickname cannot exceed 100 characters")
        String nickname
) {}
