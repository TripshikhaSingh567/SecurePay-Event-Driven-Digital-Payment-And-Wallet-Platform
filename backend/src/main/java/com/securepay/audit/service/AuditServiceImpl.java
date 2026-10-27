package com.securepay.audit.service;

import com.securepay.audit.domain.AuditLog;
import com.securepay.audit.repo.AuditLogRepository;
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
        AuditLog logEntry = new AuditLog(
                userId,
                action,
                resourceType,
                resourceId,
                ipAddress,
                userAgent,
                details
        );
        auditLogRepository.save(logEntry);
    }
}
