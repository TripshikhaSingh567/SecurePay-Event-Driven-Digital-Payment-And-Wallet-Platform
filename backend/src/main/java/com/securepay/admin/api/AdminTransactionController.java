package com.securepay.admin.api;

import com.securepay.audit.domain.AuditLog;
import com.securepay.audit.repo.AuditLogRepository;
import com.securepay.fraud.domain.FraudAlert;
import com.securepay.fraud.repo.FraudAlertRepository;
import com.securepay.ledger.domain.LedgerJournal;
import com.securepay.ledger.repo.LedgerJournalRepository;
import com.securepay.wallet.domain.Transaction;
import com.securepay.wallet.domain.TransactionStatus;
import com.securepay.wallet.domain.TransactionType;
import com.securepay.wallet.repo.TransactionRepository;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin/transactions")
public class AdminTransactionController {

    private final TransactionRepository transactionRepository;
    private final LedgerJournalRepository ledgerJournalRepository;
    private final FraudAlertRepository fraudAlertRepository;
    private final AuditLogRepository auditLogRepository;

    public AdminTransactionController(
            TransactionRepository transactionRepository,
            LedgerJournalRepository ledgerJournalRepository,
            FraudAlertRepository fraudAlertRepository,
            AuditLogRepository auditLogRepository
    ) {
        this.transactionRepository = transactionRepository;
        this.ledgerJournalRepository = ledgerJournalRepository;
        this.fraudAlertRepository = fraudAlertRepository;
        this.auditLogRepository = auditLogRepository;
    }

    @GetMapping
    public ResponseEntity<Page<AdminTransactionItemResponse>> getTransactions(
            @RequestParam(required = false) TransactionType type,
            @RequestParam(required = false) TransactionStatus status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        Specification<Transaction> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (type != null) {
                predicates.add(cb.equal(root.get("type"), type));
            }

            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }

            if (from != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), from));
            }

            if (to != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), to));
            }

            if (q != null && !q.isBlank()) {
                String term = "%" + q.trim().toLowerCase() + "%";
                try {
                    UUID searchUuid = UUID.fromString(q.trim());
                    predicates.add(cb.or(
                            cb.equal(root.get("id"), searchUuid),
                            cb.equal(root.get("userId"), searchUuid)
                    ));
                } catch (IllegalArgumentException notUuid) {
                    // search by reference
                    predicates.add(cb.like(cb.lower(root.get("reference")), term));
                }
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Pageable pageable = PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 100), Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<Transaction> txPage = transactionRepository.findAll(spec, pageable);

        Page<AdminTransactionItemResponse> responsePage = txPage.map(AdminTransactionItemResponse::from);

        return ResponseEntity.ok(responsePage);
    }

    @GetMapping("/{id}")
    public ResponseEntity<AdminTransactionDetailResponse> getTransactionDetail(@PathVariable UUID id) {
        Transaction tx = transactionRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Transaction not found"));

        // 1. Ledger entries
        List<LedgerJournal> journals = ledgerJournalRepository.findByTransactionIdOrderByCreatedAtAsc(id);
        List<AdminTransactionDetailResponse.LedgerEntryData> entryDataList = new ArrayList<>();
        for (LedgerJournal journal : journals) {
            if (journal.getEntries() != null) {
                journal.getEntries().forEach(entry -> entryDataList.add(new AdminTransactionDetailResponse.LedgerEntryData(
                        entry.getId(),
                        journal.getId(),
                        journal.getKind(),
                        entry.getAccount() != null ? entry.getAccount().getId() : null,
                        entry.getDirection() != null ? entry.getDirection().name() : null,
                        entry.getAmountMinor(),
                        entry.getCreatedAt()
                )));
            }
        }

        // 2. Fraud alert (if any)
        Optional<FraudAlert> alertOpt = fraudAlertRepository.findByTransactionId(id);
        AdminTransactionDetailResponse.FraudAlertData fraudAlertData = alertOpt
                .map(AdminTransactionDetailResponse.FraudAlertData::from)
                .orElse(null);

        // 3. Related audit logs
        List<AuditLog> auditLogs = auditLogRepository.findByResourceTypeAndResourceIdOrderByCreatedAtDesc("TRANSACTION", id.toString());
        List<AdminAuditLogItemResponse> auditLogDataList = auditLogs.stream()
                .map(AdminAuditLogItemResponse::from)
                .toList();

        AdminTransactionDetailResponse response = new AdminTransactionDetailResponse(
                AdminTransactionItemResponse.from(tx),
                entryDataList,
                fraudAlertData,
                auditLogDataList
        );

        return ResponseEntity.ok(response);
    }
}
