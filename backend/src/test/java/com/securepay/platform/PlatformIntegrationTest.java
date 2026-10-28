package com.securepay.platform;

import com.securepay.TestcontainersConfiguration;
import com.securepay.admin.api.UpdateConfigRequest;
import com.securepay.audit.domain.AuditLog;
import com.securepay.audit.repo.AuditLogRepository;
import com.securepay.common.appconfig.ConfigService;
import com.securepay.common.deadletter.repo.FailedEventRepository;
import com.securepay.common.deadletter.service.FailedEventService;
import com.securepay.identity.api.UpdateProfileRequest;
import com.securepay.identity.domain.AccountType;
import com.securepay.identity.domain.UserProfile;
import com.securepay.identity.repo.SecurityActivityRepository;
import com.securepay.identity.repo.UserProfileRepository;
import com.securepay.identity.service.KeycloakAdminClient;
import com.securepay.ledger.domain.EntryDirection;
import com.securepay.ledger.domain.LedgerAccount;
import com.securepay.ledger.repo.LedgerAccountRepository;
import com.securepay.ledger.service.JournalEntryRequest;
import com.securepay.ledger.service.JournalRequest;
import com.securepay.ledger.service.LedgerService;
import com.securepay.notification.domain.Notification;
import com.securepay.notification.repo.NotificationRepository;
import com.securepay.notification.service.NotificationConsumer;
import com.securepay.outbox.domain.OutboxEvent;
import com.securepay.outbox.repo.OutboxEventRepository;
import com.securepay.wallet.domain.Transaction;
import com.securepay.wallet.domain.TransactionStatus;
import com.securepay.wallet.domain.TransactionType;
import com.securepay.wallet.repo.TransactionRepository;
import com.securepay.wallet.service.RazorpayGateway;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataAccessException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import tools.jackson.databind.json.JsonMapper;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
public class PlatformIntegrationTest {

    private static final JsonMapper JSON_MAPPER = JsonMapper.builder().build();

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private NotificationConsumer notificationConsumer;

    @Autowired
    private NotificationRepository notificationRepository;

    @Autowired
    private FailedEventService failedEventService;

    @Autowired
    private FailedEventRepository failedEventRepository;

    @Autowired
    private AuditLogRepository auditLogRepository;

    @Autowired
    private UserProfileRepository userProfileRepository;

    @Autowired
    private TransactionRepository transactionRepository;

    @Autowired
    private OutboxEventRepository outboxEventRepository;

    @Autowired
    private LedgerService ledgerService;

    @Autowired
    private LedgerAccountRepository ledgerAccountRepository;

    @Autowired
    private SecurityActivityRepository securityActivityRepository;

    @Autowired
    private ConfigService configService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @MockitoBean
    private RazorpayGateway razorpayGateway;

    @MockitoBean
    private KeycloakAdminClient keycloakAdminClient;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    private UUID customerId;
    private UUID recipientId;
    private UUID merchantId;
    private UUID adminId;

    @BeforeEach
    void setup() {
        customerId = UUID.randomUUID();
        recipientId = UUID.randomUUID();
        merchantId = UUID.randomUUID();
        adminId = UUID.randomUUID();

        userProfileRepository.save(new UserProfile(
                customerId,
                "alice_" + customerId + "@example.com",
                "Alice Customer",
                AccountType.CUSTOMER,
                "ACTIVE",
                true,
                Instant.now(),
                Instant.now()
        ));

        userProfileRepository.save(new UserProfile(
                recipientId,
                "bob_" + recipientId + "@example.com",
                "Bob Recipient",
                AccountType.CUSTOMER,
                "ACTIVE",
                true,
                Instant.now(),
                Instant.now()
        ));

        userProfileRepository.save(new UserProfile(
                merchantId,
                "charlie_shop_" + merchantId + "@example.com",
                "Charlie Electronics",
                AccountType.MERCHANT,
                "ACTIVE",
                true,
                Instant.now(),
                Instant.now()
        ));

        userProfileRepository.save(new UserProfile(
                adminId,
                "admin_" + adminId + "@securepay.internal",
                "Platform Administrator",
                AccountType.CUSTOMER,
                "ACTIVE",
                true,
                Instant.now(),
                Instant.now()
        ));

        when(keycloakAdminClient.isMfaEnabled(anyString())).thenReturn(Boolean.TRUE);
    }

