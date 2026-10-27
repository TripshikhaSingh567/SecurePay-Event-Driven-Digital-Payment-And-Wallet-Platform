package com.securepay.admin.service;

import com.securepay.admin.api.AdminFraudAlertPageResponse;
import com.securepay.admin.api.AdminFraudAlertResponse;
import com.securepay.admin.api.AdminFraudDecisionRequest;
import com.securepay.fraud.domain.FraudAlertStatus;
import org.springframework.data.domain.Pageable;

import java.util.UUID;

public interface AdminFraudAlertService {

    AdminFraudAlertPageResponse getFraudAlerts(FraudAlertStatus status, Pageable pageable);

    AdminFraudAlertResponse getFraudAlert(UUID alertId);

    AdminFraudAlertResponse approveAlert(UUID adminUserId, UUID alertId, AdminFraudDecisionRequest request, String clientIp, String userAgent);

    AdminFraudAlertResponse rejectAlert(UUID adminUserId, UUID alertId, AdminFraudDecisionRequest request, String clientIp, String userAgent);
}
