package com.securepay.fraud.domain;

public record TriggeredRule(
        String code,
        int points,
        String explanation
) {}
