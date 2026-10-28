package com.securepay.merchant;

import com.securepay.TestcontainersConfiguration;
import com.securepay.admin.api.AdminFraudDecisionRequest;
import com.securepay.admin.service.AdminFraudAlertService;
import com.securepay.common.idempotency.IdempotencyService;
import com.securepay.fraud.domain.FraudAlert;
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
import com.securepay.merchant.domain.PaymentRequest;
import com.securepay.merchant.domain.PaymentRequestStatus;
import com.securepay.merchant.repo.PaymentRequestRepository;
import com.securepay.merchant.repo.RefundRepository;
import com.securepay.merchant.service.PaymentRequestCodeGenerator;
import com.securepay.merchant.service.PaymentRequestExpiryJob;
import com.securepay.outbox.domain.OutboxEvent;
import com.securepay.outbox.repo.OutboxEventRepository;
import com.securepay.wallet.domain.Transaction;
import com.securepay.wallet.domain.TransactionStatus;
import com.securepay.wallet.domain.TransactionType;
import com.securepay.wallet.repo.TransactionRepository;
import com.securepay.wallet.service.RazorpayGateway;
import com.securepay.transfer.saga.SagaInstanceRepository;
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
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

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
class MerchantAndRefundIntegrationTest {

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
    private PaymentRequestRepository paymentRequestRepository;

    @Autowired
    private RefundRepository refundRepository;

    @Autowired
    private TransactionRepository transactionRepository;

    @Autowired
    private FraudAlertRepository fraudAlertRepository;

    @Autowired
    private SagaInstanceRepository sagaInstanceRepository;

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

    @Autowired
    private AdminFraudAlertService adminFraudAlertService;

    @Autowired
    private PaymentRequestExpiryJob paymentRequestExpiryJob;

    private final JsonMapper objectMapper = JsonMapper.builder().build();

    private UUID merchantIdA;
    private UUID merchantIdB;
    private UUID customerId1;
    private UUID customerId2;
    private UUID adminId;

    @BeforeEach
    void setUp() {
        fraudAlertRepository.deleteAll();
        sagaInstanceRepository.deleteAll();
        paymentRequestRepository.deleteAll();
        refundRepository.deleteAll();
        outboxEventRepository.deleteAll();

        // Reset system hold account balance for test isolation
        LedgerAccount holdAccount = ledgerService.getSystemAccount("TRANSFER_HOLD");
        holdAccount.setBalanceMinor(0L);
        ledgerAccountRepository.save(holdAccount);

        merchantIdA = UUID.randomUUID();
        merchantIdB = UUID.randomUUID();
        customerId1 = UUID.randomUUID();
        customerId2 = UUID.randomUUID();
        adminId = UUID.randomUUID();

        // 1. Create UserProfiles
        userProfileRepository.save(new UserProfile(
                merchantIdA, "merchantA." + merchantIdA + "@example.com", "Merchant Alpha",
                AccountType.MERCHANT, "ACTIVE", true, Instant.now(), Instant.now()
        ));
        userProfileRepository.save(new UserProfile(
                merchantIdB, "merchantB." + merchantIdB + "@example.com", "Merchant Beta",
                AccountType.MERCHANT, "ACTIVE", true, Instant.now(), Instant.now()
        ));
        userProfileRepository.save(new UserProfile(
                customerId1, "cust1." + customerId1 + "@example.com", "Customer One",
                AccountType.CUSTOMER, "ACTIVE", true, Instant.now(), Instant.now()
        ));
        userProfileRepository.save(new UserProfile(
                customerId2, "cust2." + customerId2 + "@example.com", "Customer Two",
                AccountType.CUSTOMER, "ACTIVE", true, Instant.now(), Instant.now()
        ));
        userProfileRepository.save(new UserProfile(
                adminId, "admin." + adminId + "@example.com", "System Admin",
                AccountType.CUSTOMER, "ACTIVE", true, Instant.now(), Instant.now()
        ));

        // 2. Fund Customer 1 with 10,000,000 paise (100,000 INR)
        fundWallet(customerId1, 10_000_000L);
        // Fund Customer 2 with 10,000,000 paise
        fundWallet(customerId2, 10_000_000L);
        // Fund Merchant A with 5,000,000 paise for refund tests
        fundWallet(merchantIdA, 5_000_000L);
        ledgerService.getOrCreateWalletAccount(merchantIdB);
    }

