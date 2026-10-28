package com.securepay.notification.service;

import com.securepay.notification.domain.Notification;
import com.securepay.notification.repo.NotificationRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.UUID;

@Service
public class NotificationServiceImpl implements NotificationService {

    private static final Logger log = LoggerFactory.getLogger(NotificationServiceImpl.class);

    private final NotificationRepository notificationRepository;

    public NotificationServiceImpl(NotificationRepository notificationRepository) {
        this.notificationRepository = notificationRepository;
    }

    @Override
    @Transactional
    public Notification createNotification(
            String userId,
            String type,
            String title,
            String message,
            UUID relatedTransactionId
    ) {
        Notification notification = new Notification(
                UUID.randomUUID(),
                userId,
                type,
                title,
                message,
                false,
                relatedTransactionId,
                Instant.now()
        );
        Notification saved = notificationRepository.save(notification);
        log.info("Created notification id={} user={} type='{}'", saved.getId(), userId, type);
        return saved;
    }

    @Override
    @Transactional(readOnly = true)
    public Page<Notification> getNotifications(String userId, Boolean unread, Pageable pageable) {
        if (Boolean.TRUE.equals(unread)) {
            return notificationRepository.findByUserIdAndReadOrderByCreatedAtDesc(userId, false, pageable);
        } else if (Boolean.FALSE.equals(unread)) {
            return notificationRepository.findByUserIdAndReadOrderByCreatedAtDesc(userId, true, pageable);
        }
        return notificationRepository.findByUserIdOrderByCreatedAtDesc(userId, pageable);
    }

    @Override
    @Transactional(readOnly = true)
    public long getUnreadCount(String userId) {
        return notificationRepository.countByUserIdAndReadFalse(userId);
    }

    @Override
    @Transactional
    public Notification markAsRead(UUID id, String userId) {
        Notification notification = notificationRepository.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new NotificationNotFoundException("Notification not found: " + id));
        if (!notification.isRead()) {
            notification.setRead(true);
            notificationRepository.save(notification);
        }
        return notification;
    }

    @Override
    @Transactional
    public int markAllAsRead(String userId) {
        return notificationRepository.markAllAsRead(userId);
    }
}
