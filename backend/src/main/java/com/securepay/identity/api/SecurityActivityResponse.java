package com.securepay.identity.api;

import java.time.Instant;

public record SecurityActivityResponse(
        Long id,
        String eventType,
        String outcome,
        String ip,
        Instant createdAt
) {}
