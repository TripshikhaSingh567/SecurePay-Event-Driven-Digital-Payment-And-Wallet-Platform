package com.securepay.transfer;

import com.securepay.TestcontainersConfiguration;
import com.securepay.admin.service.AdminFraudAlertService;
import com.securepay.fraud.domain.FraudAlert;
import com.securepay.fraud.domain.FraudAlertStatus;
import com.securepay.fraud.repo.FraudAlertRepository;
import com.securepay.fraud.service.TransferFraudConsumer;
import com.securepay.identity.domain.AccountType;
import com.securepay.identity.domain.UserProfile;
import com.securepay.identity.repo.UserProfileRepository;
import com.securepay.identity.service.KeycloakAdminClient;
import com.securepay.ledger.domain.EntryDirection;
import com.securepay.ledger.domain.LedgerAccount;
import com.securepay.ledger.repo.LedgerAccountRepository;
import com.securepay.ledger.repo.LedgerEntryRepository;
import com.securepay.ledger.service.JournalEntryRequest;
import com.securepay.ledger.service.JournalRequest;
import com.securepay.ledger.service.LedgerService;
import com.securepay.outbox.domain.OutboxEvent;
import com.securepay.outbox.repo.OutboxEventRepository;
import com.securepay.outbox.service.OutboxPollerService;
import com.securepay.transfer.beneficiary.domain.Beneficiary;
import com.securepay.transfer.beneficiary.domain.BeneficiaryStatus;
import com.securepay.transfer.beneficiary.repo.BeneficiaryRepository;
import com.securepay.transfer.saga.SagaInstance;
import com.securepay.transfer.saga.SagaInstanceRepository;
import com.securepay.transfer.saga.SagaState;
import com.securepay.wallet.domain.Transaction;
import com.securepay.wallet.domain.TransactionStatus;
import com.securepay.wallet.domain.TransactionType;
import com.securepay.wallet.repo.TransactionRepository;
import com.securepay.wallet.service.RazorpayGateway;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.is;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class TransferAndSagaIntegrationTest {

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @MockitoBean
    private KeycloakAdminClient keycloakAdminClient;

    @MockitoBean
    private RazorpayGateway razorpayGateway;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserProfileRepository userProfileRepository;

    @Autowired
    private BeneficiaryRepository beneficiaryRepository;

    @Autowired
    private TransactionRepository transactionRepository;

    @Autowired
    private SagaInstanceRepository sagaInstanceRepository;

    @Autowired
    private FraudAlertRepository fraudAlertRepository;

    @Autowired
    private LedgerAccountRepository ledgerAccountRepository;

    @Autowired
    private LedgerEntryRepository ledgerEntryRepository;

    @Autowired
    private LedgerService ledgerService;

    @Autowired
    private OutboxEventRepository outboxEventRepository;

    @Autowired
    private TransferFraudConsumer transferFraudConsumer;

    private UUID senderId;
    private UUID recipientId;
    private UUID adminId;
    private UUID beneficiaryId;

    @BeforeEach
    void setUp() {
        fraudAlertRepository.deleteAll();
        sagaInstanceRepository.deleteAll();
        beneficiaryRepository.deleteAll();
        outboxEventRepository.deleteAll();

        // Reset system hold account balance for test isolation
        LedgerAccount holdAccount = ledgerService.getSystemAccount("TRANSFER_HOLD");
        holdAccount.setBalanceMinor(0L);
        ledgerAccountRepository.save(holdAccount);

        senderId = UUID.randomUUID();
        recipientId = UUID.randomUUID();
        adminId = UUID.randomUUID();

        // 1. Create profiles
        userProfileRepository.save(new UserProfile(
                senderId,
                "sender." + senderId + "@example.com",
                "Alice Sender",
                AccountType.CUSTOMER,
                "ACTIVE",
                true,
                Instant.now(),
                Instant.now()
        ));

        userProfileRepository.save(new UserProfile(
                recipientId,
                "recipient." + recipientId + "@example.com",
                "Bob Recipient",
                AccountType.CUSTOMER,
                "ACTIVE",
                true,
                Instant.now(),
                Instant.now()
        ));

        userProfileRepository.save(new UserProfile(
                adminId,
                "admin." + adminId + "@example.com",
                "System Admin",
                AccountType.CUSTOMER,
                "ACTIVE",
                true,
                Instant.now(),
                Instant.now()
        ));

        // 2. Fund sender's wallet with 30,000 INR (3,000,000 paise) from RAZORPAY_CLEARING
        LedgerAccount clearing = ledgerService.getSystemAccount("RAZORPAY_CLEARING");
        LedgerAccount senderWallet = ledgerService.getOrCreateWalletAccount(senderId);
        ledgerService.getOrCreateWalletAccount(recipientId);

        UUID seedTxId = UUID.randomUUID();
        transactionRepository.save(new Transaction(
                seedTxId,
                TransactionType.TOPUP,
                TransactionStatus.SUCCESSFUL,
                senderId,
                null,
                3_000_000L,
                "INR",
                "SEED"
        ));

        ledgerService.post(new JournalRequest(
                seedTxId,
                "TOPUP",
                List.of(
                        new JournalEntryRequest(clearing.getId(), EntryDirection.DEBIT, 3_000_000L),
                        new JournalEntryRequest(senderWallet.getId(), EntryDirection.CREDIT, 3_000_000L)
                )
        ));

        // 3. Create active beneficiary
        beneficiaryId = UUID.randomUUID();
        beneficiaryRepository.save(new Beneficiary(
                beneficiaryId,
                senderId,
                recipientId,
                "Bob",
                BeneficiaryStatus.ACTIVE
        ));
    }

    @Test
    @DisplayName("Low risk transfer completes: hold debit, Kafka consumer credit, balances and ledger verified")
    void lowRiskTransferCompletesSuccessfully() throws Exception {
        long transferAmount = 50_000L; // 500 INR
        String idempotencyKey = "transfer-idem-" + UUID.randomUUID();
        String body = String.format("""
                {
                    "beneficiaryId": "%s",
                    "amountMinor": %d,
                    "note": "Lunch payment"
                }
                """, beneficiaryId, transferAmount);

        // 1. Initiate transfer
        String responseContent = mockMvc.perform(post("/api/transfers")
                        .with(jwt().jwt(builder -> builder.subject(senderId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                        .header("Idempotency-Key", idempotencyKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.status", is("PENDING")))
                .andExpect(jsonPath("$.sagaState", is("RISK_PENDING")))
                .andExpect(jsonPath("$.amountMinor", is(50000)))
                .andReturn().getResponse().getContentAsString();

        // 2. Outbox event was created
        List<OutboxEvent> outboxList = outboxEventRepository.findAll();
        assertThat(outboxList).isNotEmpty();
        OutboxEvent requestedEvent = outboxList.stream()
                .filter(e -> "TRANSFER_REQUESTED".equals(e.getEventType()))
                .findFirst().orElseThrow();

        // Sender's wallet held the money immediately
        LedgerAccount senderAccAfterHold = ledgerService.getWalletAccount(senderId);
        assertThat(senderAccAfterHold.getBalanceMinor()).isEqualTo(2_950_000L);

        LedgerAccount holdAccAfterHold = ledgerService.getSystemAccount("TRANSFER_HOLD");
        assertThat(holdAccAfterHold.getBalanceMinor()).isEqualTo(50_000L);

        // 3. Simulate consumer processing TRANSFER_REQUESTED
        transferFraudConsumer.onTransferEvent(requestedEvent.getPayload());

        // 4. Verify post-consumer state
        LedgerAccount recipientAcc = ledgerService.getWalletAccount(recipientId);
        assertThat(recipientAcc.getBalanceMinor()).isEqualTo(50_000L);

        LedgerAccount holdAccFinal = ledgerService.getSystemAccount("TRANSFER_HOLD");
        assertThat(holdAccFinal.getBalanceMinor()).isEqualTo(0L);

        SagaInstance saga = sagaInstanceRepository.findByTransactionId(UUID.fromString(requestedEvent.getAggregateId())).orElseThrow();
        assertThat(saga.getState()).isEqualTo(SagaState.COMPLETED);

        Transaction tx = transactionRepository.findById(saga.getTransactionId()).orElseThrow();
        assertThat(tx.getStatus()).isEqualTo(TransactionStatus.SUCCESSFUL);

        // 5. Check transactions API
        // Sender sees DEBIT transfer with recipient counterparty name
        mockMvc.perform(get("/api/transactions")
                        .with(jwt().jwt(builder -> builder.subject(senderId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].direction", is("DEBIT")))
                .andExpect(jsonPath("$.content[0].counterpartyName", is("Bob Recipient")));

        // Recipient sees CREDIT transfer with sender counterparty name
        mockMvc.perform(get("/api/transactions")
                        .with(jwt().jwt(builder -> builder.subject(recipientId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].direction", is("CREDIT")))
                .andExpect(jsonPath("$.content[0].counterpartyName", is("Alice Sender")));

        // 6. Global Double-Entry Ledger Invariant: sum(debit) == sum(credit)
        verifyLedgerEquilibrium();
    }

    @Test
    @DisplayName("Transfer validation: Insufficient funds returns 422")
    void insufficientFundsReturns422() throws Exception {
        long excessiveAmount = 4_000_000L; // 40,000 INR (sender only has 30,000 INR)
        String body = String.format("""
                {
                    "beneficiaryId": "%s",
                    "amountMinor": %d
                }
                """, beneficiaryId, excessiveAmount);

        mockMvc.perform(post("/api/transfers")
                        .with(jwt().jwt(builder -> builder.subject(senderId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                        .header("Idempotency-Key", "idem-insufficient")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code", is("INSUFFICIENT_FUNDS")));
    }

    @Test
    @DisplayName("Transfer validation: Amount out of bounds returns 400 INVALID_AMOUNT")
    void amountOutOfBoundsReturns400() throws Exception {
        String bodyBelowMin = String.format("""
                {
                    "beneficiaryId": "%s",
                    "amountMinor": 50
                }
                """, beneficiaryId);

        mockMvc.perform(post("/api/transfers")
                        .with(jwt().jwt(builder -> builder.subject(senderId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                        .header("Idempotency-Key", "idem-too-low")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bodyBelowMin))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_AMOUNT")));
    }

    @Test
    @DisplayName("Transfer validation: Blocked beneficiary returns 422 BENEFICIARY_BLOCKED")
    void blockedBeneficiaryReturns422() throws Exception {
        Beneficiary b = beneficiaryRepository.findById(beneficiaryId).orElseThrow();
        b.setStatus(BeneficiaryStatus.BLOCKED);
        beneficiaryRepository.save(b);

        String body = String.format("""
                {
                    "beneficiaryId": "%s",
                    "amountMinor": 1000
                }
                """, beneficiaryId);

        mockMvc.perform(post("/api/transfers")
                        .with(jwt().jwt(builder -> builder.subject(senderId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                        .header("Idempotency-Key", "idem-blocked")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code", is("BENEFICIARY_BLOCKED")));
    }

    @Test
    @DisplayName("High risk transfer is HELD for review; Admin can approve; Double-decision returns 409")
    void highRiskTransferHeldAndAdminApprove() throws Exception {
        long largeAmount = 2_500_000L; // 25,000 INR -> triggers R1 (+50 points)
        String body = String.format("""
                {
                    "beneficiaryId": "%s",
                    "amountMinor": %d,
                    "note": "Big transfer"
                }
                """, beneficiaryId, largeAmount);

        // 1. Initiate transfer
        mockMvc.perform(post("/api/transfers")
                        .with(jwt().jwt(builder -> builder.subject(senderId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                        .header("Idempotency-Key", "idem-large-transfer")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isAccepted());

        OutboxEvent requestedEvent = outboxEventRepository.findAll().stream()
                .filter(e -> "TRANSFER_REQUESTED".equals(e.getEventType()))
                .findFirst().orElseThrow();

        // 2. Consumer processes: triggers R1 -> held for review
        transferFraudConsumer.onTransferEvent(requestedEvent.getPayload());

        // Invariant: TRANSFER_HOLD balance must equal the sum of all HELD transactions
        LedgerAccount holdAccount = ledgerService.getSystemAccount("TRANSFER_HOLD");
        assertThat(holdAccount.getBalanceMinor()).isEqualTo(largeAmount);

        // Recipient balance is still 0!
        LedgerAccount recipientAccount = ledgerService.getWalletAccount(recipientId);
        assertThat(recipientAccount.getBalanceMinor()).isEqualTo(0L);

        // Alert is OPEN
        FraudAlert alert = fraudAlertRepository.findByTransactionId(UUID.fromString(requestedEvent.getAggregateId())).orElseThrow();
        assertThat(alert.getStatus()).isEqualTo(FraudAlertStatus.OPEN);
        assertThat(alert.getRiskScore()).isEqualTo(70);
        assertThat(alert.getTriggeredRules()).contains("R1_LARGE_AMOUNT").contains("R5_NEW_RECIPIENT");

        // Recipient does NOT see the held transfer in their transaction list!
        mockMvc.perform(get("/api/transactions")
                        .with(jwt().jwt(builder -> builder.subject(recipientId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()", is(0)));

        // 3. Customer cannot access admin fraud endpoint (403)
        mockMvc.perform(get("/api/admin/fraud-alerts")
                        .with(jwt().jwt(builder -> builder.subject(senderId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isForbidden());

        // 4. Admin accesses alerts -> 200 OK
        mockMvc.perform(get("/api/admin/fraud-alerts")
                        .with(jwt().jwt(builder -> builder.subject(adminId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id", is(alert.getId().toString())))
                .andExpect(jsonPath("$.content[0].status", is("OPEN")))
                .andExpect(jsonPath("$.content[0].senderName", is("Alice Sender")))
                .andExpect(jsonPath("$.content[0].recipientName", is("Bob Recipient")))
                .andExpect(jsonPath("$.content[0].riskScore", is(70)))
                .andExpect(jsonPath("$.content[0].severity", is("HIGH")))
                .andExpect(jsonPath("$.content[0].triggeredRules[0].code", is("R1_LARGE_AMOUNT")))
                .andExpect(jsonPath("$.content[0].triggeredRules[0].points", is(50)))
                .andExpect(jsonPath("$.content[0].triggeredRules[0].explanation", org.hamcrest.Matchers.notNullValue()))
                .andExpect(jsonPath("$.content[0].triggeredRules[1].code", is("R5_NEW_RECIPIENT")))
                .andExpect(jsonPath("$.content[0].triggeredRules[1].points", is(20)))
                .andExpect(jsonPath("$.content[0].triggeredRules[1].explanation", org.hamcrest.Matchers.notNullValue()));

        // Admin accesses alert detail -> 200 OK with explained rules
        mockMvc.perform(get("/api/admin/fraud-alerts/" + alert.getId())
                        .with(jwt().jwt(builder -> builder.subject(adminId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id", is(alert.getId().toString())))
                .andExpect(jsonPath("$.riskScore", is(70)))
                .andExpect(jsonPath("$.severity", is("HIGH")))
                .andExpect(jsonPath("$.triggeredRules[0].code", is("R1_LARGE_AMOUNT")))
                .andExpect(jsonPath("$.triggeredRules[0].points", is(50)))
                .andExpect(jsonPath("$.triggeredRules[0].explanation", org.hamcrest.Matchers.notNullValue()))
                .andExpect(jsonPath("$.triggeredRules[1].code", is("R5_NEW_RECIPIENT")))
                .andExpect(jsonPath("$.triggeredRules[1].points", is(20)))
                .andExpect(jsonPath("$.triggeredRules[1].explanation", org.hamcrest.Matchers.notNullValue()));

        // 5. Admin approves transfer
        mockMvc.perform(post("/api/admin/fraud-alerts/" + alert.getId() + "/approve")
                        .with(jwt().jwt(builder -> builder.subject(adminId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"note\": \"Customer verified by phone\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("APPROVED")))
                .andExpect(jsonPath("$.decisionNote", is("Customer verified by phone")));

        // Recipient is credited, hold account is cleared
        assertThat(ledgerService.getWalletAccount(recipientId).getBalanceMinor()).isEqualTo(largeAmount);
        assertThat(ledgerService.getSystemAccount("TRANSFER_HOLD").getBalanceMinor()).isEqualTo(0L);

        // 6. Double decision returns 409 ALERT_ALREADY_DECIDED
        mockMvc.perform(post("/api/admin/fraud-alerts/" + alert.getId() + "/approve")
                        .with(jwt().jwt(builder -> builder.subject(adminId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code", is("ALERT_ALREADY_DECIDED")));

        verifyLedgerEquilibrium();
    }

    @Test
    @DisplayName("High risk transfer is HELD; Admin can reject -> refunds sender")
    void highRiskTransferHeldAndAdminReject() throws Exception {
        long largeAmount = 2_500_000L;
        String body = String.format("""
                {
                    "beneficiaryId": "%s",
                    "amountMinor": %d
                }
                """, beneficiaryId, largeAmount);

        mockMvc.perform(post("/api/transfers")
                        .with(jwt().jwt(builder -> builder.subject(senderId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                        .header("Idempotency-Key", "idem-reject-test")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isAccepted());

        OutboxEvent requestedEvent = outboxEventRepository.findAll().stream()
                .filter(e -> "TRANSFER_REQUESTED".equals(e.getEventType()))
                .findFirst().orElseThrow();

        transferFraudConsumer.onTransferEvent(requestedEvent.getPayload());

        FraudAlert alert = fraudAlertRepository.findByTransactionId(UUID.fromString(requestedEvent.getAggregateId())).orElseThrow();

        // Admin rejects
        mockMvc.perform(post("/api/admin/fraud-alerts/" + alert.getId() + "/reject")
                        .with(jwt().jwt(builder -> builder.subject(adminId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"note\": \"Suspected account compromise\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("REJECTED")));

        // Sender is refunded back to 3,000,000 paise!
        assertThat(ledgerService.getWalletAccount(senderId).getBalanceMinor()).isEqualTo(3_000_000L);
        assertThat(ledgerService.getSystemAccount("TRANSFER_HOLD").getBalanceMinor()).isEqualTo(0L);

        // Transaction is REVERSED
        Transaction tx = transactionRepository.findById(alert.getTransactionId()).orElseThrow();
        assertThat(tx.getStatus()).isEqualTo(TransactionStatus.REVERSED);

        verifyLedgerEquilibrium();
    }

    private void verifyLedgerEquilibrium() {
        long totalDebit = ledgerEntryRepository.findAll().stream()
                .filter(e -> e.getDirection() == EntryDirection.DEBIT)
                .mapToLong(com.securepay.ledger.domain.LedgerEntry::getAmountMinor)
                .sum();

        long totalCredit = ledgerEntryRepository.findAll().stream()
                .filter(e -> e.getDirection() == EntryDirection.CREDIT)
                .mapToLong(com.securepay.ledger.domain.LedgerEntry::getAmountMinor)
                .sum();

        assertThat(totalDebit).as("Total debits must strictly equal total credits across the system").isEqualTo(totalCredit);
    }
}