    private RequestPostProcessor asCustomer(UUID userId) {
        return jwt()
                .jwt(builder -> builder.subject(userId.toString())
                        .claim("realm_access", Map.of("roles", List.of("CUSTOMER"))))
                .authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"));
    }

    private RequestPostProcessor asMerchant(UUID userId) {
        return jwt()
                .jwt(builder -> builder.subject(userId.toString())
                        .claim("realm_access", Map.of("roles", List.of("MERCHANT"))))
                .authorities(new SimpleGrantedAuthority("ROLE_MERCHANT"));
    }

    private RequestPostProcessor asAdmin(UUID userId) {
        return jwt()
                .jwt(builder -> builder.subject(userId.toString())
                        .claim("realm_access", Map.of("roles", List.of("ADMIN"))))
                .authorities(new SimpleGrantedAuthority("ROLE_ADMIN"));
    }

    @Test
    @DisplayName("Notification consumer turns outbox events into user notifications and enforces deduplication")
    void testNotificationConsumerEventsAndDeduplication() {
        String eventId = UUID.randomUUID().toString();
        UUID txId = UUID.randomUUID();

        // 1. Topup notification
        String topupEvent = String.format(
                "{\"eventId\":\"%s\",\"eventType\":\"WALLET_CREDITED\",\"occurredAt\":\"%s\",\"payload\":{\"userId\":\"%s\",\"amountMinor\":500000,\"transactionId\":\"%s\"}}",
                eventId, Instant.now(), customerId, txId
        );
        notificationConsumer.onEvent(topupEvent);

        List<Notification> customerNotifications = notificationRepository.findByUserIdOrderByCreatedAtDesc(customerId.toString());
        assertThat(customerNotifications).hasSize(1);
        Notification notif = customerNotifications.get(0);
        assertThat(notif.getType()).isEqualTo("WALLET_CREDITED");
        assertThat(notif.getTitle()).isEqualTo("Wallet Top-up Successful");
        assertThat(notif.getMessage()).contains("₹5,000.00");
        assertThat(notif.isRead()).isFalse();

        // 2. Duplicate event ignored
        notificationConsumer.onEvent(topupEvent);
        assertThat(notificationRepository.findByUserIdOrderByCreatedAtDesc(customerId.toString())).hasSize(1);

        // 3. Transfer completed notification (notifies both sender and recipient)
        String transferEventId = UUID.randomUUID().toString();
        String transferEvent = String.format(
                "{\"eventId\":\"%s\",\"eventType\":\"TRANSFER_COMPLETED\",\"occurredAt\":\"%s\",\"payload\":{\"transactionId\":\"%s\",\"senderUserId\":\"%s\",\"recipientUserId\":\"%s\",\"amountMinor\":150000}}",
                transferEventId, Instant.now(), txId, customerId, recipientId
        );
        notificationConsumer.onEvent(transferEvent);

        List<Notification> senderNotifs = notificationRepository.findByUserIdOrderByCreatedAtDesc(customerId.toString());
        assertThat(senderNotifs).hasSize(2);
        Notification senderNotif = senderNotifs.stream().filter(n -> "TRANSFER_SENT".equals(n.getType())).findFirst().orElseThrow();
        assertThat(senderNotif.getMessage()).contains("Bob Recipient");
        assertThat(senderNotif.getMessage()).contains("₹1,500.00");
        assertThat(senderNotif.getMessage()).doesNotContain("@example.com");

        List<Notification> recipientNotifs = notificationRepository.findByUserIdOrderByCreatedAtDesc(recipientId.toString());
        assertThat(recipientNotifs).hasSize(1);
        Notification recNotif = recipientNotifs.get(0);
        assertThat(recNotif.getType()).isEqualTo("TRANSFER_RECEIVED");
        assertThat(recNotif.getMessage()).contains("Alice Customer");
        assertThat(recNotif.getMessage()).contains("₹1,500.00");
    }

