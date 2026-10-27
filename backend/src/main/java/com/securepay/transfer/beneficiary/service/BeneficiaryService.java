package com.securepay.transfer.beneficiary.service;

import com.securepay.transfer.beneficiary.api.BeneficiaryPageResponse;
import com.securepay.transfer.beneficiary.api.BeneficiaryResponse;
import com.securepay.transfer.beneficiary.api.CreateBeneficiaryRequest;
import com.securepay.transfer.beneficiary.domain.BeneficiaryStatus;
import org.springframework.data.domain.Pageable;

import java.util.UUID;

public interface BeneficiaryService {

    BeneficiaryResponse addBeneficiary(UUID ownerUserId, CreateBeneficiaryRequest request, String clientIp, String userAgent);

    BeneficiaryPageResponse getBeneficiaries(UUID ownerUserId, BeneficiaryStatus status, Pageable pageable);

    BeneficiaryResponse getBeneficiary(UUID ownerUserId, UUID beneficiaryId);

    BeneficiaryResponse blockBeneficiary(UUID ownerUserId, UUID beneficiaryId, String clientIp, String userAgent);

    BeneficiaryResponse unblockBeneficiary(UUID ownerUserId, UUID beneficiaryId, String clientIp, String userAgent);
}
