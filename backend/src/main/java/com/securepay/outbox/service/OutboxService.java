package com.securepay.outbox.service;

public interface OutboxService {
    void recordEvent(String aggregateType, String aggregateId, String eventType, String payload);
}
