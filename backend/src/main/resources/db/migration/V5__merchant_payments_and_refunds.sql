-- V5__merchant_payments_and_refunds.sql
-- Merchant payment requests, customer payments, and merchant refunds

-- 1. Payment Request Table
CREATE TABLE IF NOT EXISTS payment_request (
    id UUID PRIMARY KEY,
    code VARCHAR(16) UNIQUE NOT NULL,
    merchant_user_id UUID NOT NULL REFERENCES user_profile(id),
    amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
    currency CHAR(3) NOT NULL DEFAULT 'INR',
    reference VARCHAR(80) NOT NULL,
    description VARCHAR(140),
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN',
    expires_at TIMESTAMPTZ NOT NULL,
    active_transaction_id UUID REFERENCES transaction(id),
    paid_transaction_id UUID UNIQUE REFERENCES transaction(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT chk_payment_request_status CHECK (status IN ('OPEN', 'PROCESSING', 'PAID', 'EXPIRED', 'CANCELLED'))
);

CREATE INDEX IF NOT EXISTS idx_payment_request_merchant ON payment_request (merchant_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_request_status_expires ON payment_request (status, expires_at);
CREATE INDEX IF NOT EXISTS idx_payment_request_active_tx ON payment_request (active_transaction_id);
CREATE INDEX IF NOT EXISTS idx_payment_request_paid_tx ON payment_request (paid_transaction_id);

-- 2. Refund Table
CREATE TABLE IF NOT EXISTS refund (
    id UUID PRIMARY KEY,
    original_transaction_id UUID NOT NULL REFERENCES transaction(id),
    refund_transaction_id UUID NOT NULL UNIQUE REFERENCES transaction(id),
    merchant_user_id UUID NOT NULL REFERENCES user_profile(id),
    customer_user_id UUID NOT NULL REFERENCES user_profile(id),
    amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
    reason VARCHAR(200) NOT NULL,
    notes VARCHAR(500),
    status VARCHAR(20) NOT NULL DEFAULT 'COMPLETED',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_refund_status CHECK (status IN ('COMPLETED', 'FAILED'))
);

CREATE INDEX IF NOT EXISTS idx_refund_original_tx ON refund (original_transaction_id);
CREATE INDEX IF NOT EXISTS idx_refund_merchant_created ON refund (merchant_user_id, created_at DESC);
