package com.securepay.common.idempotency;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Optional;

@Service
public class IdempotencyServiceImpl implements IdempotencyService {

    private final IdempotencyRecordRepository repository;

    public IdempotencyServiceImpl(IdempotencyRecordRepository repository) {
        this.repository = repository;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<IdempotencyRecord> check(String userId, String idempotencyKey, String requestPayload) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            return Optional.empty();
        }

        String payloadHash = hashPayload(requestPayload);
        Optional<IdempotencyRecord> existing = repository.findByUserIdAndIdempotencyKey(userId, idempotencyKey);
        if (existing.isPresent()) {
            IdempotencyRecord record = existing.get();
            if (!record.getRequestHash().equals(payloadHash)) {
                throw new IdempotencyPayloadMismatchException("Idempotency key was previously used with a different request payload");
            }
            return Optional.of(record);
        }
        return Optional.empty();
    }

    @Override
    @Transactional
    public void record(String userId, String idempotencyKey, String requestPayload, int status, String responseBody) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            return;
        }

        String payloadHash = hashPayload(requestPayload);
        try {
            IdempotencyRecord record = new IdempotencyRecord(
                    userId,
                    idempotencyKey,
                    payloadHash,
                    status,
                    responseBody
            );
            repository.save(record);
        } catch (DataIntegrityViolationException e) {
            Optional<IdempotencyRecord> existing = repository.findByUserIdAndIdempotencyKey(userId, idempotencyKey);
            if (existing.isPresent() && !existing.get().getRequestHash().equals(payloadHash)) {
                throw new IdempotencyPayloadMismatchException("Idempotency key was previously used with a different request payload");
            }
        }
    }

    @Override
    public String hashPayload(String payload) {
        if (payload == null) {
            payload = "";
        }
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(payload.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 algorithm not available", e);
        }
    }
}
