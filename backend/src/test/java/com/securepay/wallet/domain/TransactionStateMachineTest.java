package com.securepay.wallet.domain;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class TransactionStateMachineTest {

    @ParameterizedTest
    @CsvSource({
            "PENDING, SUCCESSFUL",
            "PENDING, FAILED",
            "PENDING, HELD",
            "HELD, SUCCESSFUL",
            "HELD, REVERSED",
            "SUCCESSFUL, REVERSED",
            "PENDING, PENDING",
            "HELD, HELD",
            "SUCCESSFUL, SUCCESSFUL",
            "FAILED, FAILED",
            "REVERSED, REVERSED"
    })
    @DisplayName("Allowed transitions should succeed")
    void allowedTransitions(TransactionStatus current, TransactionStatus target) {
        assertThatCode(() -> TransactionStateMachine.validateTransition(current, target))
                .doesNotThrowAnyException();
    }

    @ParameterizedTest
    @CsvSource({
            "FAILED, PENDING",
            "FAILED, SUCCESSFUL",
            "FAILED, REVERSED",
            "FAILED, HELD",
            "REVERSED, PENDING",
            "REVERSED, SUCCESSFUL",
            "REVERSED, FAILED",
            "REVERSED, HELD",
            "SUCCESSFUL, PENDING",
            "SUCCESSFUL, FAILED",
            "SUCCESSFUL, HELD",
            "PENDING, REVERSED",
            "HELD, PENDING",
            "HELD, FAILED"
    })
    @DisplayName("Disallowed transitions must throw InvalidStateTransitionException")
    void disallowedTransitions(TransactionStatus current, TransactionStatus target) {
        assertThatThrownBy(() -> TransactionStateMachine.validateTransition(current, target))
                .isInstanceOf(InvalidStateTransitionException.class)
                .hasMessageContaining("Invalid transaction state transition");
    }

    @Test
    @DisplayName("Null arguments must throw InvalidStateTransitionException")
    void nullArgumentsThrow() {
        assertThatThrownBy(() -> TransactionStateMachine.validateTransition(null, TransactionStatus.SUCCESSFUL))
                .isInstanceOf(InvalidStateTransitionException.class);
        assertThatThrownBy(() -> TransactionStateMachine.validateTransition(TransactionStatus.PENDING, null))
                .isInstanceOf(InvalidStateTransitionException.class);
    }
}
