package com.securepay.common.deadletter.repo;

import com.securepay.common.deadletter.domain.FailedEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.UUID;

@Repository
public interface FailedEventRepository extends JpaRepository<FailedEvent, UUID> {

    long countByCreatedAtAfter(Instant after);
}
