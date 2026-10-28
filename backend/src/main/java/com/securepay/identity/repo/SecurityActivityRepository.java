package com.securepay.identity.repo;

import com.securepay.identity.domain.SecurityActivity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface SecurityActivityRepository extends JpaRepository<SecurityActivity, Long> {

    List<SecurityActivity> findByUserIdOrderByCreatedAtDesc(UUID userId);

    Page<SecurityActivity> findByUserIdOrderByCreatedAtDesc(UUID userId, Pageable pageable);
}
