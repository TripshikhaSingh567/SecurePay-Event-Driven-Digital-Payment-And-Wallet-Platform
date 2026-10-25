package com.securepay.common.api;

public record ErrorResponse(
        int status,
        String code,
        String message,
        String correlationId
) {
}
