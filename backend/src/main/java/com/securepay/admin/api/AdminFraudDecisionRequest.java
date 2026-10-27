package com.securepay.admin.api;

import jakarta.validation.constraints.Size;

public record AdminFraudDecisionRequest(
        @Size(max = 500, message = "Decision note cannot exceed 500 characters")
        String note
) {}
