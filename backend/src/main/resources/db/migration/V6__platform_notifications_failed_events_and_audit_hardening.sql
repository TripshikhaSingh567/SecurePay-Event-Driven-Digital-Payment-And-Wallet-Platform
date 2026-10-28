-- V6__platform_notifications_failed_events_and_audit_hardening.sql
-- Notifications, dead-letter failed_event tracking, append-only audit trigger, and default configurations

-- 1. Notification table
CREATE TABLE IF NOT EXISTS notification (
    id UUID PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    type VARCHAR(50) NOT NULL,
    title VARCHAR(150) NOT NULL,
    message VARCHAR(500) NOT NULL,
    read BOOLEAN NOT NULL DEFAULT FALSE,
    related_transaction_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notification_user_read_created
    ON notification (user_id, read, created_at DESC);

-- 2. Dead-letter mirror failed_event table
CREATE TABLE IF NOT EXISTS failed_event (
    id UUID PRIMARY KEY,
    topic VARCHAR(100) NOT NULL,
    event_id VARCHAR(100),
    consumer_group VARCHAR(100) NOT NULL,
    error_class VARCHAR(255) NOT NULL,
    error_message VARCHAR(500) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_failed_event_created_at
    ON failed_event (created_at DESC);

-- 3. Audit log schema hardening: add outcome and correlation_id columns if not present
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS outcome VARCHAR(32) NOT NULL DEFAULT 'SUCCESS';
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS correlation_id VARCHAR(128);

CREATE INDEX IF NOT EXISTS idx_audit_log_action ON audit_log (action);
CREATE INDEX IF NOT EXISTS idx_audit_log_correlation_id ON audit_log (correlation_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_created_at ON audit_log (created_at DESC);

-- 4. Append-only database trigger on audit_log
CREATE OR REPLACE FUNCTION trg_audit_log_immutable()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'audit_log is append-only: UPDATE and DELETE operations are prohibited';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_log_append_only ON audit_log;
CREATE TRIGGER trg_audit_log_append_only
BEFORE UPDATE OR DELETE ON audit_log
FOR EACH ROW
EXECUTE FUNCTION trg_audit_log_immutable();

-- 5. Seed default application configuration entries (idempotent ON CONFLICT DO NOTHING)
INSERT INTO application_configuration (config_key, config_value, description, updated_by, updated_at)
VALUES
    ('transfer.max_amount_minor', '1000000', 'Maximum transfer amount in minor units (paise)', 'SYSTEM', NOW()),
    ('transfer.daily_limit_minor', '5000000', 'Daily transfer limit in minor units (paise)', 'SYSTEM', NOW()),
    ('fraud.amount_threshold_minor', '5000000', 'Fraud high-amount threshold in minor units (paise)', 'SYSTEM', NOW()),
    ('fraud.velocity_count', '5', 'Fraud velocity transfer count threshold', 'SYSTEM', NOW()),
    ('fraud.hold_score_threshold', '40', 'Fraud hold risk score threshold (points)', 'SYSTEM', NOW()),
    ('ops.maintenance_mode', 'false', 'Platform maintenance mode toggle', 'SYSTEM', NOW())
ON CONFLICT (config_key) DO NOTHING;
