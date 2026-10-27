package com.securepay.common.idempotency;

import java.util.Optional;

public interface IdempotencyService {

    Optional<IdempotencyRecord> check(String userId, String idempotencyKey, String requestPayload);

    void record(String userId, String idempotencyKey, String requestPayload, int status, String responseBody);

    String hashPayload(String payload);
}
