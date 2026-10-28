package com.securepay.notification.service;

import com.securepay.notification.domain.Notification;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.UUID;

public interface NotificationService {

    Notification createNotification(
            String userId,
            String type,
            String title,
            String message,
            UUID relatedTransactionId
    );

    Page<Notification> getNotifications(String userId, Boolean unread, Pageable pageable);

    long getUnreadCount(String userId);

    Notification markAsRead(UUID id, String userId);

    int markAllAsRead(String userId);
}
