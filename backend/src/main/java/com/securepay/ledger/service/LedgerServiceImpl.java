package com.securepay.ledger.service;

import com.securepay.ledger.domain.EntryDirection;
import com.securepay.ledger.domain.LedgerAccount;
import com.securepay.ledger.domain.LedgerAccountType;
import com.securepay.ledger.domain.LedgerEntry;
import com.securepay.ledger.domain.LedgerJournal;
import com.securepay.ledger.repo.LedgerAccountRepository;
import com.securepay.ledger.repo.LedgerEntryRepository;
import com.securepay.ledger.repo.LedgerJournalRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class LedgerServiceImpl implements LedgerService {

    private static final Logger log = LoggerFactory.getLogger(LedgerServiceImpl.class);

    private final LedgerAccountRepository accountRepository;
    private final LedgerJournalRepository journalRepository;
    private final LedgerEntryRepository entryRepository;

    public LedgerServiceImpl(
            LedgerAccountRepository accountRepository,
            LedgerJournalRepository journalRepository,
            LedgerEntryRepository entryRepository
    ) {
        this.accountRepository = accountRepository;
        this.journalRepository = journalRepository;
        this.entryRepository = entryRepository;
    }

    @Override
    @Transactional
    public LedgerAccount getOrCreateWalletAccount(UUID userId) {
        Optional<LedgerAccount> existing = accountRepository.findByOwnerUserId(userId);
        if (existing.isPresent()) {
            return existing.get();
        }

        LedgerAccount account = new LedgerAccount(
                UUID.randomUUID(),
                LedgerAccountType.WALLET,
                null,
                userId,
                "INR"
        );
        try {
            return accountRepository.save(account);
        } catch (DataIntegrityViolationException e) {
            log.warn("Concurrent creation of wallet account for user: {}, loading existing", userId);
            return accountRepository.findByOwnerUserId(userId)
                    .orElseThrow(() -> new IllegalStateException("Failed to retrieve wallet account for user: " + userId));
        }
    }

    @Override
    @Transactional(readOnly = true)
    public LedgerAccount getWalletAccount(UUID userId) {
        return accountRepository.findByOwnerUserId(userId)
                .orElseThrow(() -> new LedgerAccountNotFoundException("Wallet account not found for user: " + userId));
    }

    @Override
    @Transactional(readOnly = true)
    public LedgerAccount getSystemAccount(String code) {
        return accountRepository.findByCode(code)
                .orElseThrow(() -> new LedgerAccountNotFoundException("System account not found for code: " + code));
    }

    @Override
    @Transactional
    public LedgerJournal post(JournalRequest request) {
        long totalDebit = 0L;
        long totalCredit = 0L;

        for (JournalEntryRequest entry : request.entries()) {
            if (entry.direction() == EntryDirection.DEBIT) {
                totalDebit += entry.amountMinor();
            } else if (entry.direction() == EntryDirection.CREDIT) {
                totalCredit += entry.amountMinor();
            }
        }

        if (totalDebit == 0 || totalDebit != totalCredit) {
            throw new UnbalancedJournalException(
                    "Unbalanced journal request: totalDebit=" + totalDebit + ", totalCredit=" + totalCredit
            );
        }

        // Lock all affected accounts in ascending UUID order to avoid deadlocks
        List<UUID> distinctAccountIds = request.entries().stream()
                .map(JournalEntryRequest::accountId)
                .distinct()
                .sorted()
                .toList();

        List<LedgerAccount> lockedAccounts = accountRepository.findByIdInOrderByIdAscForUpdate(distinctAccountIds);
        Map<UUID, LedgerAccount> accountMap = lockedAccounts.stream()
                .collect(Collectors.toMap(LedgerAccount::getId, Function.identity()));

        for (UUID accountId : distinctAccountIds) {
            if (!accountMap.containsKey(accountId)) {
                throw new LedgerAccountNotFoundException("Ledger account not found for ID: " + accountId);
            }
        }

        // Apply debits and credits and update balances
        for (JournalEntryRequest entryReq : request.entries()) {
            LedgerAccount account = accountMap.get(entryReq.accountId());
            long currentBalance = account.getBalanceMinor();
            long newBalance;

            if (entryReq.direction() == EntryDirection.CREDIT) {
                newBalance = currentBalance + entryReq.amountMinor();
            } else {
                newBalance = currentBalance - entryReq.amountMinor();
                if (account.getType() == LedgerAccountType.WALLET && newBalance < 0) {
                    throw new InsufficientFundsException(
                            "Insufficient funds in wallet account " + account.getId() + ": current=" + currentBalance + ", required=" + entryReq.amountMinor()
                    );
                }
            }

            account.setBalanceMinor(newBalance);
            account.setUpdatedAt(Instant.now());
        }

        accountRepository.saveAll(lockedAccounts);

        // Persist journal and cascade entries
        LedgerJournal journal = new LedgerJournal(UUID.randomUUID(), request.transactionId(), request.kind());
        for (JournalEntryRequest entryReq : request.entries()) {
            LedgerAccount account = accountMap.get(entryReq.accountId());
            LedgerEntry entry = new LedgerEntry(
                    UUID.randomUUID(),
                    journal,
                    account,
                    entryReq.direction(),
                    entryReq.amountMinor()
            );
            journal.addEntry(entry);
        }

        journal = journalRepository.save(journal);

        log.info("Posted ledger journal {} for transaction {} with {} entries",
                journal.getId(), request.transactionId(), journal.getEntries().size());

        return journal;
    }
}
