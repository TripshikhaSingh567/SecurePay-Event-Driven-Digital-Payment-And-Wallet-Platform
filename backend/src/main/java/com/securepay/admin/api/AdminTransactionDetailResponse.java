package com.securepay.admin.api;

import com.securepay.fraud.domain.FraudAlert;
import com.securepay.ledger.domain.LedgerEntry;
import com.securepay.ledger.domain.LedgerJournal;
import com.securepay.wallet.domain.Transaction;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record AdminTransactionDetailResponse(
        AdminTransactionItemResponse transaction,
        List<LedgerEntryData> ledgerEntries,
        FraudAlertData fraudAlert,
        List<AdminAuditLogItemResponse> auditLogs
) {
    public record LedgerEntryData(
            UUID entryId,
            UUID journalId,
            String journalKind,
            UUID accountId,
            String direction,
            long amountMinor,
            Instant createdAt
    ) {}

    public record FraudAlertData(
            UUID alertId,
            UUID transactionId,
            int riskScore,
            String severity,
            String status,
            String triggeredRules,
            Instant createdAt,
            Instant decidedAt,
            String decisionNote
    ) {
        public static FraudAlertData from(FraudAlert a) {
            if (a == null) return null;
            return new FraudAlertData(
                    a.getId(),
                    a.getTransactionId(),
                    a.getRiskScore(),
                    a.getSeverity() != null ? a.getSeverity().name() : null,
                    a.getStatus() != null ? a.getStatus().name() : null,
                    a.getTriggeredRules(),
                    a.getCreatedAt(),
                    a.getDecidedAt(),
                    a.getDecisionNote()
            );
        }
    }
}
