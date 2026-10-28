package com.securepay.merchant.api.dto;

import java.util.List;

public record MerchantPaymentPageResponse(
        List<MerchantPaymentItemResponse> items,
        int pageNumber,
        int pageSize,
        long totalElements,
        int totalPages
) {
}
