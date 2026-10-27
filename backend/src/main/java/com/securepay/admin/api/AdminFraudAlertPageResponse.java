package com.securepay.admin.api;

import java.util.List;

public record AdminFraudAlertPageResponse(
        List<AdminFraudAlertResponse> content,
        int page,
        int size,
        long totalElements,
        int totalPages
) {}
