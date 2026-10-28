package com.securepay.admin.api;

import jakarta.validation.constraints.NotBlank;

public record UpdateConfigRequest(
        @NotBlank(message = "Config value is required")
        String value
) {}
