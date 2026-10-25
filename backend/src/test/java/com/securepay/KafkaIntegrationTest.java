package com.securepay;

import com.securepay.common.event.EventEnvelope;
import com.securepay.common.event.KafkaTopicConstants;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

@SpringBootTest
@Import({TestcontainersConfiguration.class, KafkaIntegrationTest.TestConsumerConfiguration.class})
class KafkaIntegrationTest {

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @Autowired
    private KafkaTemplate<String, Object> kafkaTemplate;

    @Autowired
    private BlockingQueue<EventEnvelope<?>> receivedEvents;

    @TestConfiguration
    static class TestConsumerConfiguration {

        private final BlockingQueue<EventEnvelope<?>> queue = new LinkedBlockingQueue<>();

        @Bean
        public BlockingQueue<EventEnvelope<?>> receivedEvents() {
            return queue;
        }

        @KafkaListener(topics = KafkaTopicConstants.PAYMENT_EVENTS, groupId = "kafka-integration-test-group")
        public void handlePaymentEvent(EventEnvelope<?> envelope) {
            queue.offer(envelope);
        }
    }

    @Test
    void shouldPublishAndConsumeEventEnvelope() throws Exception {
        String eventId = UUID.randomUUID().toString();
        String aggregateId = "order_12345";
        Instant now = Instant.now();
        EventEnvelope<Map<String, Object>> envelope = new EventEnvelope<>(
                eventId,
                "PAYMENT_TEST_EVENT",
                1,
                aggregateId,
                now,
                Map.of("amount", 1000, "currency", "INR")
        );

        kafkaTemplate.send(KafkaTopicConstants.PAYMENT_EVENTS, aggregateId, envelope).get(10, TimeUnit.SECONDS);

        EventEnvelope<?> consumed = receivedEvents.poll(20, TimeUnit.SECONDS);
        assertNotNull(consumed, "Event envelope should be received by consumer");
        assertEquals(eventId, consumed.eventId());
        assertEquals("PAYMENT_TEST_EVENT", consumed.eventType());
        assertEquals(1, consumed.schemaVersion());
        assertEquals(aggregateId, consumed.aggregateId());
        assertNotNull(consumed.payload());
    }
}
