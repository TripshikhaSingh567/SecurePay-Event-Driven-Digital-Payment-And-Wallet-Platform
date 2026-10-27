package com.securepay.wallet;

import com.securepay.TestcontainersConfiguration;
import com.securepay.identity.domain.AccountType;
import com.securepay.identity.domain.UserProfile;
import com.securepay.identity.repo.UserProfileRepository;
import com.securepay.identity.service.KeycloakAdminClient;
import com.securepay.ledger.service.LedgerService;
import com.securepay.wallet.api.TopupInitRequest;
import com.securepay.wallet.api.TopupInitResponse;
import com.securepay.wallet.api.TopupVerifyRequest;
import com.securepay.wallet.domain.PaymentOrder;
import com.securepay.wallet.domain.PaymentOrderStatus;
import com.securepay.wallet.domain.Transaction;
import com.securepay.wallet.domain.TransactionStatus;
import com.securepay.wallet.repo.PaymentOrderRepository;
import com.securepay.wallet.repo.TransactionRepository;
import com.securepay.wallet.service.RazorpayGateway;
import com.securepay.wallet.service.RazorpayOrder;
import com.securepay.wallet.service.RazorpayPayment;
import com.securepay.wallet.service.TopupReconciliationService;
import com.securepay.wallet.service.WalletService;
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

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.is;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class WalletAndTopupIntegrationTest {

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @MockitoBean
    private KeycloakAdminClient keycloakAdminClient;

    @MockitoBean
    private RazorpayGateway razorpayGateway;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private WalletService walletService;

    @Autowired
    private TransactionRepository transactionRepository;

    @Autowired
    private PaymentOrderRepository paymentOrderRepository;

    @Autowired
    private LedgerService ledgerService;

    @Autowired
    private UserProfileRepository userProfileRepository;

    @Autowired
    private TopupReconciliationService reconciliationService;

    private UUID user1Id;
    private UUID user2Id;

    @BeforeEach
    void setUp() {
        user1Id = UUID.randomUUID();
        user2Id = UUID.randomUUID();

        userProfileRepository.save(new UserProfile(
                user1Id,
                "user1_" + user1Id + "@securepay.local",
                "User One",
                AccountType.CUSTOMER,
                "ACTIVE",
                true,
                Instant.now(),
                Instant.now()
        ));
        ledgerService.getOrCreateWalletAccount(user1Id);

        userProfileRepository.save(new UserProfile(
                user2Id,
                "user2_" + user2Id + "@securepay.local",
                "User Two",
                AccountType.CUSTOMER,
                "ACTIVE",
                true,
                Instant.now(),
                Instant.now()
        ));
        ledgerService.getOrCreateWalletAccount(user2Id);

        when(razorpayGateway.getKeyId()).thenReturn("rzp_test_mock_key");
        when(razorpayGateway.createOrder(anyLong(), anyString(), anyString()))
                .thenAnswer(inv -> new RazorpayOrder("order_mock_" + UUID.randomUUID().toString().substring(0, 8), inv.getArgument(0), "INR", "created"));
    }

    @Test
    @DisplayName("Amount limits: under 1000 or over 5000000 paise rejected with 400 AMOUNT_OUT_OF_RANGE")
    void testAmountLimits() throws Exception {
        // Less than 1000 paise (₹10)
        mockMvc.perform(post("/api/wallet/topups")
                        .with(jwt().jwt(builder -> builder.subject(user1Id.toString()).claim("email", "u1@test.com"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amountMinor\": 999}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("AMOUNT_OUT_OF_RANGE")));

        // Greater than 5000000 paise (₹50,000)
        mockMvc.perform(post("/api/wallet/topups")
                        .with(jwt().jwt(builder -> builder.subject(user1Id.toString()).claim("email", "u1@test.com"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amountMinor\": 5000001}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("AMOUNT_OUT_OF_RANGE")));
    }

    @Test
    @DisplayName("Idempotency replay returns cached response, while payload mismatch returns 422")
    void testIdempotency() throws Exception {
        String key = "idem-key-" + UUID.randomUUID();

        // Initial request
        String firstResponse = mockMvc.perform(post("/api/wallet/topups")
                        .with(jwt().jwt(builder -> builder.subject(user1Id.toString()).claim("email", "u1@test.com"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                        .header("Idempotency-Key", key)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amountMinor\": 25000}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        // Exact replay with same key & payload
        String replayResponse = mockMvc.perform(post("/api/wallet/topups")
                        .with(jwt().jwt(builder -> builder.subject(user1Id.toString()).claim("email", "u1@test.com"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                        .header("Idempotency-Key", key)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amountMinor\": 25000}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        assertThat(firstResponse).isEqualTo(replayResponse);

        // Mismatch payload with same key returns 422
        mockMvc.perform(post("/api/wallet/topups")
                        .with(jwt().jwt(builder -> builder.subject(user1Id.toString()).claim("email", "u1@test.com"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                        .header("Idempotency-Key", key)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amountMinor\": 50000}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code", is("IDEMPOTENCY_PAYLOAD_MISMATCH")));
    }

    @Test
    @DisplayName("Valid signature credits wallet exactly once")
    void testValidSignatureCreditsExactlyOnce() throws Exception {
        long initialBalance = ledgerService.getWalletAccount(user1Id).getBalanceMinor();

        TopupInitResponse init = walletService.createTopup(user1Id, UUID.randomUUID().toString(), new TopupInitRequest(50000L));
        String paymentId = "pay_mock_" + UUID.randomUUID().toString().substring(0, 8);
        String signature = "sig_valid_" + UUID.randomUUID();

        when(razorpayGateway.verifySignature(eq(init.razorpayOrderId()), eq(paymentId), eq(signature))).thenReturn(true);
        when(razorpayGateway.fetchPayment(eq(paymentId))).thenReturn(new RazorpayPayment(paymentId, init.razorpayOrderId(), 50000L, "captured", "upi"));

        // Verify request
        mockMvc.perform(post("/api/wallet/topups/{txId}/verify", init.transactionId())
                        .with(jwt().jwt(builder -> builder.subject(user1Id.toString()).claim("email", "u1@test.com"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(String.format("{\"razorpay_order_id\":\"%s\",\"razorpay_payment_id\":\"%s\",\"razorpay_signature\":\"%s\"}",
                                init.razorpayOrderId(), paymentId, signature)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("SUCCESSFUL")))
                .andExpect(jsonPath("$.balanceMinor", is((int) (initialBalance + 50000L))));

        assertThat(ledgerService.getWalletAccount(user1Id).getBalanceMinor()).isEqualTo(initialBalance + 50000L);

        // Re-verifying (idempotent) should return 200 without crediting again
        mockMvc.perform(post("/api/wallet/topups/{txId}/verify", init.transactionId())
                        .with(jwt().jwt(builder -> builder.subject(user1Id.toString()).claim("email", "u1@test.com"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(String.format("{\"razorpay_order_id\":\"%s\",\"razorpay_payment_id\":\"%s\",\"razorpay_signature\":\"%s\"}",
                                init.razorpayOrderId(), paymentId, signature)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("SUCCESSFUL")))
                .andExpect(jsonPath("$.balanceMinor", is((int) (initialBalance + 50000L))));

        assertThat(ledgerService.getWalletAccount(user1Id).getBalanceMinor()).isEqualTo(initialBalance + 50000L);
    }

    @Test
    @DisplayName("Invalid signature rejected: returns 400 INVALID_SIGNATURE and balance unchanged")
    void testInvalidSignatureRejected() throws Exception {
        long initialBalance = ledgerService.getWalletAccount(user1Id).getBalanceMinor();

        TopupInitResponse init = walletService.createTopup(user1Id, UUID.randomUUID().toString(), new TopupInitRequest(20000L));
        String paymentId = "pay_fake_" + UUID.randomUUID().toString().substring(0, 8);
        String fakeSig = "bad_sig_" + UUID.randomUUID();

        when(razorpayGateway.verifySignature(eq(init.razorpayOrderId()), eq(paymentId), eq(fakeSig))).thenReturn(false);

        mockMvc.perform(post("/api/wallet/topups/{txId}/verify", init.transactionId())
                        .with(jwt().jwt(builder -> builder.subject(user1Id.toString()).claim("email", "u1@test.com"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(String.format("{\"razorpay_order_id\":\"%s\",\"razorpay_payment_id\":\"%s\",\"razorpay_signature\":\"%s\"}",
                                init.razorpayOrderId(), paymentId, fakeSig)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_SIGNATURE")));

        assertThat(ledgerService.getWalletAccount(user1Id).getBalanceMinor()).isEqualTo(initialBalance);
        Transaction tx = transactionRepository.findById(init.transactionId()).orElseThrow();
        assertThat(tx.getStatus()).isEqualTo(TransactionStatus.PENDING);
    }

    @Test
    @DisplayName("Cross-user verification or read access returns 404")
    void testCrossUserAccessReturns404() throws Exception {
        TopupInitResponse init = walletService.createTopup(user1Id, UUID.randomUUID().toString(), new TopupInitRequest(10000L));

        // User 2 attempts to verify User 1's top-up
        mockMvc.perform(post("/api/wallet/topups/{txId}/verify", init.transactionId())
                        .with(jwt().jwt(builder -> builder.subject(user2Id.toString()).claim("email", "u2@test.com"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"razorpay_order_id\":\"order_1\",\"razorpay_payment_id\":\"pay_1\",\"razorpay_signature\":\"sig_1\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code", is("TRANSACTION_NOT_FOUND")));

        // User 2 attempts to read User 1's transaction
        mockMvc.perform(get("/api/transactions/{id}", init.transactionId())
                        .with(jwt().jwt(builder -> builder.subject(user2Id.toString()).claim("email", "u2@test.com"))
                                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code", is("TRANSACTION_NOT_FOUND")));
    }

    @Test
    @DisplayName("Concurrent verify calls (20 real threads) credit wallet exactly once")
    void testConcurrentVerifyCreditsExactlyOnce() throws Exception {
        long initialBalance = ledgerService.getWalletAccount(user1Id).getBalanceMinor();

        TopupInitResponse init = walletService.createTopup(user1Id, UUID.randomUUID().toString(), new TopupInitRequest(30000L));
        String paymentId = "pay_concurrent_" + UUID.randomUUID().toString().substring(0, 8);
        String signature = "sig_concurrent";

        when(razorpayGateway.verifySignature(eq(init.razorpayOrderId()), eq(paymentId), eq(signature))).thenReturn(true);
        when(razorpayGateway.fetchPayment(eq(paymentId))).thenReturn(new RazorpayPayment(paymentId, init.razorpayOrderId(), 30000L, "captured", "card"));

        TopupVerifyRequest verifyReq = new TopupVerifyRequest(init.razorpayOrderId(), paymentId, signature);

        int threadCount = 20;
        ExecutorService executor = Executors.newFixedThreadPool(threadCount);
        List<Callable<Boolean>> tasks = new ArrayList<>();

        for (int i = 0; i < threadCount; i++) {
            tasks.add(() -> {
                try {
                    walletService.verifyTopup(user1Id, init.transactionId(), verifyReq, "127.0.0.1", "test-agent");
                    return true;
                } catch (Exception e) {
                    return false;
                }
            });
        }

        List<Future<Boolean>> results = executor.invokeAll(tasks);
        executor.shutdown();

        for (Future<Boolean> f : results) {
            assertThat(f.get()).isTrue();
        }

        // The wallet must be credited by exactly 30000L once!
        long finalBalance = ledgerService.getWalletAccount(user1Id).getBalanceMinor();
        assertThat(finalBalance).isEqualTo(initialBalance + 30000L);
    }

    @Test
    @DisplayName("Reconciliation completes pending order when payment found in Razorpay")
    void testReconciliationCompletesPendingOrder() {
        long initialBalance = ledgerService.getWalletAccount(user1Id).getBalanceMinor();

        TopupInitResponse init = walletService.createTopup(user1Id, UUID.randomUUID().toString(), new TopupInitRequest(45000L));
        Transaction tx = transactionRepository.findById(init.transactionId()).orElseThrow();

        String paymentId = "pay_rec_" + UUID.randomUUID().toString().substring(0, 8);
        when(razorpayGateway.fetchOrderPayments(eq(init.razorpayOrderId())))
                .thenReturn(List.of(new RazorpayPayment(paymentId, init.razorpayOrderId(), 45000L, "captured", "netbanking")));

        reconciliationService.reconcileSingleTopup(tx, Instant.now().minus(Duration.ofMinutes(30)));

        Transaction updatedTx = transactionRepository.findById(init.transactionId()).orElseThrow();
        assertThat(updatedTx.getStatus()).isEqualTo(TransactionStatus.SUCCESSFUL);
        assertThat(ledgerService.getWalletAccount(user1Id).getBalanceMinor()).isEqualTo(initialBalance + 45000L);
    }

    @Test
    @DisplayName("Reconciliation marks stale order (>30 min) FAILED when no payment found")
    void testReconciliationFailsStaleOrder() {
        TopupInitResponse init = walletService.createTopup(user1Id, UUID.randomUUID().toString(), new TopupInitRequest(25000L));
        Transaction tx = transactionRepository.findById(init.transactionId()).orElseThrow();
        // Set creation time to 35 minutes ago
        tx.setCreatedAt(Instant.now().minus(Duration.ofMinutes(35)));
        transactionRepository.save(tx);

        when(razorpayGateway.fetchOrderPayments(eq(init.razorpayOrderId())))
                .thenReturn(List.of()); // No payments found

        reconciliationService.reconcileSingleTopup(tx, Instant.now().minus(Duration.ofMinutes(30)));

        Transaction updatedTx = transactionRepository.findById(init.transactionId()).orElseThrow();
        assertThat(updatedTx.getStatus()).isEqualTo(TransactionStatus.FAILED);
        PaymentOrder po = paymentOrderRepository.findByTransactionId(init.transactionId()).orElseThrow();
        assertThat(po.getStatus()).isEqualTo(PaymentOrderStatus.FAILED);
    }

    @Test
    @DisplayName("GET /api/wallet/summary with JWT (azp=securepay-web, aud=securepay-api, realm role CUSTOMER, UUID sub) returns 200")
    void getWalletSummaryWithWebCustomerTokenReturns200() throws Exception {
        mockMvc.perform(get("/api/wallet/summary")
                        .with(jwt().jwt(builder -> builder
                                .subject(user1Id.toString())
                                .claim("azp", "securepay-web")
                                .claim("email", "test.customer@securepay.local")
                                .claim("realm_access", java.util.Map.of("roles", List.of("CUSTOMER")))
                                .audience(List.of("securepay-api"))
                        ).authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currency").value("INR"))
                .andExpect(jsonPath("$.balanceMinor").isNumber())
                .andExpect(jsonPath("$.totalTopupsMinor").isNumber())
                .andExpect(jsonPath("$.pendingTopupsCount").isNumber());
    }

    @Test
    @DisplayName("GET /api/transactions with JWT (azp=securepay-web, aud=securepay-api, realm role CUSTOMER, UUID sub) returns 200")
    void getTransactionsWithWebCustomerTokenReturns200() throws Exception {
        mockMvc.perform(get("/api/transactions")
                        .with(jwt().jwt(builder -> builder
                                .subject(user1Id.toString())
                                .claim("azp", "securepay-web")
                                .claim("email", "test.customer@securepay.local")
                                .claim("realm_access", java.util.Map.of("roles", List.of("CUSTOMER")))
                                .audience(List.of("securepay-api"))
                        ).authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray())
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.totalElements").isNumber());
    }
}
