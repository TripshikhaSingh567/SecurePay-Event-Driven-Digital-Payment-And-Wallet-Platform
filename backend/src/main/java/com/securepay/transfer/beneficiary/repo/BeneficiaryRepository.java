package com.securepay.transfer.beneficiary.repo;

import com.securepay.transfer.beneficiary.domain.Beneficiary;
import com.securepay.transfer.beneficiary.domain.BeneficiaryStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface BeneficiaryRepository extends JpaRepository<Beneficiary, UUID> {

    Optional<Beneficiary> findByIdAndOwnerUserId(UUID id, UUID ownerUserId);

    Optional<Beneficiary> findByOwnerUserIdAndBeneficiaryUserId(UUID ownerUserId, UUID beneficiaryUserId);

    boolean existsByOwnerUserIdAndBeneficiaryUserId(UUID ownerUserId, UUID beneficiaryUserId);

    Page<Beneficiary> findByOwnerUserId(UUID ownerUserId, Pageable pageable);

    Page<Beneficiary> findByOwnerUserIdAndStatus(UUID ownerUserId, BeneficiaryStatus status, Pageable pageable);
}
