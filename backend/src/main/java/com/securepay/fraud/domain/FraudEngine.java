package com.securepay.fraud.domain;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public final class FraudEngine {

    public static final String RULE_R1_LARGE_AMOUNT = "R1_LARGE_AMOUNT";
    public static final String RULE_R2_VELOCITY = "R2_VELOCITY";
    public static final String RULE_R3_AGGREGATE = "R3_AGGREGATE";
    public static final String RULE_R4_FAILED_PAYMENTS = "R4_FAILED_PAYMENTS";
    public static final String RULE_R5_NEW_RECIPIENT = "R5_NEW_RECIPIENT";

    public static final int POINTS_R1 = 50;
    public static final int POINTS_R2 = 40;
    public static final int POINTS_R3 = 40;
    public static final int POINTS_R4 = 30;
    public static final int POINTS_R5 = 20;

    public static final long NEW_RECIPIENT_THRESHOLD_MINOR = 1_000_000L; // 10,000 INR (1,000,000 paise)

    private FraudEngine() {
    }

    public static FraudEvaluationResult evaluate(FraudContext context, FraudConfig config) {
        if (context == null || config == null) {
            throw new IllegalArgumentException("FraudContext and FraudConfig must not be null");
        }

        List<TriggeredRule> triggeredRules = new ArrayList<>();
        int score = 0;

        // R1_LARGE_AMOUNT: amount >= amount_threshold (+50)
        if (context.amountMinor() >= config.amountThresholdMinor()) {
            score += POINTS_R1;
            triggeredRules.add(new TriggeredRule(
                    RULE_R1_LARGE_AMOUNT,
                    POINTS_R1,
                    "Transfer amount of " + context.amountMinor() + " minor units meets or exceeds large transaction threshold of " + config.amountThresholdMinor()
            ));
        }

        // R2_VELOCITY: sender made >= velocity_count transfers in the last velocity_window_minutes including this one (+40)
        if (context.transfersInVelocityWindowCount() >= config.velocityCount()) {
            score += POINTS_R2;
            triggeredRules.add(new TriggeredRule(
                    RULE_R2_VELOCITY,
                    POINTS_R2,
                    "High velocity detected: " + context.transfersInVelocityWindowCount() + " transfers in the last " + config.velocityWindowMinutes() + " minutes"
            ));
        }

        // R3_AGGREGATE: sender's non-failed transfers in the last 24h plus this one >= aggregate_limit (+40)
        if (context.aggregateTransfers24hMinor() >= config.aggregateLimitMinor()) {
            score += POINTS_R3;
            triggeredRules.add(new TriggeredRule(
                    RULE_R3_AGGREGATE,
                    POINTS_R3,
                    "Cumulative 24-hour non-failed transfer volume of " + context.aggregateTransfers24hMinor() + " minor units exceeds aggregate threshold of " + config.aggregateLimitMinor()
            ));
        }

        // R4_FAILED_PAYMENTS: >= failed_topups_threshold failed top-up attempts in the last 24h (+30)
        if (context.failedTopups24hCount() >= config.failedTopupsThreshold()) {
            score += POINTS_R4;
            triggeredRules.add(new TriggeredRule(
                    RULE_R4_FAILED_PAYMENTS,
                    POINTS_R4,
                    "Multiple failed top-up attempts detected in last 24 hours: " + context.failedTopups24hCount() + " failures"
            ));
        }

        // R5_NEW_RECIPIENT: first transfer to this beneficiary and amount >= 1,000,000 (+20)
        if (context.isFirstTransferToRecipient() && context.amountMinor() >= NEW_RECIPIENT_THRESHOLD_MINOR) {
            score += POINTS_R5;
            triggeredRules.add(new TriggeredRule(
                    RULE_R5_NEW_RECIPIENT,
                    POINTS_R5,
                    "First-time transfer to new beneficiary with high amount: " + context.amountMinor() + " minor units"
            ));
        }

        // Severity: score < 40 LOW, 40 to 69 MEDIUM, >= 70 HIGH
        FraudSeverity severity;
        if (score < 40) {
            severity = FraudSeverity.LOW;
        } else if (score < 70) {
            severity = FraudSeverity.MEDIUM;
        } else {
            severity = FraudSeverity.HIGH;
        }

        boolean isHeld = score >= config.holdScoreThreshold();

        return new FraudEvaluationResult(score, severity, isHeld, Collections.unmodifiableList(triggeredRules));
    }
}
