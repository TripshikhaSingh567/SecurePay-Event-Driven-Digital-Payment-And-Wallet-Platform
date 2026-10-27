package com.securepay.transfer.beneficiary.api;

import com.securepay.transfer.beneficiary.domain.BeneficiaryStatus;
import java.time.Instant;
import java.util.UUID;

public record BeneficiaryResponse(
        UUID id,
        UUID beneficiaryUserId,
        String fullName,
        String maskedEmail,
        String nickname,
        BeneficiaryStatus status,
        Instant createdAt
) {}
