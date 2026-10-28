package com.securepay.notification.api;

import com.securepay.notification.domain.Notification;

import java.time.Instant;
import java.util.UUID;

public record NotificationResponse(
        UUID id,
        String userId,
        String type,
        String title,
        String message,
        boolean read,
        UUID relatedTransactionId,
        Instant createdAt
) {
    public static NotificationResponse from(Notification n) {
        return new NotificationResponse(
                n.getId(),
                n.getUserId(),
                n.getType(),
                n.getTitle(),
                n.getMessage(),
                n.isRead(),
                n.getRelatedTransactionId(),
                n.getCreatedAt()
        );
    }
}