    @Test
    @DisplayName("Notification REST API: unread count, list, mark read, mark all read, and user isolation")
    void testNotificationApiEndpoints() throws Exception {
        UUID txId = UUID.randomUUID();
        notificationConsumer.onEvent(String.format(
                "{\"eventId\":\"%s\",\"eventType\":\"WALLET_CREDITED\",\"occurredAt\":\"%s\",\"payload\":{\"userId\":\"%s\",\"amountMinor\":250000,\"transactionId\":\"%s\"}}",
                UUID.randomUUID(), Instant.now(), customerId, txId
        ));
        notificationConsumer.onEvent(String.format(
                "{\"eventId\":\"%s\",\"eventType\":\"WALLET_CREDITED\",\"occurredAt\":\"%s\",\"payload\":{\"userId\":\"%s\",\"amountMinor\":100000,\"transactionId\":\"%s\"}}",
                UUID.randomUUID(), Instant.now(), customerId, txId
        ));
        notificationConsumer.onEvent(String.format(
                "{\"eventId\":\"%s\",\"eventType\":\"WALLET_CREDITED\",\"occurredAt\":\"%s\",\"payload\":{\"userId\":\"%s\",\"amountMinor\":50000,\"transactionId\":\"%s\"}}",
                UUID.randomUUID(), Instant.now(), recipientId, txId
        ));

        // 1. Unread count for customerId should be 2
        mockMvc.perform(get("/api/notifications/unread-count")
                        .with(asCustomer(customerId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unreadCount").value(2));

        // 2. Customer 1 lists unread notifications
        mockMvc.perform(get("/api/notifications")
                        .param("unread", "true")
                        .with(asCustomer(customerId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(2));

        List<Notification> list = notificationRepository.findByUserIdOrderByCreatedAtDesc(customerId.toString());
        UUID firstNotifId = list.get(0).getId();

        // 3. Recipient cannot mark customer1's notification as read (user isolation: 404)
        mockMvc.perform(post("/api/notifications/" + firstNotifId + "/read")
                        .with(asCustomer(recipientId)))
                .andExpect(status().isNotFound());

        // 4. Customer marks one notification read
        mockMvc.perform(post("/api/notifications/" + firstNotifId + "/read")
                        .with(asCustomer(customerId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.read").value(true));

        mockMvc.perform(get("/api/notifications/unread-count")
                        .with(asCustomer(customerId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unreadCount").value(1));

        // 5. Mark all as read
        mockMvc.perform(post("/api/notifications/read-all")
                        .with(asCustomer(customerId)))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/notifications/unread-count")
                        .with(asCustomer(customerId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unreadCount").value(0));
    }

    @Test
    @DisplayName("Dead letter failed_event tracking records sanitized error messages")
    void testFailedEventRecording() {
        ConsumerRecord<String, String> record = new ConsumerRecord<>(
                "transfer.events", 0, 100L, "key", "{\"eventId\":\"evt-999\",\"password\":\"secretPass123\",\"token\":\"eyJhbGciOi...\"}"
        );
        RuntimeException ex = new RuntimeException("Validation failed for token: eyJhbGciOi.secret token and password: mySecret123");

        failedEventService.recordFailedEvent(record, ex);

        long count = failedEventService.countFailedEventsLast24Hours();
        assertThat(count).isGreaterThanOrEqualTo(1);

        var events = failedEventRepository.findAll();
        var recorded = events.stream().filter(e -> "evt-999".equals(e.getEventId())).findFirst().orElseThrow();
        assertThat(recorded.getTopic()).isEqualTo("transfer.events");
        assertThat(recorded.getErrorMessage()).doesNotContain("mySecret123");
        assertThat(recorded.getErrorMessage()).contains("[REDACTED]");
    }

    @Test
    @DisplayName("Database trigger on audit_log prohibits UPDATE and DELETE")
    void testAuditLogTriggerRejectsUpdateAndDelete() {
        jdbcTemplate.update(
                "INSERT INTO audit_log (user_id, action, resource_type, resource_id, outcome, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                customerId.toString(), "TEST_ACTION", "TEST_RESOURCE", "res-1", "SUCCESS", "Initial audit details", Timestamp.from(Instant.now())
        );

        Long logId = jdbcTemplate.queryForObject(
                "SELECT id FROM audit_log WHERE action = 'TEST_ACTION' AND resource_id = 'res-1' ORDER BY id DESC LIMIT 1",
                Long.class
        );
        assertThat(logId).isNotNull();

        // UPDATE must throw trigger exception
        assertThatThrownBy(() -> jdbcTemplate.update("UPDATE audit_log SET details = 'HACKED' WHERE id = ?", logId))
                .isInstanceOf(DataAccessException.class)
                .hasMessageContaining("audit_log is append-only");

        // DELETE must throw trigger exception
        assertThatThrownBy(() -> jdbcTemplate.update("DELETE FROM audit_log WHERE id = ?", logId))
                .isInstanceOf(DataAccessException.class)
                .hasMessageContaining("audit_log is append-only");
    }

    @Test
    @DisplayName("Admin role protection: non-admins receive 403 Forbidden on all admin endpoints")
    void testAdminEndpointsAccessControl() throws Exception {
        mockMvc.perform(get("/api/admin/health").with(asCustomer(customerId)))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/admin/audit-logs").with(asCustomer(customerId)))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/admin/users").with(asCustomer(customerId)))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/admin/transactions").with(asMerchant(merchantId)))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/admin/config").with(asCustomer(customerId)))
                .andExpect(status().isForbidden());

        // Admin has access
        mockMvc.perform(get("/api/admin/health").with(asAdmin(adminId)))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("Admin audit-log endpoint supports filtering and masks sensitive data")
    void testAdminAuditLogsFilteringAndMasking() throws Exception {
        jdbcTemplate.update(
                "INSERT INTO audit_log (user_id, action, resource_type, resource_id, outcome, correlation_id, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                customerId.toString(), "PAYMENT_ATTEMPT", "PAYMENT", "pay-100", "SUCCESS", "corr-xyz", "User entered password: SecretPassword456 and token: Bearer mySecretTokenVal", Timestamp.from(Instant.now())
        );

        mockMvc.perform(get("/api/admin/audit-logs")
                        .param("action", "PAYMENT_ATTEMPT")
                        .param("correlationId", "corr-xyz")
                        .with(asAdmin(adminId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].action").value("PAYMENT_ATTEMPT"))
                .andExpect(jsonPath("$.content[0].correlationId").value("corr-xyz"))
                .andExpect(jsonPath("$.content[0].details").value(Matchers.not(Matchers.containsString("SecretPassword456"))))
                .andExpect(jsonPath("$.content[0].details").value(Matchers.containsString("[REDACTED]")));
    }

    @Test
    @DisplayName("Admin users list masks email, and user detail returns balance and counts")
    void testAdminUsersListAndDetail() throws Exception {
        mockMvc.perform(get("/api/admin/users")
                        .param("type", "CUSTOMER")
                        .with(asAdmin(adminId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].email").value(Matchers.containsString("***")))
                .andExpect(jsonPath("$.content[0].email").value(Matchers.not(Matchers.containsString("admin_" + adminId))))
                .andExpect(jsonPath("$.content[0].accountType").value("CUSTOMER"))
                .andExpect(content().string(Matchers.not(Matchers.containsString("admin_" + adminId + "@securepay.internal"))))
                .andExpect(content().string(Matchers.not(Matchers.containsString("alice_" + customerId + "@example.com"))));

        mockMvc.perform(get("/api/admin/users/" + customerId)
                        .with(asAdmin(adminId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.profile.fullName").value("Alice Customer"))
                .andExpect(jsonPath("$.profile.email").value(Matchers.containsString("***")))
                .andExpect(jsonPath("$.profile.email").value(Matchers.not(Matchers.containsString("alice_" + customerId))))
                .andExpect(content().string(Matchers.not(Matchers.containsString("alice_" + customerId + "@example.com"))));
    }

    @Test
    @DisplayName("Admin config API: validation, auditing, and maintenance mode enforcement")
    void testAdminConfigAndMaintenanceMode() throws Exception {
        // 1. Get configs
        mockMvc.perform(get("/api/admin/config").with(asAdmin(adminId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(Matchers.greaterThanOrEqualTo(6)));

        // 2. Update config valid value
        mockMvc.perform(put("/api/admin/config/fraud.hold_score_threshold")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(JSON_MAPPER.writeValueAsString(new UpdateConfigRequest("65")))
                        .with(asAdmin(adminId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.configValue").value("65"));

        assertThat(configService.getFraudHoldScoreThreshold()).isEqualTo(65);

        // 3. Update config invalid value -> 400
        mockMvc.perform(put("/api/admin/config/fraud.hold_score_threshold")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(JSON_MAPPER.writeValueAsString(new UpdateConfigRequest("200")))
                        .with(asAdmin(adminId)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_CONFIG_VALUE"));

        // 4. Update unknown key -> 404
        mockMvc.perform(put("/api/admin/config/invalid.random.key")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(JSON_MAPPER.writeValueAsString(new UpdateConfigRequest("123")))
                        .with(asAdmin(adminId)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CONFIG_KEY_NOT_FOUND"));

        // 5. Toggle maintenance mode ON
        mockMvc.perform(put("/api/admin/config/ops.maintenance_mode")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(JSON_MAPPER.writeValueAsString(new UpdateConfigRequest("true")))
                        .with(asAdmin(adminId)))
                .andExpect(status().isOk());

        assertThat(configService.isMaintenanceMode()).isTrue();

        // 6. Money moving operation returns 503 MAINTENANCE_MODE
        mockMvc.perform(post("/api/wallet/topups")
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amountMinor\":100000}")
                        .with(asCustomer(customerId)))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("MAINTENANCE_MODE"));

        // Reads continue to work in maintenance mode
        mockMvc.perform(get("/api/profile").with(asCustomer(customerId)))
                .andExpect(status().isOk());

        // 7. Toggle maintenance mode OFF
        mockMvc.perform(put("/api/admin/config/ops.maintenance_mode")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(JSON_MAPPER.writeValueAsString(new UpdateConfigRequest("false")))
                        .with(asAdmin(adminId)))
                .andExpect(status().isOk());

        assertThat(configService.isMaintenanceMode()).isFalse();
    }

    @Test
    @DisplayName("Admin health endpoint reports real signals and overall status")
    void testAdminHealthEndpoint() throws Exception {
        mockMvc.perform(get("/api/admin/health").with(asAdmin(adminId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").exists())
                .andExpect(jsonPath("$.database.status").value("UP"))
                .andExpect(jsonPath("$.database.latencyMs").isNumber())
                .andExpect(jsonPath("$.kafka.status").value("UP"))
                .andExpect(jsonPath("$.outbox.status").exists())
                .andExpect(jsonPath("$.system.version").exists())
                .andExpect(jsonPath("$.system.uptimeSeconds").isNumber());
    }

    @Test
    @DisplayName("Profile GET and PUT, Keycloak sync, security activity, and validation")
    void testProfileAndSecurityActivity() throws Exception {
        // 1. GET Profile
        mockMvc.perform(get("/api/profile").with(asCustomer(customerId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fullName").value("Alice Customer"))
                .andExpect(jsonPath("$.email").value("alice_" + customerId + "@example.com"))
                .andExpect(jsonPath("$.mfaEnabled").value(true));

        // 2. PUT Profile valid
        mockMvc.perform(put("/api/profile")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(JSON_MAPPER.writeValueAsString(new UpdateProfileRequest("Alice Smith")))
                        .with(asCustomer(customerId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fullName").value("Alice Smith"));

        verify(keycloakAdminClient, atLeastOnce()).updateUserFullName(customerId.toString(), "Alice Smith");

        // 3. Security activity record created
        mockMvc.perform(get("/api/security/activity").with(asCustomer(customerId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].eventType").value("PROFILE_UPDATE"))
                .andExpect(jsonPath("$.content[0].outcome").value("SUCCESS"));

        // 4. PUT Profile invalid length (< 2 chars) -> 400
        mockMvc.perform(put("/api/profile")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(JSON_MAPPER.writeValueAsString(new UpdateProfileRequest("A")))
                        .with(asCustomer(customerId)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }
}
