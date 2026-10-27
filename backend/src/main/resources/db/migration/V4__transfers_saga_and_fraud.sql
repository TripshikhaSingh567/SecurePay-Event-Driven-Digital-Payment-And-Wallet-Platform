-- V4__transfers_saga_and_fraud.sql
-- Beneficiaries, transfer hold saga, fraud alerts, and transaction HELD status

-- 1. Update transaction status check constraint to include 'HELD'
ALTER TABLE transaction DROP CONSTRAINT IF EXISTS chk_transaction_status;
ALTER TABLE transaction ADD CONSTRAINT chk_transaction_status 
    CHECK (status IN ('PENDING', 'SUCCESSFUL', 'FAILED', 'REVERSED', 'HELD'));

-- 2. Beneficiary Table
CREATE TABLE IF NOT EXISTS beneficiary (
    id UUID PRIMARY KEY,
    owner_user_id UUID NOT NULL REFERENCES user_profile(id),
    beneficiary_user_id UUID NOT NULL REFERENCES user_profile(id),
    nickname VARCHAR(100),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_beneficiary_status CHECK (status IN ('ACTIVE', 'BLOCKED')),
    CONSTRAINT uq_beneficiary_owner_recipient UNIQUE (owner_user_id, beneficiary_user_id),
    CONSTRAINT chk_beneficiary_not_self CHECK (owner_user_id <> beneficiary_user_id)
);

CREATE INDEX IF NOT EXISTS idx_beneficiary_owner ON beneficiary (owner_user_id);
CREATE INDEX IF NOT EXISTS idx_beneficiary_recipient ON beneficiary (beneficiary_user_id);

-- 3. Saga Instance Table (Transfer Hold Saga Orchestration)
CREATE TABLE IF NOT EXISTS saga_instance (
    id UUID PRIMARY KEY,
    transaction_id UUID NOT NULL UNIQUE REFERENCES transaction(id),
    state VARCHAR(30) NOT NULL,
    last_error TEXT,
    risk_requested_at TIMESTAMPTZ,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_saga_instance_state CHECK (state IN ('INITIATED', 'RISK_PENDING', 'APPROVED', 'HELD_FOR_REVIEW', 'COMPLETED', 'REVERSED', 'FAILED'))
);

CREATE INDEX IF NOT EXISTS idx_saga_instance_state_risk ON saga_instance (state, risk_requested_at);

-- 4. Fraud Alert Table
CREATE TABLE IF NOT EXISTS fraud_alert (
    id UUID PRIMARY KEY,
    transaction_id UUID NOT NULL UNIQUE REFERENCES transaction(id),
    risk_score INT NOT NULL,
    severity VARCHAR(20) NOT NULL,
    triggered_rules JSONB NOT NULL DEFAULT '[]'::jsonb,
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN',
    decided_by UUID REFERENCES user_profile(id),
    decided_at TIMESTAMPTZ,
    decision_note VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_fraud_alert_severity CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH')),
    CONSTRAINT chk_fraud_alert_status CHECK (status IN ('OPEN', 'APPROVED', 'REJECTED'))
);

CREATE INDEX IF NOT EXISTS idx_fraud_alert_status_created ON fraud_alert (status, created_at DESC);

-- 5. Outbox Event Failure Tracking
ALTER TABLE outbox_event ADD COLUMN IF NOT EXISTS last_error TEXT;

-- 6. Default Transfer and Fraud Configurations
INSERT INTO application_configuration (config_key, config_value, description, updated_by, updated_at)
VALUES 
    ('transfer.min_amount_minor', '100', 'Minimum wallet transfer amount in minor units (1 INR)', 'SYSTEM', NOW()),
    ('transfer.max_amount_minor', '5000000', 'Maximum wallet transfer amount in minor units (50,000 INR)', 'SYSTEM', NOW()),
    ('transfer.daily_limit_minor', '10000000', 'Maximum 24h cumulative transfer volume in minor units (100,000 INR)', 'SYSTEM', NOW()),
    ('fraud.amount_threshold_minor', '2500000', 'Fraud rule R1 threshold amount in minor units (25,000 INR)', 'SYSTEM', NOW()),
    ('fraud.velocity_count', '5', 'Fraud rule R2 velocity transaction count threshold', 'SYSTEM', NOW()),
    ('fraud.velocity_window_minutes', '10', 'Fraud rule R2 velocity evaluation window in minutes', 'SYSTEM', NOW()),
    ('fraud.aggregate_limit_minor', '5000000', 'Fraud rule R3 24h aggregate limit in minor units (50,000 INR)', 'SYSTEM', NOW()),
    ('fraud.failed_topups_threshold', '3', 'Fraud rule R4 failed top-up attempt count in last 24h', 'SYSTEM', NOW()),
    ('fraud.hold_score_threshold', '50', 'Minimum risk score to trigger transfer hold for review', 'SYSTEM', NOW())
ON CONFLICT (config_key) DO NOTHING;
