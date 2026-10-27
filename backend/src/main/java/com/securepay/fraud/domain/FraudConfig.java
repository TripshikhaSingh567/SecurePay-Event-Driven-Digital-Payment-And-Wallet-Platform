package com.securepay.fraud.domain;

public record FraudConfig(
        long amountThresholdMinor,
        int velocityCount,
        int velocityWindowMinutes,
        long aggregateLimitMinor,
        int failedTopupsThreshold,
        int holdScoreThreshold
) {}
