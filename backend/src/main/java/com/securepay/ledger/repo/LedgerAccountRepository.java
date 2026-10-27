package com.securepay.ledger.repo;

import com.securepay.ledger.domain.LedgerAccount;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface LedgerAccountRepository extends JpaRepository<LedgerAccount, UUID> {

    Optional<LedgerAccount> findByOwnerUserId(UUID ownerUserId);

    Optional<LedgerAccount> findByCode(String code);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT a FROM LedgerAccount a WHERE a.id IN :ids ORDER BY a.id ASC")
    List<LedgerAccount> findByIdInOrderByIdAscForUpdate(@Param("ids") List<UUID> ids);
}
