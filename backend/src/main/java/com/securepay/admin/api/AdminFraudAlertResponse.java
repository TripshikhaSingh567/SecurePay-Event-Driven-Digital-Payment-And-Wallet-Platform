package com.securepay.admin.api;

import com.securepay.fraud.domain.FraudAlertStatus;
import com.securepay.fraud.domain.FraudSeverity;

import java.time.Instant;
import java.util.UUID;

public record AdminFraudAlertResponse(
        UUID id,
        UUID transactionId,
        long amountMinor,
        String currency,
        UUID senderUserId,
        String senderName,
        String senderEmailMasked,
        UUID recipientUserId,
        String recipientName,
        String recipientEmailMasked,
        int riskScore,
        FraudSeverity severity,
        Object triggeredRules,
        FraudAlertStatus status,
        UUID decidedBy,
        Instant decidedAt,
        String decisionNote,
        Instant createdAt
) {}
