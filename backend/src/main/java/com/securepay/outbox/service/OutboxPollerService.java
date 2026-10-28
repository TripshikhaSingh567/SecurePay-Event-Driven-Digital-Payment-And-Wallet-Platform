package com.securepay.outbox.service;

import com.securepay.common.event.KafkaTopicConstants;
import com.securepay.outbox.domain.OutboxEvent;
import com.securepay.outbox.repo.OutboxEventRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.concurrent.TimeUnit;

@Service
public class OutboxPollerService {

    private static final Logger log = LoggerFactory.getLogger(OutboxPollerService.class);

    private final OutboxEventRepository outboxEventRepository;
    private final KafkaTemplate<String, String> kafkaTemplate;

    public OutboxPollerService(OutboxEventRepository outboxEventRepository, KafkaTemplate<String, String> kafkaTemplate) {
        this.outboxEventRepository = outboxEventRepository;
        this.kafkaTemplate = kafkaTemplate;
    }

    @Scheduled(fixedDelayString = "${securepay.outbox.poller.interval-ms:1000}")
    @Transactional
    public void publishUnsentEvents() {
        List<OutboxEvent> events = outboxEventRepository.findUnpublishedForUpdate(5, 50);
        if (events == null || events.isEmpty()) {
            return;
        }

        for (OutboxEvent event : events) {
            String topic = resolveTopic(event);
            try {
                kafkaTemplate.send(topic, event.getAggregateId(), event.getPayload())
                        .get(5, TimeUnit.SECONDS);

                event.setPublished(true);
                event.setPublishedAt(Instant.now());
                event.setLastError(null);
                log.info("Published outbox event id={} type={} to topic={}", event.getId(), event.getEventType(), topic);
            } catch (Exception e) {
                int newRetry = event.getRetryCount() + 1;
                event.setRetryCount(newRetry);
                String errorMsg = e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
                if (errorMsg.length() > 500) {
                    errorMsg = errorMsg.substring(0, 500);
                }
                event.setLastError(errorMsg);
                log.error("Failed to publish outbox event id={} to topic={} (attempt {}/5): {}", 
                        event.getId(), topic, newRetry, errorMsg);
            }
        }
        outboxEventRepository.saveAll(events);
    }

    private String resolveTopic(OutboxEvent event) {
        String type = event.getEventType() != null ? event.getEventType() : "";
        String agg = event.getAggregateType() != null ? event.getAggregateType() : "";
        if (agg.equals(KafkaTopicConstants.TRANSFER_EVENTS) || type.startsWith("TRANSFER_")) {
            return KafkaTopicConstants.TRANSFER_EVENTS;
        }
        if (agg.equals(KafkaTopicConstants.WALLET_EVENTS) || type.startsWith("WALLET_")) {
            return KafkaTopicConstants.WALLET_EVENTS;
        }
        if (agg.equals(KafkaTopicConstants.FRAUD_EVENTS) || type.startsWith("FRAUD_")) {
            return KafkaTopicConstants.FRAUD_EVENTS;
        }
        if (agg.equals(KafkaTopicConstants.PAYMENT_EVENTS) || type.startsWith("PAYMENT_") || type.startsWith("REFUND_")) {
            return KafkaTopicConstants.PAYMENT_EVENTS;
        }
        return agg.isBlank() ? KafkaTopicConstants.TRANSFER_EVENTS : agg;
    }
}
