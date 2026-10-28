package com.securepay.outbox.repo;

import com.securepay.outbox.domain.OutboxEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface OutboxEventRepository extends JpaRepository<OutboxEvent, UUID> {

    @Query(value = "SELECT * FROM outbox_event WHERE published = false AND retry_count < :maxRetries ORDER BY occurred_at ASC LIMIT :limit FOR UPDATE SKIP LOCKED", nativeQuery = true)
    List<OutboxEvent> findUnpublishedForUpdate(@Param("maxRetries") int maxRetries, @Param("limit") int limit);

    long countByPublishedFalse();

    long countByRetryCountGreaterThanEqual(int maxRetries);

    @Query("SELECT MIN(o.occurredAt) FROM OutboxEvent o WHERE o.published = false")
    Optional<Instant> findOldestUnpublishedOccurredAt();
}