    private void fundWallet(UUID userId, long amountMinor) {
        LedgerAccount clearing = ledgerService.getSystemAccount("RAZORPAY_CLEARING");
        LedgerAccount wallet = ledgerService.getOrCreateWalletAccount(userId);

        UUID seedTxId = UUID.randomUUID();
        transactionRepository.save(new Transaction(
                seedTxId, TransactionType.TOPUP, TransactionStatus.SUCCESSFUL,
                userId, null, amountMinor, "INR", "SEED"
        ));

        ledgerService.post(new JournalRequest(
                seedTxId, "TOPUP",
                List.of(
                        new JournalEntryRequest(clearing.getId(), EntryDirection.DEBIT, amountMinor),
                        new JournalEntryRequest(wallet.getId(), EntryDirection.CREDIT, amountMinor)
                )
        ));
    }

    @Test
    @DisplayName("Code format and uniqueness: 12-char alphanumeric from unambiguous alphabet")
    void testCodeFormatAndUniqueness() {
        Set<String> generated = new HashSet<>();
        for (int i = 0; i < 500; i++) {
            String code = PaymentRequestCodeGenerator.generateCode();
            assertThat(code).hasSize(12);
            assertThat(code).matches("^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{12}$");
            assertThat(code).doesNotContain("0", "O", "1", "I", "L");
            generated.add(code);
        }
        assertThat(generated).hasSize(500);
    }

