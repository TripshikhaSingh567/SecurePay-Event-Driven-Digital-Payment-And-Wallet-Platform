package com.securepay.fraud.domain;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class FraudEngineTest {

    private final FraudConfig defaultConfig = new FraudConfig(
            2_500_000L, // 25,000 INR
            5,          // 5 transfers
            10,         // 10 minutes
            5_000_000L, // 50,000 INR
            3,          // 3 failed topups
            50          // hold at score 50
    );

    @Test
    @DisplayName("Null arguments throw IllegalArgumentException")
    void nullArgumentsThrow() {
        FraudContext context = new FraudContext(1000L, 1, 1000L, 0, false);
        assertThatThrownBy(() -> FraudEngine.evaluate(null, defaultConfig))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> FraudEngine.evaluate(context, null))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @DisplayName("Clean transfer triggers no rules: score 0, LOW severity, not held")
    void cleanTransferTriggersNoRules() {
        FraudContext context = new FraudContext(
                50_000L, // 500 INR
                1,       // 1 transfer in window
                50_000L, // 500 INR aggregate
                0,       // 0 failed topups
                false    // not first transfer to recipient
        );

        FraudEvaluationResult result = FraudEngine.evaluate(context, defaultConfig);

        assertThat(result.riskScore()).isEqualTo(0);
        assertThat(result.severity()).isEqualTo(FraudSeverity.LOW);
        assertThat(result.isHeld()).isFalse();
        assertThat(result.triggeredRules()).isEmpty();
    }

    @Test
    @DisplayName("R1: Large amount >= 25,000 INR triggers +50 points and holds for review")
    void rule1LargeAmountTriggered() {
        FraudContext context = new FraudContext(
                2_500_000L, // 25,000 INR
                1,
                2_500_000L,
                0,
                false
        );

        FraudEvaluationResult result = FraudEngine.evaluate(context, defaultConfig);

        assertThat(result.riskScore()).isEqualTo(50);
        assertThat(result.severity()).isEqualTo(FraudSeverity.MEDIUM);
        assertThat(result.isHeld()).isTrue();
        assertThat(result.triggeredRules()).hasSize(1);
        TriggeredRule rule = result.triggeredRules().getFirst();
        assertThat(rule.code()).isEqualTo("R1_LARGE_AMOUNT");
        assertThat(rule.points()).isEqualTo(50);
    }

    @Test
    @DisplayName("R1: Amount strictly below 25,000 INR does not trigger R1")
    void rule1LargeAmountNotTriggeredBelowThreshold() {
        FraudContext context = new FraudContext(
                2_499_999L,
                1,
                2_499_999L,
                0,
                false
        );

        FraudEvaluationResult result = FraudEngine.evaluate(context, defaultConfig);

        assertThat(result.riskScore()).isEqualTo(0);
        assertThat(result.isHeld()).isFalse();
        assertThat(result.triggeredRules()).isEmpty();
    }

    @Test
    @DisplayName("R2: High velocity >= 5 transfers in window triggers +40 points (score 40 -> MEDIUM, not held)")
    void rule2VelocityTriggered() {
        FraudContext context = new FraudContext(
                10_000L,
                5, // 5 transfers in 10 minutes
                50_000L,
                0,
                false
        );

        FraudEvaluationResult result = FraudEngine.evaluate(context, defaultConfig);

        assertThat(result.riskScore()).isEqualTo(40);
        assertThat(result.severity()).isEqualTo(FraudSeverity.MEDIUM);
        assertThat(result.isHeld()).isFalse(); // 40 < 50
        assertThat(result.triggeredRules()).hasSize(1);
        assertThat(result.triggeredRules().getFirst().code()).isEqualTo("R2_VELOCITY");
    }

    @Test
    @DisplayName("R3: 24h aggregate >= 50,000 INR triggers +40 points")
    void rule3AggregateTriggered() {
        FraudContext context = new FraudContext(
                10_000L,
                2,
                5_000_000L, // 50,000 INR cumulative
                0,
                false
        );

        FraudEvaluationResult result = FraudEngine.evaluate(context, defaultConfig);

        assertThat(result.riskScore()).isEqualTo(40);
        assertThat(result.severity()).isEqualTo(FraudSeverity.MEDIUM);
        assertThat(result.isHeld()).isFalse();
        assertThat(result.triggeredRules()).hasSize(1);
        assertThat(result.triggeredRules().getFirst().code()).isEqualTo("R3_AGGREGATE");
    }

    @Test
    @DisplayName("R4: Failed topups >= 3 in 24h triggers +30 points (score 30 -> LOW severity, not held)")
    void rule4FailedTopupsTriggered() {
        FraudContext context = new FraudContext(
                10_000L,
                1,
                10_000L,
                3, // 3 failed topups
                false
        );

        FraudEvaluationResult result = FraudEngine.evaluate(context, defaultConfig);

        assertThat(result.riskScore()).isEqualTo(30);
        assertThat(result.severity()).isEqualTo(FraudSeverity.LOW); // 30 < 40
        assertThat(result.isHeld()).isFalse();
        assertThat(result.triggeredRules()).hasSize(1);
        assertThat(result.triggeredRules().getFirst().code()).isEqualTo("R4_FAILED_PAYMENTS");
    }

    @Test
    @DisplayName("R5: First transfer to new recipient with amount >= 10,000 INR triggers +20 points")
    void rule5NewRecipientTriggered() {
        FraudContext context = new FraudContext(
                1_000_000L, // 10,000 INR
                1,
                1_000_000L,
                0,
                true // first transfer
        );

        FraudEvaluationResult result = FraudEngine.evaluate(context, defaultConfig);

        assertThat(result.riskScore()).isEqualTo(20);
        assertThat(result.severity()).isEqualTo(FraudSeverity.LOW);
        assertThat(result.isHeld()).isFalse();
        assertThat(result.triggeredRules()).hasSize(1);
        assertThat(result.triggeredRules().getFirst().code()).isEqualTo("R5_NEW_RECIPIENT");
    }

    @Test
    @DisplayName("R5: First transfer with amount < 10,000 INR does not trigger R5")
    void rule5NewRecipientNotTriggeredForSmallAmount() {
        FraudContext context = new FraudContext(
                999_999L,
                1,
                999_999L,
                0,
                true // first transfer, but below threshold
        );

        FraudEvaluationResult result = FraudEngine.evaluate(context, defaultConfig);

        assertThat(result.riskScore()).isEqualTo(0);
        assertThat(result.triggeredRules()).isEmpty();
    }

    @Test
    @DisplayName("R5: Repeat recipient with amount >= 10,000 INR does not trigger R5")
    void rule5NewRecipientNotTriggeredForRepeatRecipient() {
        FraudContext context = new FraudContext(
                1_500_000L,
                1,
                1_500_000L,
                0,
                false // not first transfer
        );

        FraudEvaluationResult result = FraudEngine.evaluate(context, defaultConfig);

        assertThat(result.riskScore()).isEqualTo(0);
        assertThat(result.triggeredRules()).isEmpty();
    }

    @Test
    @DisplayName("Combination R4 (30) + R5 (20) = 50 points -> MEDIUM severity, held for review")
    void combinationR4AndR5ReachesHoldThreshold() {
        FraudContext context = new FraudContext(
                1_000_000L,
                1,
                1_000_000L,
                3,    // R4 (+30)
                true  // R5 (+20)
        );

        FraudEvaluationResult result = FraudEngine.evaluate(context, defaultConfig);

        assertThat(result.riskScore()).isEqualTo(50);
        assertThat(result.severity()).isEqualTo(FraudSeverity.MEDIUM);
        assertThat(result.isHeld()).isTrue();
        assertThat(result.triggeredRules()).hasSize(2);
    }

    @Test
    @DisplayName("Combination R2 (40) + R3 (40) = 80 points -> HIGH severity, held for review")
    void combinationR2AndR3ReachesHighSeverity() {
        FraudContext context = new FraudContext(
                10_000L,
                5,          // R2 (+40)
                5_000_000L, // R3 (+40)
                0,
                false
        );

        FraudEvaluationResult result = FraudEngine.evaluate(context, defaultConfig);

        assertThat(result.riskScore()).isEqualTo(80);
        assertThat(result.severity()).isEqualTo(FraudSeverity.HIGH); // 80 >= 70
        assertThat(result.isHeld()).isTrue();
        assertThat(result.triggeredRules()).hasSize(2);
    }

    @Test
    @DisplayName("All 5 rules triggered: score 180 -> HIGH severity, held for review, 5 triggered rules")
    void allRulesTriggered() {
        FraudContext context = new FraudContext(
                2_500_000L, // R1 (+50)
                5,          // R2 (+40)
                5_000_000L, // R3 (+40)
                3,          // R4 (+30)
                true        // R5 (+20)
        );

        FraudEvaluationResult result = FraudEngine.evaluate(context, defaultConfig);

        assertThat(result.riskScore()).isEqualTo(180);
        assertThat(result.severity()).isEqualTo(FraudSeverity.HIGH);
        assertThat(result.isHeld()).isTrue();
        assertThat(result.triggeredRules()).hasSize(5);
        List<String> codes = result.triggeredRules().stream().map(TriggeredRule::code).toList();
        assertThat(codes).containsExactly(
                "R1_LARGE_AMOUNT",
                "R2_VELOCITY",
                "R3_AGGREGATE",
                "R4_FAILED_PAYMENTS",
                "R5_NEW_RECIPIENT"
        );
    }
}
