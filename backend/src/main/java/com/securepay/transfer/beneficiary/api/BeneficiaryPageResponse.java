package com.securepay.transfer.beneficiary.api;

import java.util.List;

public record BeneficiaryPageResponse(
        List<BeneficiaryResponse> content,
        int page,
        int size,
        long totalElements,
        int totalPages
) {}
