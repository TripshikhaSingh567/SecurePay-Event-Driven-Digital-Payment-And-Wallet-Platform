package com.securepay.transfer.beneficiary.service;

import com.securepay.common.api.RateLimitExceededException;
import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class BeneficiaryRateLimiter {

    private final Map<String, Bucket> userBuckets = new ConcurrentHashMap<>();

    private Bucket createNewBucket() {
        Bandwidth limit = Bandwidth.builder()
                .capacity(10)
                .refillGreedy(10, Duration.ofMinutes(1))
                .build();
        return Bucket.builder()
                .addLimit(limit)
                .build();
    }

    public void checkRateLimit(UUID userId) {
        String key = userId != null ? userId.toString() : "anonymous";
        Bucket bucket = userBuckets.computeIfAbsent(key, k -> createNewBucket());
        if (!bucket.tryConsume(1)) {
            throw new RateLimitExceededException("Rate limit exceeded for beneficiary requests. Maximum 10 requests per minute.");
        }
    }

    public void reset() {
        userBuckets.clear();
    }
}
