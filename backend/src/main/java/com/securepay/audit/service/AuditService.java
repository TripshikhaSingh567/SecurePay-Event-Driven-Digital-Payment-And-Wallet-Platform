package com.securepay.audit.service;

public interface AuditService {

    void record(
            String userId,
            String action,
            String resourceType,
            String resourceId,
            String ipAddress,
            String userAgent,
            String details
    );

    void record(
            String userId,
            String action,
            String resourceType,
            String resourceId,
            String outcome,
            String correlationId,
            String ipAddress,
            String userAgent,
            String details
    );
}
