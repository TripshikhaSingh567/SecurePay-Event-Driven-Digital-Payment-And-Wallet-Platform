package com.securepay.common.appconfig;

public interface ConfigService {

    long getTransferMinAmountMinor();

    long getTransferMaxAmountMinor();

    long getTransferDailyLimitMinor();

    long getFraudAmountThresholdMinor();

    int getFraudVelocityCount();

    int getFraudVelocityWindowMinutes();

    long getFraudAggregateLimitMinor();

    int getFraudFailedTopupsThreshold();

    int getFraudHoldScoreThreshold();

    default long getLong(String key, long defaultValue) {
        if ("transfer.min_amount_minor".equals(key)) return getTransferMinAmountMinor();
        if ("transfer.max_amount_minor".equals(key)) return getTransferMaxAmountMinor();
        if ("transfer.daily_limit_minor".equals(key)) return getTransferDailyLimitMinor();
        if ("fraud.amount_threshold_minor".equals(key)) return getFraudAmountThresholdMinor();
        if ("fraud.aggregate_limit_minor".equals(key)) return getFraudAggregateLimitMinor();
        return defaultValue;
    }

    default int getInt(String key, int defaultValue) {
        if ("fraud.velocity_count".equals(key)) return getFraudVelocityCount();
        if ("fraud.velocity_window_minutes".equals(key)) return getFraudVelocityWindowMinutes();
        if ("fraud.failed_topups_threshold".equals(key)) return getFraudFailedTopupsThreshold();
        if ("fraud.hold_score_threshold".equals(key)) return getFraudHoldScoreThreshold();
        return defaultValue;
    }
}
