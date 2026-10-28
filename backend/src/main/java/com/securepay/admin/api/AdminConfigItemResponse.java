package com.securepay.admin.api;

import java.time.Instant;

public record AdminConfigItemResponse(
        String configKey,
        String configValue,
        String description,
        String updatedBy,
        Instant updatedAt
) {}
