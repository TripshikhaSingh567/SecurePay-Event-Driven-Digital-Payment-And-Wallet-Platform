package com.securepay.merchant.api.dto;

import java.util.List;

public record MerchantRefundPageResponse(
        List<MerchantRefundDetailResponse> items,
        int pageNumber,
        int pageSize,
        long totalElements,
        int totalPages
) {
}
