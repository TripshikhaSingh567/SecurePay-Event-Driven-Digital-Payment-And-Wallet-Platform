package com.securepay.notification.service;

import com.securepay.common.consumer.ProcessedEvent;
import com.securepay.common.consumer.ProcessedEventRepository;
import com.securepay.common.event.KafkaTopicConstants;
import com.securepay.common.money.MoneyFormatter;
import com.securepay.identity.domain.UserProfile;
import com.securepay.identity.repo.UserProfileRepository;
import com.securepay.wallet.domain.Transaction;
import com.securepay.wallet.repo.TransactionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.Optional;
import java.util.UUID;

@Service
public class NotificationConsumer {

    private static final Logger log = LoggerFactory.getLogger(NotificationConsumer.class);
    private static final String CONSUMER_GROUP = "securepay-notifications";
    private static final JsonMapper JSON_MAPPER = JsonMapper.builder().build();

    private final ProcessedEventRepository processedEventRepository;
    private final NotificationService notificationService;
    private final UserProfileRepository userProfileRepository;
    private final TransactionRepository transactionRepository;

    public NotificationConsumer(
            ProcessedEventRepository processedEventRepository,
            NotificationService notificationService,
            UserProfileRepository userProfileRepository,
            TransactionRepository transactionRepository
    ) {
        this.processedEventRepository = processedEventRepository;
        this.notificationService = notificationService;
        this.userProfileRepository = userProfileRepository;
        this.transactionRepository = transactionRepository;
    }

    @KafkaListener(
            topics = {
                    KafkaTopicConstants.WALLET_EVENTS,
                    KafkaTopicConstants.TRANSFER_EVENTS,
                    KafkaTopicConstants.PAYMENT_EVENTS
            },
            groupId = CONSUMER_GROUP
    )
    @Transactional
    public void onEvent(String message) {
        JsonNode root;
        try {
            root = JSON_MAPPER.readTree(message);
        } catch (Exception e) {
            log.error("Failed to parse Kafka event payload in notification consumer: {}", e.getMessage());
            return;
        }

        String eventId = root.path("eventId").asText(null);
        String eventType = root.path("eventType").asText(null);
        JsonNode payload = root.path("payload");

        if (eventId == null || eventType == null) {
            log.warn("Invalid event envelope received in notification consumer (missing eventId/eventType)");
            return;
        }

        // Idempotency guard
        if (processedEventRepository.existsByEventIdAndConsumer(eventId, CONSUMER_GROUP)) {
            log.info("Duplicate event id={} already processed by {}, skipping", eventId, CONSUMER_GROUP);
            return;
        }

        log.info("Processing event id={} type={} in notification consumer", eventId, eventType);

        switch (eventType) {
            case "WALLET_CREDITED" -> handleWalletCredited(payload);
            case "TRANSFER_COMPLETED" -> handleTransferCompleted(payload);
            case "TRANSFER_HELD" -> handleTransferHeld(payload);
            case "TRANSFER_REVERSED" -> handleTransferReversed(payload);
            case "PAYMENT_RECEIVED" -> handlePaymentReceived(payload);
            case "REFUND_COMPLETED" -> handleRefundCompleted(payload);
            default -> log.debug("Event type '{}' does not require customer notifications", eventType);
        }

        processedEventRepository.save(new ProcessedEvent(eventId, CONSUMER_GROUP));
    }

    private void handleWalletCredited(JsonNode payload) {
        String userId = payload.path("userId").asText(null);
        long amountMinor = payload.path("amountMinor").asLong(0);
        String txIdStr = payload.path("transactionId").asText(null);
        UUID txId = parseUuid(txIdStr);

        if (userId != null) {
            notificationService.createNotification(
                    userId,
                    "WALLET_CREDITED",
                    "Wallet Top-up Successful",
                    MoneyFormatter.formatINR(amountMinor) + " has been credited to your wallet via Razorpay.",
                    txId
            );
        }
    }

