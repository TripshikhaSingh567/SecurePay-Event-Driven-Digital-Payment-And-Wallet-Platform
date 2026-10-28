package com.securepay.common.appconfig;

import com.securepay.audit.service.AuditService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Set;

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
    public static final String KEY_OPS_MAINTENANCE_MODE = "ops.maintenance_mode";

    private static final Set<String> ALLOWED_UPDATE_KEYS = Set.of(
            KEY_TRANSFER_MAX,
            KEY_TRANSFER_DAILY_LIMIT,
            KEY_FRAUD_AMOUNT_THRESHOLD,
            KEY_FRAUD_VELOCITY_COUNT,
            KEY_FRAUD_HOLD_SCORE,
            KEY_OPS_MAINTENANCE_MODE
    );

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
    private final AuditService auditService;

    public ConfigServiceImpl(ApplicationConfigurationRepository repository, AuditService auditService) {
        this.repository = repository;
        this.auditService = auditService;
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

    @Override
    @Transactional(readOnly = true)
    public boolean isMaintenanceMode() {
        try {
            return repository.findById(KEY_OPS_MAINTENANCE_MODE)
                    .map(ApplicationConfiguration::getConfigValue)
                    .map(String::trim)
                    .map(Boolean::parseBoolean)
                    .orElse(false);
        } catch (Exception e) {
            log.warn("Error reading maintenance mode status, defaulting to false: {}", e.getMessage());
            return false;
        }
    }

    @Override
    @Transactional(readOnly = true)
    public List<ApplicationConfiguration> getAllConfigurations() {
        return repository.findAll();
    }

    @Override
    @Transactional(readOnly = true)
    public ApplicationConfiguration getConfiguration(String key) {
        return repository.findById(key)
                .orElseThrow(() -> new ConfigKeyNotFoundException("Configuration key '" + key + "' not found"));
    }

    @Override
    @Transactional
    public ApplicationConfiguration updateConfiguration(String key, String rawValue, String updatedBy, String clientIp, String userAgent) {
        if (key == null || !ALLOWED_UPDATE_KEYS.contains(key.trim())) {
            throw new ConfigKeyNotFoundException("Configuration key '" + key + "' is not recognized or not editable");
        }

        String trimmedKey = key.trim();
        String validatedValue = validateAndNormalizeValue(trimmedKey, rawValue);

        ApplicationConfiguration config = repository.findById(trimmedKey)
                .orElseGet(() -> new ApplicationConfiguration(trimmedKey, validatedValue, trimmedKey, updatedBy, Instant.now()));

        String oldValue = config.getConfigValue();
        config.setConfigValue(validatedValue);
        config.setUpdatedBy(updatedBy != null ? updatedBy : "ADMIN");
        config.setUpdatedAt(Instant.now());

        ApplicationConfiguration saved = repository.save(config);

        auditService.record(
                updatedBy != null ? updatedBy : "ADMIN",
                "CONFIG_UPDATED",
                "APPLICATION_CONFIGURATION",
                trimmedKey,
                clientIp != null ? clientIp : "127.0.0.1",
                userAgent != null ? userAgent : "admin-portal",
                String.format("Updated %s from '%s' to '%s'", trimmedKey, oldValue, validatedValue)
        );

        log.info("Admin {} updated config key '{}' to '{}' (previous: '{}')", updatedBy, trimmedKey, validatedValue, oldValue);
        return saved;
    }

    private String validateAndNormalizeValue(String key, String rawValue) {
        if (rawValue == null || rawValue.trim().isBlank()) {
            throw new InvalidConfigValueException("Configuration value cannot be empty for key: " + key);
        }

        String val = rawValue.trim();
        switch (key) {
            case KEY_TRANSFER_MAX:
            case KEY_TRANSFER_DAILY_LIMIT:
            case KEY_FRAUD_AMOUNT_THRESHOLD:
                try {
                    long longVal = Long.parseLong(val);
                    if (longVal <= 0) {
                        throw new InvalidConfigValueException("Amount must be greater than zero for key: " + key);
                    }
                    if (longVal > 1_000_000_000_000L) { // max 10 billion Rs minor units
                        throw new InvalidConfigValueException("Amount exceeds maximum allowed limit for key: " + key);
                    }
                    return String.valueOf(longVal);
                } catch (NumberFormatException e) {
                    throw new InvalidConfigValueException("Invalid numeric format for key: " + key);
                }

            case KEY_FRAUD_VELOCITY_COUNT:
                try {
                    int intVal = Integer.parseInt(val);
                    if (intVal < 1 || intVal > 10_000) {
                        throw new InvalidConfigValueException("Velocity count must be between 1 and 10,000 for key: " + key);
                    }
                    return String.valueOf(intVal);
                } catch (NumberFormatException e) {
                    throw new InvalidConfigValueException("Invalid integer format for key: " + key);
                }

            case KEY_FRAUD_HOLD_SCORE:
                try {
                    int intVal = Integer.parseInt(val);
                    if (intVal < 1 || intVal > 100) {
                        throw new InvalidConfigValueException("Hold score threshold must be between 1 and 100 for key: " + key);
                    }
                    return String.valueOf(intVal);
                } catch (NumberFormatException e) {
                    throw new InvalidConfigValueException("Invalid integer format for key: " + key);
                }

            case KEY_OPS_MAINTENANCE_MODE:
                if (!"true".equalsIgnoreCase(val) && !"false".equalsIgnoreCase(val)) {
                    throw new InvalidConfigValueException("Maintenance mode must be 'true' or 'false' for key: " + key);
                }
                return val.toLowerCase();

            default:
                throw new ConfigKeyNotFoundException("Configuration key '" + key + "' is not recognized");
        }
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
