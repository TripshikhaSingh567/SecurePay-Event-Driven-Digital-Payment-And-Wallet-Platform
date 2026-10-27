package com.securepay.fraud.domain;

import java.util.List;

public record FraudEvaluationResult(
        int riskScore,
        FraudSeverity severity,
        boolean isHeld,
        List<TriggeredRule> triggeredRules
) {}
