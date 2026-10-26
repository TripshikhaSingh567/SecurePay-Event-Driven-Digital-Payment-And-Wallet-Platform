-- V2__user_profile_and_security_activity.sql
-- Identity tables for user profile and security activity auditing

CREATE TABLE IF NOT EXISTS user_profile (
    id UUID PRIMARY KEY,
    email VARCHAR(255) NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    account_type VARCHAR(20) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_user_profile_email UNIQUE (email),
    CONSTRAINT chk_user_profile_account_type CHECK (account_type IN ('CUSTOMER', 'MERCHANT')),
    CONSTRAINT chk_user_profile_status CHECK (status IN ('ACTIVE', 'SUSPENDED', 'CLOSED'))
);

CREATE INDEX IF NOT EXISTS idx_user_profile_email ON user_profile (email);

CREATE TABLE IF NOT EXISTS security_activity (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID,
    event_type VARCHAR(50) NOT NULL,
    outcome VARCHAR(20) NOT NULL,
    ip VARCHAR(45),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_security_activity_user_created ON security_activity (user_id, created_at DESC);
