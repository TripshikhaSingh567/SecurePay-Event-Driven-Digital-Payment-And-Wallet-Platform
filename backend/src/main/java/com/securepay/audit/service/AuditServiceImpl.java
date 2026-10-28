package com.securepay.audit.service;

import com.securepay.audit.domain.AuditLog;
import com.securepay.audit.repo.AuditLogRepository;
import com.securepay.common.api.CorrelationIdFilter;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuditServiceImpl implements AuditService {

    private final AuditLogRepository auditLogRepository;

    public AuditServiceImpl(AuditLogRepository auditLogRepository) {
        this.auditLogRepository = auditLogRepository;
    }

    @Override
    @Transactional
    public void record(
            String userId,
            String action,
            String resourceType,
            String resourceId,
            String ipAddress,
            String userAgent,
            String details
    ) {
        record(userId, action, resourceType, resourceId, "SUCCESS", CorrelationIdFilter.getCorrelationId(), ipAddress, userAgent, details);
    }

    @Override
    @Transactional
    public void record(
            String userId,
            String action,
            String resourceType,
            String resourceId,
            String outcome,
            String correlationId,
            String ipAddress,
            String userAgent,
            String details
    ) {
        String effectiveCorrelationId = correlationId != null && !correlationId.isBlank()
                ? correlationId
                : CorrelationIdFilter.getCorrelationId();

        String effectiveOutcome = outcome != null && !outcome.isBlank() ? outcome : "SUCCESS";
        String sanitizedDetails = sanitize(details);

        AuditLog logEntry = new AuditLog(
                userId,
                action,
                resourceType,
                resourceId,
                effectiveOutcome,
                effectiveCorrelationId,
                ipAddress,
                userAgent,
                sanitizedDetails
        );
        auditLogRepository.save(logEntry);
    }

    private String sanitize(String text) {
        if (text == null) {
            return null;
        }
        return text
                .replaceAll("(?i)(password|secret|token|totp|pin|cvv)\\s*[:=]\\s*[^\\s,;]+", "$1=[REDACTED]")
                .replaceAll("Bearer\\s+[A-Za-z0-9-_=.]+", "Bearer [REDACTED]");
    }
}
