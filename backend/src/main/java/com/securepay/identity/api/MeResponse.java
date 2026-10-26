package com.securepay.identity.api;

import java.util.List;

public record MeResponse(
        String sub,
        String email,
        List<String> roles
) {
}
