package com.securepay.admin.api;

import com.securepay.common.deadletter.service.FailedEventService;
import com.securepay.fraud.domain.FraudAlertStatus;
import com.securepay.fraud.repo.FraudAlertRepository;
import com.securepay.fraud.service.TransferFraudConsumer;
import com.securepay.outbox.repo.OutboxEventRepository;
import com.securepay.wallet.domain.TransactionStatus;
import com.securepay.wallet.domain.TransactionType;
import com.securepay.wallet.repo.TransactionRepository;
import com.securepay.wallet.service.TopupReconciliationService;
import org.apache.kafka.clients.admin.AdminClient;
import org.apache.kafka.clients.admin.AdminClientConfig;
import org.apache.kafka.clients.admin.DescribeClusterResult;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.Properties;
import java.util.concurrent.TimeUnit;

@RestController
@RequestMapping("/api/admin/health")
public class AdminHealthController {

    private static final Logger log = LoggerFactory.getLogger(AdminHealthController.class);

    private final DataSource dataSource;
    private final OutboxEventRepository outboxEventRepository;
    private final FailedEventService failedEventService;
    private final TransactionRepository transactionRepository;
    private final FraudAlertRepository fraudAlertRepository;
    private final TopupReconciliationService topupReconciliationService;
    private final String bootstrapServers;
    private final String appVersion;
    private final Instant appStartTime = Instant.now();

    public AdminHealthController(
            DataSource dataSource,
            OutboxEventRepository outboxEventRepository,
            FailedEventService failedEventService,
            TransactionRepository transactionRepository,
            FraudAlertRepository fraudAlertRepository,
            TopupReconciliationService topupReconciliationService,
            @Value("${spring.kafka.bootstrap-servers:localhost:9092}") String bootstrapServers,
            @Value("${securepay.app.version:1.0.0}") String appVersion
    ) {
        this.dataSource = dataSource;
        this.outboxEventRepository = outboxEventRepository;
        this.failedEventService = failedEventService;
        this.transactionRepository = transactionRepository;
        this.fraudAlertRepository = fraudAlertRepository;
        this.topupReconciliationService = topupReconciliationService;
        this.bootstrapServers = bootstrapServers;
        this.appVersion = appVersion;
    }

    @GetMapping
    public ResponseEntity<AdminHealthResponse> getSystemHealth() {
        // 1. Database check with real query & latency measurement
        long dbStart = System.currentTimeMillis();
        AdminHealthResponse.ComponentHealth dbHealth;
        try (Connection conn = dataSource.getConnection();
             Statement stmt = conn.createStatement();
             ResultSet rs = stmt.executeQuery("SELECT 1")) {
            long dbLatency = System.currentTimeMillis() - dbStart;
            dbHealth = new AdminHealthResponse.ComponentHealth("UP", dbLatency, "Database responsive");
        } catch (Exception e) {
            log.warn("Health check: DB ping failed: {}", e.getMessage());
            dbHealth = new AdminHealthResponse.ComponentHealth("DOWN", null, "Database error: " + e.getMessage());
        }

        // 2. Kafka check with describeCluster and 3s timeout
        AdminHealthResponse.ComponentHealth kafkaHealth;
        Properties props = new Properties();
        props.put(AdminClientConfig.BOOTSTRAP_SERVERS_CONFIG, bootstrapServers);
        props.put(AdminClientConfig.REQUEST_TIMEOUT_MS_CONFIG, "3000");
        props.put(AdminClientConfig.DEFAULT_API_TIMEOUT_MS_CONFIG, "3000");
        long kafkaStart = System.currentTimeMillis();
        try (AdminClient adminClient = AdminClient.create(props)) {
            DescribeClusterResult cluster = adminClient.describeCluster();
            int nodeCount = cluster.nodes().get(3, TimeUnit.SECONDS).size();
            long kafkaLatency = System.currentTimeMillis() - kafkaStart;
            kafkaHealth = new AdminHealthResponse.ComponentHealth("UP", kafkaLatency, nodeCount + " broker node(s) connected");
        } catch (Exception e) {
            log.warn("Health check: Kafka check failed: {}", e.getMessage());
            kafkaHealth = new AdminHealthResponse.ComponentHealth("DOWN", null, "Kafka error: " + e.getMessage());
        }

        // 3. Outbox backlog checks
        long unsentOutbox = outboxEventRepository.countByPublishedFalse();
        long failedOutbox = outboxEventRepository.countByRetryCountGreaterThanEqual(5);
        Optional<Instant> oldestUnsent = outboxEventRepository.findOldestUnpublishedOccurredAt();
        Long oldestAgeSeconds = oldestUnsent.map(t -> Duration.between(t, Instant.now()).getSeconds()).orElse(null);
        String outboxStatus = (failedOutbox > 0 || unsentOutbox > 100) ? "DEGRADED" : "UP";
        AdminHealthResponse.OutboxHealth outboxHealth = new AdminHealthResponse.OutboxHealth(
                outboxStatus,
                unsentOutbox,
                failedOutbox,
                oldestAgeSeconds
        );

        // 4. Dead-letter count in last 24h
        long dltCount = failedEventService.countFailedEventsLast24Hours();
        String dltStatus = dltCount > 0 ? "DEGRADED" : "UP";
        AdminHealthResponse.DeadLetterHealth dltHealth = new AdminHealthResponse.DeadLetterHealth(dltStatus, dltCount);

        // 5. Operations signals
        Instant tenMinutesAgo = Instant.now().minus(Duration.ofMinutes(10));
        long pendingTopups = transactionRepository.countByTypeAndStatusAndCreatedAtBefore(
                TransactionType.TOPUP, TransactionStatus.PENDING, tenMinutesAgo
        );
        long heldTransfers = transactionRepository.countByStatus(TransactionStatus.HELD);
        long openAlerts = fraudAlertRepository.countByStatus(FraudAlertStatus.OPEN);

        Instant lastFraudEval = TransferFraudConsumer.getLastFraudEvaluationTimestamp();
        if (lastFraudEval == null) {
            lastFraudEval = fraudAlertRepository.findMaxCreatedAt().orElse(null);
        }
        Instant lastReconcile = topupReconciliationService.getLastReconciliationRun();

        AdminHealthResponse.OperationsHealth opsHealth = new AdminHealthResponse.OperationsHealth(
                pendingTopups,
                heldTransfers,
                openAlerts,
                lastFraudEval,
                lastReconcile
        );

        // 6. Overall Status determination
        String overallStatus;
        if ("DOWN".equals(dbHealth.status()) || "DOWN".equals(kafkaHealth.status())) {
            overallStatus = "DOWN";
        } else if ("DEGRADED".equals(outboxHealth.status())
                || "DEGRADED".equals(dltHealth.status())
                || pendingTopups > 10
                || openAlerts > 50) {
            overallStatus = "DEGRADED";
        } else {
            overallStatus = "UP";
        }

        // 7. System metadata
        long uptimeSeconds = Duration.between(appStartTime, Instant.now()).getSeconds();
        AdminHealthResponse.SystemInfo sysInfo = new AdminHealthResponse.SystemInfo(appVersion, uptimeSeconds);

        return ResponseEntity.ok(new AdminHealthResponse(
                overallStatus,
                dbHealth,
                kafkaHealth,
                outboxHealth,
                dltHealth,
                opsHealth,
                sysInfo
        ));
    }
}
