package com.securepay.common.config;

import com.securepay.common.deadletter.service.DatabaseMirroringDeadLetterRecoverer;
import com.securepay.common.deadletter.service.FailedEventService;
import com.securepay.common.event.KafkaTopicConstants;
import org.apache.kafka.clients.admin.NewTopic;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.TopicBuilder;
import org.springframework.kafka.core.KafkaOperations;
import org.springframework.kafka.listener.CommonErrorHandler;
import org.springframework.kafka.listener.DefaultErrorHandler;
import org.springframework.util.backoff.FixedBackOff;

@Configuration
public class KafkaConfig {

    @Bean
    public NewTopic paymentEventsTopic() {
        return TopicBuilder.name(KafkaTopicConstants.PAYMENT_EVENTS).partitions(1).replicas(1).build();
    }

    @Bean
    public NewTopic walletEventsTopic() {
        return TopicBuilder.name(KafkaTopicConstants.WALLET_EVENTS).partitions(1).replicas(1).build();
    }

    @Bean
    public NewTopic transferEventsTopic() {
        return TopicBuilder.name(KafkaTopicConstants.TRANSFER_EVENTS).partitions(1).replicas(1).build();
    }

    @Bean
    public NewTopic fraudEventsTopic() {
        return TopicBuilder.name(KafkaTopicConstants.FRAUD_EVENTS).partitions(1).replicas(1).build();
    }

    @Bean
    public NewTopic notificationEventsTopic() {
        return TopicBuilder.name(KafkaTopicConstants.NOTIFICATION_EVENTS).partitions(1).replicas(1).build();
    }

    @Bean
    public NewTopic auditEventsTopic() {
        return TopicBuilder.name(KafkaTopicConstants.AUDIT_EVENTS).partitions(1).replicas(1).build();
    }

    @Bean
    public CommonErrorHandler commonErrorHandler(
            KafkaOperations<Object, Object> kafkaOperations,
            FailedEventService failedEventService
    ) {
        DatabaseMirroringDeadLetterRecoverer recoverer =
                new DatabaseMirroringDeadLetterRecoverer(kafkaOperations, failedEventService);
        // Bounded retry with 3 attempts and 1 second fixed backoff, then dead-letter recovery
        FixedBackOff backOff = new FixedBackOff(1000L, 3L);
        return new DefaultErrorHandler(recoverer, backOff);
    }
}
