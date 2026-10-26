package com.securepay.identity.service;

import com.securepay.common.api.RateLimitExceededException;
import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class RegistrationRateLimiter {

    private final Map<String, Bucket> ipBuckets = new ConcurrentHashMap<>();

    private Bucket createNewBucket() {
        Bandwidth limit = Bandwidth.builder()
                .capacity(5)
                .refillGreedy(5, Duration.ofMinutes(1))
                .build();
        return Bucket.builder()
                .addLimit(limit)
                .build();
    }

    public void checkRateLimit(String clientIp) {
        String key = (clientIp == null || clientIp.isBlank()) ? "unknown" : clientIp.trim();
        Bucket bucket = ipBuckets.computeIfAbsent(key, k -> createNewBucket());
        if (!bucket.tryConsume(1)) {
            throw new RateLimitExceededException("Too many registration requests. Please wait and try again later.");
        }
    }

    // Helper for testing rate limit reset
    public void reset() {
        ipBuckets.clear();
    }
}
