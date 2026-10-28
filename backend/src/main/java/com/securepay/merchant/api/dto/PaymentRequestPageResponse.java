package com.securepay.merchant.api.dto;

import java.util.List;

public record PaymentRequestPageResponse(
        List<PaymentRequestResponse> items,
        int pageNumber,
        int pageSize,
        long totalElements,
        int totalPages
) {
}