    @Test
    @DisplayName("Role security: CUSTOMER gets 403 on /api/merchant/**; MERCHANT gets 403 on /api/admin/**")
    void testRoleAccessControl() throws Exception {
        // Customer forbidden on merchant endpoints
        mockMvc.perform(get("/api/merchant/payment-requests")
                        .with(jwt().jwt(b -> b.subject(customerId1.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/merchant/payments")
                        .with(jwt().jwt(b -> b.subject(customerId1.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/merchant/summary")
                        .with(jwt().jwt(b -> b.subject(customerId1.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isForbidden());

        // Merchant forbidden on admin endpoints
        mockMvc.perform(get("/api/admin/fraud-alerts")
                        .with(jwt().jwt(b -> b.subject(merchantIdA.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_MERCHANT"))))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Ownership: merchant B cannot read or cancel merchant A's requests or payments (returns 404)")
    void testMerchantOwnershipIsolation() throws Exception {
        // Merchant A creates a request
        String createBody = """
                {
                    "amountMinor": 25000,
                    "reference": "ORDER-A1",
                    "description": "Lunch order",
                    "expiresInMinutes": 60
                }
                """;

        String res = mockMvc.perform(post("/api/merchant/payment-requests")
                        .with(jwt().jwt(b -> b.subject(merchantIdA.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_MERCHANT")))
                        .header("Idempotency-Key", "idem-" + UUID.randomUUID())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createBody))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        JsonNode json = objectMapper.readTree(res);
        UUID reqId = UUID.fromString(json.get("id").asText());

        // Merchant B tries to read merchant A's request -> 404
        mockMvc.perform(get("/api/merchant/payment-requests/" + reqId)
                        .with(jwt().jwt(b -> b.subject(merchantIdB.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_MERCHANT"))))
                .andExpect(status().isNotFound());

        // Merchant B tries to cancel merchant A's request -> 404
        mockMvc.perform(post("/api/merchant/payment-requests/" + reqId + "/cancel")
                        .with(jwt().jwt(b -> b.subject(merchantIdB.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_MERCHANT"))))
                .andExpect(status().isNotFound());

        // Merchant A cancels -> 200 OK
        mockMvc.perform(post("/api/merchant/payment-requests/" + reqId + "/cancel")
                        .with(jwt().jwt(b -> b.subject(merchantIdA.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_MERCHANT"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("CANCELLED")));

        // Cancelling again returns 409
        mockMvc.perform(post("/api/merchant/payment-requests/" + reqId + "/cancel")
                        .with(jwt().jwt(b -> b.subject(merchantIdA.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_MERCHANT"))))
                .andExpect(status().isConflict());
    }

    @Test
    @DisplayName("Expired request cannot be paid (410) and expiry job moves OPEN requests past expires_at to EXPIRED")
    void testExpiredRequestHandling() throws Exception {
        // Create request
        String createBody = """
                {
                    "amountMinor": 10000,
                    "reference": "EXPIRY-TEST",
                    "expiresInMinutes": 60
                }
                """;

        String res = mockMvc.perform(post("/api/merchant/payment-requests")
                        .with(jwt().jwt(b -> b.subject(merchantIdA.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_MERCHANT")))
                        .header("Idempotency-Key", "idem-" + UUID.randomUUID())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createBody))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        String code = objectMapper.readTree(res).get("code").asText();
        PaymentRequest pr = paymentRequestRepository.findByCode(code).orElseThrow();

        // Artificially expire
        pr.setExpiresAt(Instant.now().minusSeconds(120));
        paymentRequestRepository.save(pr);

        // Customer attempts to pay -> 410 PAYMENT_REQUEST_EXPIRED
        mockMvc.perform(post("/api/payment-requests/" + code + "/pay")
                        .with(jwt().jwt(b -> b.subject(customerId1.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                        .header("Idempotency-Key", "idem-" + UUID.randomUUID()))
                .andExpect(status().isGone())
                .andExpect(jsonPath("$.code", is("PAYMENT_REQUEST_EXPIRED")));

        // Expiry job test
        PaymentRequest pr2 = new PaymentRequest(
                UUID.randomUUID(),
                PaymentRequestCodeGenerator.generateCode(),
                merchantIdA,
                15000L,
                "INR",
                "EXPIRY-JOB-TEST",
                null,
                PaymentRequestStatus.OPEN,
                Instant.now().minusSeconds(300)
        );
        paymentRequestRepository.save(pr2);

        // Run expiry job
        paymentRequestExpiryJob.expireOpenRequests();

        PaymentRequest reloaded = paymentRequestRepository.findById(pr2.getId()).orElseThrow();
        assertThat(reloaded.getStatus()).isEqualTo(PaymentRequestStatus.EXPIRED);
    }

    @Test
    @DisplayName("Concurrent payments on same request: exactly one succeeds with 202, the second gets 409")
    void testConcurrentPaymentRaceCondition() throws Exception {
        String createBody = """
                {
                    "amountMinor": 20000,
                    "reference": "RACE-TEST",
                    "expiresInMinutes": 60
                }
                """;

        String res = mockMvc.perform(post("/api/merchant/payment-requests")
                        .with(jwt().jwt(b -> b.subject(merchantIdA.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_MERCHANT")))
                        .header("Idempotency-Key", "idem-" + UUID.randomUUID())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createBody))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        String code = objectMapper.readTree(res).get("code").asText();

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch readyLatch = new CountDownLatch(2);
        CountDownLatch startLatch = new CountDownLatch(1);

        AtomicInteger successCount = new AtomicInteger();
        AtomicInteger conflictCount = new AtomicInteger();

        Callable<Void> task1 = () -> {
            readyLatch.countDown();
            startLatch.await();
            try {
                mockMvc.perform(post("/api/payment-requests/" + code + "/pay")
                                .with(jwt().jwt(b -> b.subject(customerId1.toString()).claim("aud", "securepay-api"))
                                        .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                                .header("Idempotency-Key", "race-idem-" + UUID.randomUUID()))
                        .andExpect(result -> {
                            int status = result.getResponse().getStatus();
                            if (status == 202) successCount.incrementAndGet();
                            else if (status == 409) conflictCount.incrementAndGet();
                        });
            } catch (Exception e) {
                // ignore
            }
            return null;
        };

        Callable<Void> task2 = () -> {
            readyLatch.countDown();
            startLatch.await();
            try {
                mockMvc.perform(post("/api/payment-requests/" + code + "/pay")
                                .with(jwt().jwt(b -> b.subject(customerId2.toString()).claim("aud", "securepay-api"))
                                        .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                                .header("Idempotency-Key", "race-idem-" + UUID.randomUUID()))
                        .andExpect(result -> {
                            int status = result.getResponse().getStatus();
                            if (status == 202) successCount.incrementAndGet();
                            else if (status == 409) conflictCount.incrementAndGet();
                        });
            } catch (Exception e) {
                // ignore
            }
            return null;
        };

        Future<Void> f1 = executor.submit(task1);
        Future<Void> f2 = executor.submit(task2);

        readyLatch.await(5, TimeUnit.SECONDS);
        startLatch.countDown(); // Release both threads at once

        f1.get(10, TimeUnit.SECONDS);
        f2.get(10, TimeUnit.SECONDS);
        executor.shutdown();

        assertThat(successCount.get()).isEqualTo(1);
        assertThat(conflictCount.get()).isEqualTo(1);

        PaymentRequest pr = paymentRequestRepository.findByCode(code).orElseThrow();
        assertThat(pr.getStatus()).isEqualTo(PaymentRequestStatus.PROCESSING);
        assertThat(pr.getActiveTransactionId()).isNotNull();
    }

    @Test
    @DisplayName("Low-risk payment: merchant credited, request PAID, journals balanced, outbox PAYMENT_RECEIVED")
    void testLowRiskPaymentCompletesSuccessfully() throws Exception {
        long amountMinor = 50_000L; // 500 INR

        String createBody = String.format("""
                {
                    "amountMinor": %d,
                    "reference": "LOW-RISK-INV",
                    "description": "Lunch with friends",
                    "expiresInMinutes": 60
                }
                """, amountMinor);

        String createRes = mockMvc.perform(post("/api/merchant/payment-requests")
                        .with(jwt().jwt(b -> b.subject(merchantIdA.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_MERCHANT")))
                        .header("Idempotency-Key", "idem-" + UUID.randomUUID())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createBody))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        String code = objectMapper.readTree(createRes).get("code").asText();

        // 1. Customer look up by code
        mockMvc.perform(get("/api/payment-requests/" + code)
                        .with(jwt().jwt(b -> b.subject(customerId1.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code", is(code)))
                .andExpect(jsonPath("$.merchantName", is("Merchant Alpha")))
                .andExpect(jsonPath("$.amountMinor", is(50000)))
                .andExpect(jsonPath("$.reference", is("LOW-RISK-INV")))
                .andExpect(jsonPath("$.status", is("OPEN")));

        // Initial balances
        long initialCustBalance = ledgerService.getWalletAccount(customerId1).getBalanceMinor();
        long initialMerchBalance = ledgerService.getWalletAccount(merchantIdA).getBalanceMinor();

        // 2. Customer pays
        String payRes = mockMvc.perform(post("/api/payment-requests/" + code + "/pay")
                        .with(jwt().jwt(b -> b.subject(customerId1.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                        .header("Idempotency-Key", "pay-idem-" + UUID.randomUUID()))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.status", is("PENDING")))
                .andReturn().getResponse().getContentAsString();

        UUID txId = UUID.fromString(objectMapper.readTree(payRes).get("transactionId").asText());

        // Request is PROCESSING
        PaymentRequest prAfterPay = paymentRequestRepository.findByCode(code).orElseThrow();
        assertThat(prAfterPay.getStatus()).isEqualTo(PaymentRequestStatus.PROCESSING);
        assertThat(prAfterPay.getActiveTransactionId()).isEqualTo(txId);

        // Customer wallet debited to TRANSFER_HOLD
        assertThat(ledgerService.getWalletAccount(customerId1).getBalanceMinor())
                .isEqualTo(initialCustBalance - amountMinor);
        assertThat(ledgerService.getSystemAccount("TRANSFER_HOLD").getBalanceMinor())
                .isEqualTo(amountMinor);

        // 3. Process consumer event
        OutboxEvent reqEvent = outboxEventRepository.findAll().stream()
                .filter(e -> "TRANSFER_REQUESTED".equals(e.getEventType()) && e.getPayload().contains(txId.toString()))
                .findFirst().orElseThrow();

        transferFraudConsumer.onTransferEvent(reqEvent.getPayload());

        // 4. Verify outcomes
        Transaction tx = transactionRepository.findById(txId).orElseThrow();
        assertThat(tx.getStatus()).isEqualTo(TransactionStatus.SUCCESSFUL);

        PaymentRequest prFinal = paymentRequestRepository.findByCode(code).orElseThrow();
        assertThat(prFinal.getStatus()).isEqualTo(PaymentRequestStatus.PAID);
        assertThat(prFinal.getPaidTransactionId()).isEqualTo(txId);
        assertThat(prFinal.getActiveTransactionId()).isNull();

        // Merchant wallet credited, TRANSFER_HOLD cleared
        assertThat(ledgerService.getWalletAccount(merchantIdA).getBalanceMinor())
                .isEqualTo(initialMerchBalance + amountMinor);
        assertThat(ledgerService.getSystemAccount("TRANSFER_HOLD").getBalanceMinor()).isEqualTo(0L);

        // PAYMENT_RECEIVED outbox event generated
        boolean paymentReceivedEvent = outboxEventRepository.findAll().stream()
                .anyMatch(e -> "PAYMENT_RECEIVED".equals(e.getEventType()) && e.getPayload().contains(txId.toString()));
        assertThat(paymentReceivedEvent).isTrue();

        // Customer transaction visibility
        mockMvc.perform(get("/api/transactions")
                        .with(jwt().jwt(b -> b.subject(customerId1.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].type", is("MERCHANT_PAYMENT")))
                .andExpect(jsonPath("$.content[0].direction", is("DEBIT")))
                .andExpect(jsonPath("$.content[0].counterpartyName", is("Merchant Alpha")));

        // Merchant sees payment
        mockMvc.perform(get("/api/merchant/payments")
                        .with(jwt().jwt(b -> b.subject(merchantIdA.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_MERCHANT"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id", is(txId.toString())))
                .andExpect(jsonPath("$.items[0].customerName", is("Customer One")))
                .andExpect(jsonPath("$.items[0].amountMinor", is(50000)))
                .andExpect(jsonPath("$.items[0].refundableMinor", is(50000)))
                .andExpect(jsonPath("$.items[0].refundedMinor", is(0)));
    }

    @Test
    @DisplayName("High-risk payment: HELD, PROCESSING, admin reject returns OPEN, admin approve gives PAID")
    void testHighRiskPaymentHoldAndAdminDecisions() throws Exception {
        long highAmountMinor = 3_000_000L; // 30,000 INR (> 25,000 threshold triggers R1 hold)

        String createBody = String.format("""
                {
                    "amountMinor": %d,
                    "reference": "HIGH-RISK-ORDER",
                    "expiresInMinutes": 60
                }
                """, highAmountMinor);

        String createRes = mockMvc.perform(post("/api/merchant/payment-requests")
                        .with(jwt().jwt(b -> b.subject(merchantIdA.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_MERCHANT")))
                        .header("Idempotency-Key", "idem-" + UUID.randomUUID())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createBody))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        String code = objectMapper.readTree(createRes).get("code").asText();

        // 1. Customer pays
        String payRes = mockMvc.perform(post("/api/payment-requests/" + code + "/pay")
                        .with(jwt().jwt(b -> b.subject(customerId1.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                        .header("Idempotency-Key", "pay-idem-" + UUID.randomUUID()))
                .andExpect(status().isAccepted())
                .andReturn().getResponse().getContentAsString();

        UUID txId = UUID.fromString(objectMapper.readTree(payRes).get("transactionId").asText());

        // Trigger fraud consumer
        OutboxEvent reqEvent = outboxEventRepository.findAll().stream()
                .filter(e -> "TRANSFER_REQUESTED".equals(e.getEventType()) && e.getPayload().contains(txId.toString()))
                .findFirst().orElseThrow();

        transferFraudConsumer.onTransferEvent(reqEvent.getPayload());

        // Check HELD
        Transaction txHeld = transactionRepository.findById(txId).orElseThrow();
        assertThat(txHeld.getStatus()).isEqualTo(TransactionStatus.HELD);

        PaymentRequest prHeld = paymentRequestRepository.findByCode(code).orElseThrow();
        assertThat(prHeld.getStatus()).isEqualTo(PaymentRequestStatus.PROCESSING);

        FraudAlert alert = fraudAlertRepository.findByTransactionId(txId).orElseThrow();

        // 2. Admin rejects alert
        mockMvc.perform(post("/api/admin/fraud-alerts/" + alert.getId() + "/reject")
                        .with(jwt().jwt(b -> b.subject(adminId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"note\":\"Suspected fraud\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("REJECTED")));

        Transaction txReversed = transactionRepository.findById(txId).orElseThrow();
        assertThat(txReversed.getStatus()).isEqualTo(TransactionStatus.REVERSED);

        // Payment request returns to OPEN!
        PaymentRequest prReopened = paymentRequestRepository.findByCode(code).orElseThrow();
        assertThat(prReopened.getStatus()).isEqualTo(PaymentRequestStatus.OPEN);
        assertThat(prReopened.getActiveTransactionId()).isNull();

        // Repeated decision returns 409
        mockMvc.perform(post("/api/admin/fraud-alerts/" + alert.getId() + "/approve")
                        .with(jwt().jwt(b -> b.subject(adminId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_ADMIN")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"note\":\"Retry approve\"}"))
                .andExpect(status().isConflict());

        // 3. Customer pays again (on the reopened request) and Admin approves
        String payRes2 = mockMvc.perform(post("/api/payment-requests/" + code + "/pay")
                        .with(jwt().jwt(b -> b.subject(customerId1.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                        .header("Idempotency-Key", "pay-idem-" + UUID.randomUUID()))
                .andExpect(status().isAccepted())
                .andReturn().getResponse().getContentAsString();

        UUID txId2 = UUID.fromString(objectMapper.readTree(payRes2).get("transactionId").asText());

        OutboxEvent reqEvent2 = outboxEventRepository.findAll().stream()
                .filter(e -> "TRANSFER_REQUESTED".equals(e.getEventType()) && e.getPayload().contains(txId2.toString()))
                .findFirst().orElseThrow();

        transferFraudConsumer.onTransferEvent(reqEvent2.getPayload());
        FraudAlert alert2 = fraudAlertRepository.findByTransactionId(txId2).orElseThrow();

        // Admin approves
        adminFraudAlertService.approveAlert(adminId, alert2.getId(), new AdminFraudDecisionRequest("Verified customer"), "127.0.0.1", "test");

        PaymentRequest prPaid = paymentRequestRepository.findByCode(code).orElseThrow();
        assertThat(prPaid.getStatus()).isEqualTo(PaymentRequestStatus.PAID);
        assertThat(prPaid.getPaidTransactionId()).isEqualTo(txId2);
    }

    @Test
    @DisplayName("Refunds: partial refunds up to cap, over-refund returns 422, insufficient balance returns 422, replay and mismatch")
    void testRefundCapAndScenarios() throws Exception {
        // Complete a successful payment of 10,000 paise from customer1 to merchantA
        UUID txId = UUID.randomUUID();
        transactionRepository.save(new Transaction(
                txId, TransactionType.MERCHANT_PAYMENT, TransactionStatus.SUCCESSFUL,
                customerId1, merchantIdA, 10_000L, "INR", "ORDER-REFUND-1"
        ));

        // 1. First partial refund of 6,000 paise
        String refund1Body = """
                {
                    "amountMinor": 6000,
                    "reason": "Damaged goods",
                    "notes": "Partial damage"
                }
                """;

        String refund1Res = mockMvc.perform(post("/api/merchant/payments/" + txId + "/refunds")
                        .with(jwt().jwt(b -> b.subject(merchantIdA.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_MERCHANT")))
                        .header("Idempotency-Key", "idem-refund-1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(refund1Body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.amountMinor", is(6000)))
                .andExpect(jsonPath("$.status", is("COMPLETED")))
                .andReturn().getResponse().getContentAsString();

        // Idempotency replay with same payload -> 201 with same response
        mockMvc.perform(post("/api/merchant/payments/" + txId + "/refunds")
                        .with(jwt().jwt(b -> b.subject(merchantIdA.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_MERCHANT")))
                        .header("Idempotency-Key", "idem-refund-1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(refund1Body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.amountMinor", is(6000)));

        // Idempotency with different payload -> 422 IDEMPOTENCY_PAYLOAD_MISMATCH
        String refundMismatchBody = """
                {
                    "amountMinor": 3000,
                    "reason": "Different reason"
                }
                """;
        mockMvc.perform(post("/api/merchant/payments/" + txId + "/refunds")
                        .with(jwt().jwt(b -> b.subject(merchantIdA.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_MERCHANT")))
                        .header("Idempotency-Key", "idem-refund-1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(refundMismatchBody))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code", is("IDEMPOTENCY_PAYLOAD_MISMATCH")));

        // 2. Over-refund: remaining refundable is 4,000, attempt to refund 5,000 -> 422 REFUND_EXCEEDS_REFUNDABLE
        String overRefundBody = """
                {
                    "amountMinor": 5000,
                    "reason": "Over refund"
                }
                """;
        mockMvc.perform(post("/api/merchant/payments/" + txId + "/refunds")
                        .with(jwt().jwt(b -> b.subject(merchantIdA.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_MERCHANT")))
                        .header("Idempotency-Key", "idem-over-1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(overRefundBody))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code", is("REFUND_EXCEEDS_REFUNDABLE")));

        // 3. Second partial refund of remaining 4,000 paise -> 201 Created
        String refund2Body = """
                {
                    "amountMinor": 4000,
                    "reason": "Remaining balance refund"
                }
                """;
        mockMvc.perform(post("/api/merchant/payments/" + txId + "/refunds")
                        .with(jwt().jwt(b -> b.subject(merchantIdA.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_MERCHANT")))
                        .header("Idempotency-Key", "idem-refund-2")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(refund2Body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.amountMinor", is(4000)));

        // 4. Any further refund (cap reached) -> 422 REFUND_EXCEEDS_REFUNDABLE
        mockMvc.perform(post("/api/merchant/payments/" + txId + "/refunds")
                        .with(jwt().jwt(b -> b.subject(merchantIdA.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_MERCHANT")))
                        .header("Idempotency-Key", "idem-refund-3")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amountMinor\": 100, \"reason\": \"Past cap\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code", is("REFUND_EXCEEDS_REFUNDABLE")));

        // 5. Insufficient merchant balance scenario:
        // Drain merchantB balance to 0
        LedgerAccount merchantBWallet = ledgerService.getWalletAccount(merchantIdB);
        merchantBWallet.setBalanceMinor(0L);
        ledgerAccountRepository.save(merchantBWallet);

        UUID txIdB = UUID.randomUUID();
        transactionRepository.save(new Transaction(
                txIdB, TransactionType.MERCHANT_PAYMENT, TransactionStatus.SUCCESSFUL,
                customerId1, merchantIdB, 10_000L, "INR", "ORDER-B-ZERO"
        ));

        mockMvc.perform(post("/api/merchant/payments/" + txIdB + "/refunds")
                        .with(jwt().jwt(b -> b.subject(merchantIdB.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_MERCHANT")))
                        .header("Idempotency-Key", "idem-insufficient-1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amountMinor\": 5000, \"reason\": \"No funds\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code", is("INSUFFICIENT_FUNDS")));
    }

    @Test
    @DisplayName("Concurrent refunds cannot exceed refundable cap (two threads competing)")
    void testConcurrentRefundsCannotExceedCap() throws Exception {
        UUID txId = UUID.randomUUID();
        transactionRepository.save(new Transaction(
                txId, TransactionType.MERCHANT_PAYMENT, TransactionStatus.SUCCESSFUL,
                customerId1, merchantIdA, 10_000L, "INR", "ORDER-CONCURRENT-REFUND"
        ));

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch readyLatch = new CountDownLatch(2);
        CountDownLatch startLatch = new CountDownLatch(1);

        AtomicInteger successCount = new AtomicInteger();
        AtomicInteger exceededCount = new AtomicInteger();

        Callable<Void> refundTask1 = () -> {
            readyLatch.countDown();
            startLatch.await();
            try {
                mockMvc.perform(post("/api/merchant/payments/" + txId + "/refunds")
                                .with(jwt().jwt(b -> b.subject(merchantIdA.toString()).claim("aud", "securepay-api"))
                                        .authorities(new SimpleGrantedAuthority("ROLE_MERCHANT")))
                                .header("Idempotency-Key", "conc-refund-" + UUID.randomUUID())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"amountMinor\": 7000, \"reason\": \"Thread 1\"}"))
                        .andExpect(result -> {
                            int status = result.getResponse().getStatus();
                            if (status == 201) successCount.incrementAndGet();
                            else if (status == 422) exceededCount.incrementAndGet();
                        });
            } catch (Exception e) {
                // ignore
            }
            return null;
        };

        Callable<Void> refundTask2 = () -> {
            readyLatch.countDown();
            startLatch.await();
            try {
                mockMvc.perform(post("/api/merchant/payments/" + txId + "/refunds")
                                .with(jwt().jwt(b -> b.subject(merchantIdA.toString()).claim("aud", "securepay-api"))
                                        .authorities(new SimpleGrantedAuthority("ROLE_MERCHANT")))
                                .header("Idempotency-Key", "conc-refund-" + UUID.randomUUID())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"amountMinor\": 7000, \"reason\": \"Thread 2\"}"))
                        .andExpect(result -> {
                            int status = result.getResponse().getStatus();
                            if (status == 201) successCount.incrementAndGet();
                            else if (status == 422) exceededCount.incrementAndGet();
                        });
            } catch (Exception e) {
                // ignore
            }
            return null;
        };

        Future<Void> f1 = executor.submit(refundTask1);
        Future<Void> f2 = executor.submit(refundTask2);

        readyLatch.await(5, TimeUnit.SECONDS);
        startLatch.countDown();

        f1.get(10, TimeUnit.SECONDS);
        f2.get(10, TimeUnit.SECONDS);
        executor.shutdown();

        assertThat(successCount.get()).isEqualTo(1);
        assertThat(exceededCount.get()).isEqualTo(1);

        long totalRefunded = refundRepository.sumCompletedRefundsByOriginalTransactionId(txId);
        assertThat(totalRefunded).isEqualTo(7_000L);
    }

    @Test
    @DisplayName("Revenue math with known fixtures: gross, refunded, net, counts, monthly series in Asia/Kolkata")
    void testRevenueSummaryMath() throws Exception {
        UUID merchantId = UUID.randomUUID();
        userProfileRepository.save(new UserProfile(
                merchantId, "summary." + merchantId + "@example.com", "Summary Merchant",
                AccountType.MERCHANT, "ACTIVE", true, Instant.now(), Instant.now()
        ));
        fundWallet(merchantId, 1_000_000L);

        // 2 successful payments to this merchant: 25,000 and 15,000 paise (total gross = 40,000 paise)
        UUID tx1 = UUID.randomUUID();
        transactionRepository.save(new Transaction(
                tx1, TransactionType.MERCHANT_PAYMENT, TransactionStatus.SUCCESSFUL,
                customerId1, merchantId, 25_000L, "INR", "ORDER-REV-1"
        ));
        UUID tx2 = UUID.randomUUID();
        transactionRepository.save(new Transaction(
                tx2, TransactionType.MERCHANT_PAYMENT, TransactionStatus.SUCCESSFUL,
                customerId2, merchantId, 15_000L, "INR", "ORDER-REV-2"
        ));

        // 1 completed refund of 5,000 paise on tx1
        UUID refTxId = UUID.randomUUID();
        transactionRepository.save(new Transaction(
                refTxId, TransactionType.REFUND, TransactionStatus.SUCCESSFUL,
                merchantId, customerId1, 5_000L, "INR", "Refund rev 1"
        ));
        refundRepository.save(new com.securepay.merchant.domain.Refund(
                UUID.randomUUID(), tx1, refTxId, merchantId, customerId1,
                5_000L, "Return", null, com.securepay.merchant.domain.RefundStatus.COMPLETED
        ));

        // 2 payment requests: 1 OPEN, 1 PROCESSING (pendingCount = 2)
        paymentRequestRepository.save(new PaymentRequest(
                UUID.randomUUID(), PaymentRequestCodeGenerator.generateCode(), merchantId,
                10_000L, "INR", "PENDING-1", null, PaymentRequestStatus.OPEN, Instant.now().plusSeconds(3600)
        ));
        paymentRequestRepository.save(new PaymentRequest(
                UUID.randomUUID(), PaymentRequestCodeGenerator.generateCode(), merchantId,
                20_000L, "INR", "PENDING-2", null, PaymentRequestStatus.PROCESSING, Instant.now().plusSeconds(3600)
        ));

        // Query summary
        MvcResult result = mockMvc.perform(get("/api/merchant/summary")
                        .with(jwt().jwt(b -> b.subject(merchantId.toString()).claim("aud", "securepay-api"))
                                .authorities(new SimpleGrantedAuthority("ROLE_MERCHANT"))))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode json = objectMapper.readTree(result.getResponse().getContentAsString());
        assertThat(json.get("grossSuccessfulMinor").asLong()).isEqualTo(40_000L);
        assertThat(json.get("successfulCount").asLong()).isEqualTo(2L);
        assertThat(json.get("pendingCount").asLong()).isEqualTo(2L);
        assertThat(json.get("refundedMinor").asLong()).isEqualTo(5_000L);
        assertThat(json.get("netMinor").asLong()).isEqualTo(35_000L);

        // Check monthly series has 6 entries
        JsonNode series = json.get("monthlySeries");
        assertThat(series.isArray()).isTrue();
        assertThat(series.size()).isEqualTo(6);

        // Current month
        YearMonth currentYm = YearMonth.now(ZoneId.of("Asia/Kolkata"));
        JsonNode currentMonthNode = series.get(5);
        assertThat(currentMonthNode.get("month").asText()).isEqualTo(currentYm.toString());
        assertThat(currentMonthNode.get("grossMinor").asLong()).isEqualTo(40_000L);
        assertThat(currentMonthNode.get("refundedMinor").asLong()).isEqualTo(5_000L);
        assertThat(currentMonthNode.get("netMinor").asLong()).isEqualTo(35_000L);
    }

    @Test
    @DisplayName("Global invariants: total DEBIT equals total CREDIT, TRANSFER_HOLD equals sum of HELD amounts")
    void testGlobalLedgerInvariants() {
        // Invariant 1: Total debits == Total credits across the entire database
        long totalDebits = ledgerEntryRepository.findAll().stream()
                .filter(e -> e.getDirection() == EntryDirection.DEBIT)
                .mapToLong(com.securepay.ledger.domain.LedgerEntry::getAmountMinor)
                .sum();

        long totalCredits = ledgerEntryRepository.findAll().stream()
                .filter(e -> e.getDirection() == EntryDirection.CREDIT)
                .mapToLong(com.securepay.ledger.domain.LedgerEntry::getAmountMinor)
                .sum();

        assertThat(totalDebits).isEqualTo(totalCredits);

        // Invariant 2: TRANSFER_HOLD balance equals sum of HELD transactions
        long holdBalance = ledgerService.getSystemAccount("TRANSFER_HOLD").getBalanceMinor();
        long sumHeldTransactions = transactionRepository.findAll().stream()
                .filter(t -> t.getStatus() == TransactionStatus.HELD)
                .mapToLong(Transaction::getAmountMinor)
                .sum();

        assertThat(holdBalance).isEqualTo(sumHeldTransactions);
    }
}
