package com.securepay.merchant.api.dto;

public record MonthlyRevenueResponse(
        String month,
        Long grossMinor,
        Long refundedMinor,
        Long netMinor
) {
}
