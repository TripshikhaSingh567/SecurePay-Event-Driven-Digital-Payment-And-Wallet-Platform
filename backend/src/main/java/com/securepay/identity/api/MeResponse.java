package com.securepay.identity.api;

import java.util.List;

public record MeResponse(
        String sub,
        String email,
        String fullName,
        String accountType,
        List<String> roles,
        boolean onboardingCompleted
) {
}
