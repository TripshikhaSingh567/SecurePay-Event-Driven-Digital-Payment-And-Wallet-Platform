package com.securepay.admin.api;

import java.time.Instant;

public record AdminHealthResponse(
        String status,
        ComponentHealth database,
        ComponentHealth kafka,
        OutboxHealth outbox,
        DeadLetterHealth deadLetter,
        OperationsHealth operations,
        SystemInfo system
) {
    public record ComponentHealth(
            String status,
            Long latencyMs,
            String details
    ) {}

    public record OutboxHealth(
            String status,
            long unsentCount,
            long failedCount,
            Long oldestAgeSeconds
    ) {}

    public record DeadLetterHealth(
            String status,
            long countLast24Hours
    ) {}

    public record OperationsHealth(
            long pendingTopupsOlderThan10Min,
            long heldTransfersCount,
            long openFraudAlertsCount,
            Instant lastFraudEvaluationAt,
            Instant lastReconciliationRunAt
    ) {}

    public record SystemInfo(
            String version,
            long uptimeSeconds
    ) {}
}
