package com.securepay.common.appconfig;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ConfigServiceImpl implements ConfigService {

    private static final Logger log = LoggerFactory.getLogger(ConfigServiceImpl.class);

    public static final String KEY_TRANSFER_MIN = "transfer.min_amount_minor";
    public static final String KEY_TRANSFER_MAX = "transfer.max_amount_minor";
    public static final String KEY_TRANSFER_DAILY_LIMIT = "transfer.daily_limit_minor";
    public static final String KEY_FRAUD_AMOUNT_THRESHOLD = "fraud.amount_threshold_minor";
    public static final String KEY_FRAUD_VELOCITY_COUNT = "fraud.velocity_count";
    public static final String KEY_FRAUD_VELOCITY_WINDOW = "fraud.velocity_window_minutes";
    public static final String KEY_FRAUD_AGGREGATE_LIMIT = "fraud.aggregate_limit_minor";
    public static final String KEY_FRAUD_FAILED_TOPUPS = "fraud.failed_topups_threshold";
    public static final String KEY_FRAUD_HOLD_SCORE = "fraud.hold_score_threshold";

    public static final long DEFAULT_TRANSFER_MIN = 100L;
    public static final long DEFAULT_TRANSFER_MAX = 5_000_000L;
    public static final long DEFAULT_TRANSFER_DAILY_LIMIT = 10_000_000L;
    public static final long DEFAULT_FRAUD_AMOUNT_THRESHOLD = 2_500_000L;
    public static final int DEFAULT_FRAUD_VELOCITY_COUNT = 5;
    public static final int DEFAULT_FRAUD_VELOCITY_WINDOW = 10;
    public static final long DEFAULT_FRAUD_AGGREGATE_LIMIT = 5_000_000L;
    public static final int DEFAULT_FRAUD_FAILED_TOPUPS = 3;
    public static final int DEFAULT_FRAUD_HOLD_SCORE = 50;

    private final ApplicationConfigurationRepository repository;

    public ConfigServiceImpl(ApplicationConfigurationRepository repository) {
        this.repository = repository;
    }

    @Override
    @Transactional(readOnly = true)
    public long getTransferMinAmountMinor() {
        return getLong(KEY_TRANSFER_MIN, DEFAULT_TRANSFER_MIN, 1L, Long.MAX_VALUE);
    }

    @Override
    @Transactional(readOnly = true)
    public long getTransferMaxAmountMinor() {
        return getLong(KEY_TRANSFER_MAX, DEFAULT_TRANSFER_MAX, 1L, Long.MAX_VALUE);
    }

    @Override
    @Transactional(readOnly = true)
    public long getTransferDailyLimitMinor() {
        return getLong(KEY_TRANSFER_DAILY_LIMIT, DEFAULT_TRANSFER_DAILY_LIMIT, 1L, Long.MAX_VALUE);
    }

    @Override
    @Transactional(readOnly = true)
    public long getFraudAmountThresholdMinor() {
        return getLong(KEY_FRAUD_AMOUNT_THRESHOLD, DEFAULT_FRAUD_AMOUNT_THRESHOLD, 1L, Long.MAX_VALUE);
    }

    @Override
    @Transactional(readOnly = true)
    public int getFraudVelocityCount() {
        return getInt(KEY_FRAUD_VELOCITY_COUNT, DEFAULT_FRAUD_VELOCITY_COUNT, 1, 10_000);
    }

    @Override
    @Transactional(readOnly = true)
    public int getFraudVelocityWindowMinutes() {
        return getInt(KEY_FRAUD_VELOCITY_WINDOW, DEFAULT_FRAUD_VELOCITY_WINDOW, 1, 1_440);
    }

    @Override
    @Transactional(readOnly = true)
    public long getFraudAggregateLimitMinor() {
        return getLong(KEY_FRAUD_AGGREGATE_LIMIT, DEFAULT_FRAUD_AGGREGATE_LIMIT, 1L, Long.MAX_VALUE);
    }

    @Override
    @Transactional(readOnly = true)
    public int getFraudFailedTopupsThreshold() {
        return getInt(KEY_FRAUD_FAILED_TOPUPS, DEFAULT_FRAUD_FAILED_TOPUPS, 1, 1_000);
    }

    @Override
    @Transactional(readOnly = true)
    public int getFraudHoldScoreThreshold() {
        return getInt(KEY_FRAUD_HOLD_SCORE, DEFAULT_FRAUD_HOLD_SCORE, 1, 100);
    }

    private long getLong(String key, long defaultValue, long min, long max) {
        try {
            return repository.findById(key)
                    .map(ApplicationConfiguration::getConfigValue)
                    .map(String::trim)
                    .map(Long::parseLong)
                    .filter(val -> val >= min && val <= max)
                    .orElse(defaultValue);
        } catch (Exception e) {
            log.warn("Invalid config value for key '{}', using default {}", key, defaultValue);
            return defaultValue;
        }
    }

    private int getInt(String key, int defaultValue, int min, int max) {
        try {
            return repository.findById(key)
                    .map(ApplicationConfiguration::getConfigValue)
                    .map(String::trim)
                    .map(Integer::parseInt)
                    .filter(val -> val >= min && val <= max)
                    .orElse(defaultValue);
        } catch (Exception e) {
            log.warn("Invalid config value for key '{}', using default {}", key, defaultValue);
            return defaultValue;
        }
    }
}
