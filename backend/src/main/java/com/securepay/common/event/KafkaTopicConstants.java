package com.securepay.common.event;

public final class KafkaTopicConstants {
    private KafkaTopicConstants() {}

    public static final String PAYMENT_EVENTS = "payment.events";
    public static final String WALLET_EVENTS = "wallet.events";
    public static final String TRANSFER_EVENTS = "transfer.events";
    public static final String FRAUD_EVENTS = "fraud.events";
    public static final String NOTIFICATION_EVENTS = "notification.events";
    public static final String AUDIT_EVENTS = "audit.events";

    public static final String[] ALL_TOPICS = {
            PAYMENT_EVENTS,
            WALLET_EVENTS,
            TRANSFER_EVENTS,
            FRAUD_EVENTS,
            NOTIFICATION_EVENTS,
            AUDIT_EVENTS
    };
}
