package com.securepay.ledger.repo;

import com.securepay.ledger.domain.LedgerJournal;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface LedgerJournalRepository extends JpaRepository<LedgerJournal, UUID> {

    List<LedgerJournal> findByTransactionIdOrderByCreatedAtAsc(UUID transactionId);
}