    private void handleTransferCompleted(JsonNode payload) {
        String txIdStr = payload.path("transactionId").asText(null);
        UUID txId = parseUuid(txIdStr);
        String senderId = payload.path("senderUserId").asText(null);
        String recipientId = payload.path("recipientUserId").asText(null);
        long amountMinor = payload.path("amountMinor").asLong(0);

        String recipientName = resolveFullName(recipientId, "Recipient");
        String senderName = resolveFullName(senderId, "Sender");

        // Sender notification
        if (senderId != null) {
            notificationService.createNotification(
                    senderId,
                    "TRANSFER_SENT",
                    "Transfer Sent",
                    "You sent " + MoneyFormatter.formatINR(amountMinor) + " to " + recipientName + ".",
                    txId
            );
        }

        // Recipient notification
        if (recipientId != null) {
            notificationService.createNotification(
                    recipientId,
                    "TRANSFER_RECEIVED",
                    "Transfer Received",
                    "You received " + MoneyFormatter.formatINR(amountMinor) + " from " + senderName + ".",
                    txId
            );
        }
    }

    private void handleTransferHeld(JsonNode payload) {
        String txIdStr = payload.path("transactionId").asText(null);
        UUID txId = parseUuid(txIdStr);

        if (txId != null) {
            Optional<Transaction> txOpt = transactionRepository.findById(txId);
            if (txOpt.isPresent()) {
                Transaction tx = txOpt.get();
                String senderUserId = tx.getUserId() != null ? tx.getUserId().toString() : null;
                if (senderUserId != null) {
                    notificationService.createNotification(
                            senderUserId,
                            "TRANSFER_HELD",
                            "Transfer Held for Review",
                            "Your transfer of " + MoneyFormatter.formatINR(tx.getAmountMinor()) + " has been held for manual security review.",
                            txId
                    );
                }
            }
        }
    }

    private void handleTransferReversed(JsonNode payload) {
        String txIdStr = payload.path("transactionId").asText(null);
        UUID txId = parseUuid(txIdStr);
        String senderId = payload.path("senderUserId").asText(null);
        long amountMinor = payload.path("amountMinor").asLong(0);

        if (senderId != null) {
            notificationService.createNotification(
                    senderId,
                    "TRANSFER_REVERSED",
                    "Transfer Reversed",
                    "Your held transfer of " + MoneyFormatter.formatINR(amountMinor) + " has been reversed back to your wallet.",
                    txId
            );
        }
    }

    private void handlePaymentReceived(JsonNode payload) {
        String merchantUserId = payload.path("merchantUserId").asText(null);
        String customerUserId = payload.path("customerUserId").asText(null);
        long amountMinor = payload.path("amountMinor").asLong(0);
        String txIdStr = payload.path("transactionId").asText(null);
        UUID txId = parseUuid(txIdStr);

        String customerName = resolveFullName(customerUserId, "Customer");

        if (merchantUserId != null) {
            notificationService.createNotification(
                    merchantUserId,
                    "PAYMENT_RECEIVED",
                    "Payment Received",
                    "Received payment of " + MoneyFormatter.formatINR(amountMinor) + " from " + customerName + ".",
                    txId
            );
        }
    }

    private void handleRefundCompleted(JsonNode payload) {
        String merchantUserId = payload.path("merchantUserId").asText(null);
        String customerUserId = payload.path("customerUserId").asText(null);
        long amountMinor = payload.path("amountMinor").asLong(0);
        String refundTxIdStr = payload.path("refundTransactionId").asText(null);
        UUID refundTxId = parseUuid(refundTxIdStr);

        String merchantName = resolveFullName(merchantUserId, "Merchant");
        String customerName = resolveFullName(customerUserId, "Customer");

        // Customer notification
        if (customerUserId != null) {
            notificationService.createNotification(
                    customerUserId,
                    "REFUND_RECEIVED",
                    "Refund Received",
                    "Received a refund of " + MoneyFormatter.formatINR(amountMinor) + " from " + merchantName + ".",
                    refundTxId
            );
        }

        // Merchant notification
        if (merchantUserId != null) {
            notificationService.createNotification(
                    merchantUserId,
                    "REFUND_PROCESSED",
                    "Refund Processed",
                    "Refund of " + MoneyFormatter.formatINR(amountMinor) + " issued to " + customerName + ".",
                    refundTxId
            );
        }
    }

    private String resolveFullName(String userIdStr, String fallback) {
        if (userIdStr == null || userIdStr.isBlank()) {
            return fallback;
        }
        UUID uuid = parseUuid(userIdStr);
        if (uuid != null) {
            return userProfileRepository.findById(uuid)
                    .map(UserProfile::getFullName)
                    .filter(name -> !name.isBlank())
                    .orElse(fallback);
        }
        return fallback;
    }

    private UUID parseUuid(String str) {
        if (str == null || str.isBlank()) {
            return null;
        }
        try {
            return UUID.fromString(str);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
