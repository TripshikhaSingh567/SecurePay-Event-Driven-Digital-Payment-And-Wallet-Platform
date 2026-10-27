package com.securepay.ledger.service;

import com.securepay.ledger.domain.LedgerAccount;
import com.securepay.ledger.domain.LedgerJournal;

import java.util.UUID;

public interface LedgerService {

    LedgerAccount getOrCreateWalletAccount(UUID userId);

    LedgerAccount getWalletAccount(UUID userId);

    LedgerAccount getSystemAccount(String code);

    LedgerJournal post(JournalRequest request);
}
