package com.securepay.wallet.api;

import java.util.List;

public record TransactionPageResponse(
        List<TransactionItemResponse> content,
        int page,
        int size,
        long totalElements,
        int totalPages
) {
}
