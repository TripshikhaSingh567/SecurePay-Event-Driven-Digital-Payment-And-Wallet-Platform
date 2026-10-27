package com.securepay.ledger.repo;

import com.securepay.ledger.domain.LedgerJournal;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface LedgerJournalRepository extends JpaRepository<LedgerJournal, UUID> {
}
