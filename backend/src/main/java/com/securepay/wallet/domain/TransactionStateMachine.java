package com.securepay.wallet.domain;

import java.util.Collections;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.Map;
import java.util.Set;

public class TransactionStateMachine {

    private static final Map<TransactionStatus, Set<TransactionStatus>> ALLOWED_TRANSITIONS;

    static {
        Map<TransactionStatus, Set<TransactionStatus>> map = new EnumMap<>(TransactionStatus.class);
        map.put(TransactionStatus.PENDING, EnumSet.of(TransactionStatus.SUCCESSFUL, TransactionStatus.FAILED, TransactionStatus.HELD));
        map.put(TransactionStatus.HELD, EnumSet.of(TransactionStatus.SUCCESSFUL, TransactionStatus.REVERSED));
        map.put(TransactionStatus.SUCCESSFUL, EnumSet.of(TransactionStatus.REVERSED));
        map.put(TransactionStatus.FAILED, Collections.emptySet());
        map.put(TransactionStatus.REVERSED, Collections.emptySet());
        ALLOWED_TRANSITIONS = Collections.unmodifiableMap(map);
    }

    private TransactionStateMachine() {
    }

    public static void validateTransition(TransactionStatus current, TransactionStatus target) {
        if (current == null || target == null) {
            throw new InvalidStateTransitionException("Current and target states must not be null");
        }
        if (current == target) {
            return;
        }
        Set<TransactionStatus> allowed = ALLOWED_TRANSITIONS.getOrDefault(current, Collections.emptySet());
        if (!allowed.contains(target)) {
            throw new InvalidStateTransitionException(
                    "Invalid transaction state transition from " + current + " to " + target
            );
        }
    }
}
