package com.securepay.common.deadletter.service;

import com.securepay.common.deadletter.domain.FailedEvent;
import com.securepay.common.deadletter.repo.FailedEventRepository;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class FailedEventService {

    private static final Logger log = LoggerFactory.getLogger(FailedEventService.class);
    private static final JsonMapper JSON_MAPPER = JsonMapper.builder().build();
    private static final Pattern EVENT_ID_PATTERN = Pattern.compile("\"eventId\"\\s*:\\s*\"([^\"]+)\"");

    private final FailedEventRepository failedEventRepository;

    public FailedEventService(FailedEventRepository failedEventRepository) {
        this.failedEventRepository = failedEventRepository;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordFailedEvent(ConsumerRecord<?, ?> record, Exception exception) {
        String topic = record.topic() != null ? record.topic() : "unknown";
        String eventId = extractEventId(record.value());
        String consumerGroup = "securepay-consumers";

        String errorClass = exception != null ? exception.getClass().getName() : "UnknownException";
        String rawMessage = exception != null && exception.getMessage() != null
                ? exception.getMessage()
                : "Failed processing record";

        String sanitizedMessage = sanitize(rawMessage);
        if (sanitizedMessage.length() > 500) {
            sanitizedMessage = sanitizedMessage.substring(0, 497) + "...";
        }

        FailedEvent failedEvent = new FailedEvent(
                UUID.randomUUID(),
                topic,
                eventId,
                consumerGroup,
                errorClass,
                sanitizedMessage,
                Instant.now()
        );

        failedEventRepository.save(failedEvent);
        log.warn("Persisted failed_event id={} topic={} eventId={} errorClass={}",
                failedEvent.getId(), topic, eventId, errorClass);
    }

    public long countFailedEventsLast24Hours() {
        Instant twentyFourHoursAgo = Instant.now().minusSeconds(86400);
        return failedEventRepository.countByCreatedAtAfter(twentyFourHoursAgo);
    }

    private String extractEventId(Object payload) {
        if (payload == null) {
            return null;
        }
        String str = payload.toString();
        try {
            JsonNode node = JSON_MAPPER.readTree(str);
            if (node.has("eventId")) {
                return node.get("eventId").asText();
            }
        } catch (Exception ignored) {
            // Fallback to regex
            Matcher matcher = EVENT_ID_PATTERN.matcher(str);
            if (matcher.find()) {
                return matcher.group(1);
            }
        }
        return null;
    }

    private String sanitize(String message) {
        // Redact secrets, passwords, tokens, pins
        return message
                .replaceAll("(?i)(password|secret|token|totp|pin|cvv)\\s*[:=]\\s*[^\\s,;]+", "$1=[REDACTED]")
                .replaceAll("Bearer\\s+[A-Za-z0-9-_=.]+", "Bearer [REDACTED]");
    }
}
