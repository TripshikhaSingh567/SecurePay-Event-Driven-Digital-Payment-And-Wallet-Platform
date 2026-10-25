package com.securepay.common.event;

import java.time.Instant;

public record EventEnvelope<T>(
        String eventId,
        String eventType,
        int schemaVersion,
        String aggregateId,
        Instant occurredAt,
        T payload
) {
}
