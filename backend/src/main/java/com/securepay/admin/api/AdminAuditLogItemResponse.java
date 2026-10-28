package com.securepay.admin.api;

import com.securepay.audit.domain.AuditLog;

import java.time.Instant;

public record AdminAuditLogItemResponse(
        Long id,
        String actor,
        String action,
        String resourceType,
        String resourceId,
        String outcome,
        String correlationId,
        String details,
        Instant createdAt
) {
    public static AdminAuditLogItemResponse from(AuditLog log) {
        return new AdminAuditLogItemResponse(
                log.getId(),
                log.getUserId(),
                log.getAction(),
                log.getResourceType(),
                log.getResourceId(),
                log.getOutcome(),
                log.getCorrelationId(),
                maskDetails(log.getDetails()),
                log.getCreatedAt()
        );
    }

    private static String maskDetails(String details) {
        if (details == null) {
            return null;
        }
        return details
                .replaceAll("(?i)(password|secret|token|totp|pin|cvv)\\s*[:=]\\s*[^\\s,;]+", "$1=[REDACTED]")
                .replaceAll("Bearer\\s+[A-Za-z0-9-_=.]+", "Bearer [REDACTED]");
    }
}
