package com.securepay.merchant.api.dto;

import java.util.List;

public record MerchantSummaryResponse(
        Long grossSuccessfulMinor,
        Long successfulCount,
        Long pendingCount,
        Long refundedMinor,
        Long netMinor,
        Long walletBalanceMinor,
        List<MonthlyRevenueResponse> monthlySeries
) {
}
