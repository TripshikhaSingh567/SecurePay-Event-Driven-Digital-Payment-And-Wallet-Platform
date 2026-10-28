package com.securepay.common.deadletter.service;

import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.core.KafkaOperations;
import org.springframework.kafka.listener.DeadLetterPublishingRecoverer;

public class DatabaseMirroringDeadLetterRecoverer extends DeadLetterPublishingRecoverer {

    private static final Logger log = LoggerFactory.getLogger(DatabaseMirroringDeadLetterRecoverer.class);

    private final FailedEventService failedEventService;

    public DatabaseMirroringDeadLetterRecoverer(
            KafkaOperations<?, ?> template,
            FailedEventService failedEventService
    ) {
        super(template);
        this.failedEventService = failedEventService;
    }

    @Override
    public void accept(ConsumerRecord<?, ?> record, Exception exception) {
        // 1. Publish to Kafka Dead Letter Topic (retaining existing DLT behavior)
        super.accept(record, exception);

        // 2. Mirror into failed_event database table for admin health observability
        try {
            failedEventService.recordFailedEvent(record, exception);
        } catch (Exception e) {
            log.error("Failed to mirror dead-letter record into failed_event table: {}", e.getMessage(), e);
        }
    }
}
