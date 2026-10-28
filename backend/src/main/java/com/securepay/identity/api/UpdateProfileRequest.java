package com.securepay.identity.api;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdateProfileRequest(
        @NotBlank(message = "Full name cannot be blank")
        @Size(min = 2, max = 80, message = "Full name must be between 2 and 80 characters")
        String fullName
) {}
