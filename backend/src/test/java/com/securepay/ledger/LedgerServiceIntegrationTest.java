package com.securepay.ledger;

import com.securepay.TestcontainersConfiguration;
import com.securepay.identity.domain.AccountType;
import com.securepay.identity.domain.UserProfile;
import com.securepay.identity.repo.UserProfileRepository;
import com.securepay.identity.service.KeycloakAdminClient;
import com.securepay.ledger.domain.EntryDirection;
import com.securepay.ledger.domain.LedgerAccount;
import com.securepay.ledger.repo.LedgerAccountRepository;
import com.securepay.ledger.service.InsufficientFundsException;
import com.securepay.ledger.service.JournalEntryRequest;
import com.securepay.ledger.service.JournalRequest;
import com.securepay.ledger.service.LedgerService;
import com.securepay.ledger.service.UnbalancedJournalException;
import com.securepay.wallet.domain.Transaction;
import com.securepay.wallet.domain.TransactionStatus;
import com.securepay.wallet.domain.TransactionType;
import com.securepay.wallet.repo.TransactionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
class LedgerServiceIntegrationTest {

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @MockitoBean
    private KeycloakAdminClient keycloakAdminClient;

    @Autowired
    private LedgerService ledgerService;

    @Autowired
    private LedgerAccountRepository ledgerAccountRepository;

    @Autowired
    private UserProfileRepository userProfileRepository;

    @Autowired
    private TransactionRepository transactionRepository;

    private UUID userId;
    private LedgerAccount walletAccount;
    private LedgerAccount clearingAccount;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        UserProfile profile = new UserProfile(
                userId,
                "ledger_test_" + userId + "@securepay.local",
                "Ledger Test User",
                AccountType.CUSTOMER,
                "ACTIVE",
                true,
                Instant.now(),
                Instant.now()
        );
        userProfileRepository.save(profile);
        walletAccount = ledgerService.getOrCreateWalletAccount(userId);
        clearingAccount = ledgerService.getSystemAccount("RAZORPAY_CLEARING");
    }

    @Test
    @DisplayName("Unbalanced journal where debits != credits is rejected")
    void testUnbalancedJournalRejected() {
        UUID txId = UUID.randomUUID();
        JournalRequest unbalancedRequest = new JournalRequest(
                txId,
                "TEST_UNBALANCED",
                List.of(
                        new JournalEntryRequest(clearingAccount.getId(), EntryDirection.DEBIT, 5000L),
                        new JournalEntryRequest(walletAccount.getId(), EntryDirection.CREDIT, 4000L) // 5000 != 4000
                )
        );

        assertThatThrownBy(() -> ledgerService.post(unbalancedRequest))
                .isInstanceOf(UnbalancedJournalException.class)
                .hasMessageContaining("Unbalanced journal request");
    }

    @Test
    @DisplayName("Balanced journal updates account balances correctly")
    void testBalancedJournalUpdatesBalances() {
        Transaction tx = new Transaction(
                UUID.randomUUID(),
                TransactionType.TOPUP,
                TransactionStatus.PENDING,
                userId,
                null,
                15000L,
                "INR",
                "Test Top-up"
        );
        tx = transactionRepository.save(tx);

        long initialWalletBalance = ledgerService.getWalletAccount(userId).getBalanceMinor();
        long initialClearingBalance = ledgerService.getSystemAccount("RAZORPAY_CLEARING").getBalanceMinor();

        JournalRequest request = new JournalRequest(
                tx.getId(),
                "TOPUP",
                List.of(
                        new JournalEntryRequest(clearingAccount.getId(), EntryDirection.DEBIT, 15000L),
                        new JournalEntryRequest(walletAccount.getId(), EntryDirection.CREDIT, 15000L)
                )
        );

        ledgerService.post(request);

        LedgerAccount updatedWallet = ledgerService.getWalletAccount(userId);
        LedgerAccount updatedClearing = ledgerService.getSystemAccount("RAZORPAY_CLEARING");

        assertThat(updatedWallet.getBalanceMinor()).isEqualTo(initialWalletBalance + 15000L);
        assertThat(updatedClearing.getBalanceMinor()).isEqualTo(initialClearingBalance - 15000L);
    }

    @Test
    @DisplayName("Wallet balance cannot go negative: InsufficientFundsException is thrown")
    void testWalletBalanceCannotGoNegative() {
        Transaction tx = new Transaction(
                UUID.randomUUID(),
                TransactionType.TOPUP,
                TransactionStatus.PENDING,
                userId,
                null,
                5000L,
                "INR",
                "Test Spend"
        );
        tx = transactionRepository.save(tx);

        // Wallet starts at 0, attempting to debit 5000 paise must fail
        JournalRequest overdrawRequest = new JournalRequest(
                tx.getId(),
                "SPEND",
                List.of(
                        new JournalEntryRequest(walletAccount.getId(), EntryDirection.DEBIT, 5000L),
                        new JournalEntryRequest(clearingAccount.getId(), EntryDirection.CREDIT, 5000L)
                )
        );

        assertThatThrownBy(() -> ledgerService.post(overdrawRequest))
                .isInstanceOf(InsufficientFundsException.class);

        // Wallet balance must remain 0
        assertThat(ledgerService.getWalletAccount(userId).getBalanceMinor()).isEqualTo(0L);
    }

    @Test
    @DisplayName("DB check constraint enforces wallet balance >= 0 on direct entity update")
    void testDbCheckConstraintEnforcesNonNegativeWallet() {
        LedgerAccount wallet = ledgerService.getWalletAccount(userId);
        wallet.setBalanceMinor(-100L);

        assertThatThrownBy(() -> {
            ledgerAccountRepository.saveAndFlush(wallet);
        }).isInstanceOf(DataIntegrityViolationException.class);
    }
}
