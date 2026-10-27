-- V3__ledger_and_topups.sql
-- Double-entry ledger, transactions, payment orders and payment attempts

-- 1. Ledger Accounts (Wallet and System accounts)
CREATE TABLE IF NOT EXISTS ledger_account (
    id UUID PRIMARY KEY,
    type VARCHAR(20) NOT NULL,
    code VARCHAR(50) UNIQUE,
    owner_user_id UUID UNIQUE REFERENCES user_profile(id),
    currency CHAR(3) NOT NULL DEFAULT 'INR',
    balance_minor BIGINT NOT NULL DEFAULT 0,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_ledger_account_type CHECK (type IN ('WALLET', 'SYSTEM')),
    CONSTRAINT chk_ledger_account_balance CHECK (type <> 'WALLET' OR balance_minor >= 0)
);

CREATE INDEX IF NOT EXISTS idx_ledger_account_owner ON ledger_account (owner_user_id);
CREATE INDEX IF NOT EXISTS idx_ledger_account_code ON ledger_account (code);

-- Seed System Accounts (RAZORPAY_CLEARING, TRANSFER_HOLD)
INSERT INTO ledger_account (id, type, code, owner_user_id, currency, balance_minor, version, created_at, updated_at)
VALUES 
    (gen_random_uuid(), 'SYSTEM', 'RAZORPAY_CLEARING', NULL, 'INR', 0, 0, NOW(), NOW()),
    (gen_random_uuid(), 'SYSTEM', 'TRANSFER_HOLD', NULL, 'INR', 0, 0, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;

-- Backfill WALLET accounts for existing user_profiles
INSERT INTO ledger_account (id, type, code, owner_user_id, currency, balance_minor, version, created_at, updated_at)
SELECT gen_random_uuid(), 'WALLET', NULL, id, 'INR', 0, 0, NOW(), NOW()
FROM user_profile
ON CONFLICT (owner_user_id) DO NOTHING;

-- 2. Transactions
CREATE TABLE IF NOT EXISTS transaction (
    id UUID PRIMARY KEY,
    type VARCHAR(30) NOT NULL,
    status VARCHAR(20) NOT NULL,
    user_id UUID NOT NULL REFERENCES user_profile(id),
    counterparty_user_id UUID REFERENCES user_profile(id),
    amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
    currency CHAR(3) NOT NULL DEFAULT 'INR',
    reference VARCHAR(255),
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_transaction_type CHECK (type IN ('TOPUP', 'TRANSFER', 'MERCHANT_PAYMENT', 'REFUND')),
    CONSTRAINT chk_transaction_status CHECK (status IN ('PENDING', 'SUCCESSFUL', 'FAILED', 'REVERSED'))
);

CREATE INDEX IF NOT EXISTS idx_transaction_user_created ON transaction (user_id, created_at DESC);

-- 3. Ledger Journals
CREATE TABLE IF NOT EXISTS ledger_journal (
    id UUID PRIMARY KEY,
    transaction_id UUID NOT NULL REFERENCES transaction(id),
    kind VARCHAR(50) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ledger_journal_transaction ON ledger_journal (transaction_id);

-- 4. Ledger Entries (Double-Entry lines)
CREATE TABLE IF NOT EXISTS ledger_entry (
    id UUID PRIMARY KEY,
    journal_id UUID NOT NULL REFERENCES ledger_journal(id) ON DELETE RESTRICT,
    account_id UUID NOT NULL REFERENCES ledger_account(id) ON DELETE RESTRICT,
    direction VARCHAR(10) NOT NULL,
    amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_ledger_entry_direction CHECK (direction IN ('DEBIT', 'CREDIT'))
);

CREATE INDEX IF NOT EXISTS idx_ledger_entry_journal ON ledger_entry (journal_id);
CREATE INDEX IF NOT EXISTS idx_ledger_entry_account ON ledger_entry (account_id);

-- 5. Payment Orders (Razorpay Integration Orders)
CREATE TABLE IF NOT EXISTS payment_order (
    id UUID PRIMARY KEY,
    transaction_id UUID NOT NULL UNIQUE REFERENCES transaction(id),
    razorpay_order_id VARCHAR(100) NOT NULL UNIQUE,
    razorpay_payment_id VARCHAR(100) UNIQUE,
    status VARCHAR(20) NOT NULL,
    signature_verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_payment_order_status CHECK (status IN ('CREATED', 'PAID', 'FAILED'))
);

CREATE INDEX IF NOT EXISTS idx_payment_order_razorpay_order ON payment_order (razorpay_order_id);

-- 6. Payment Attempts (Failure Auditing)
CREATE TABLE IF NOT EXISTS payment_attempt (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES user_profile(id),
    transaction_id UUID REFERENCES transaction(id),
    outcome VARCHAR(50) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payment_attempt_user ON payment_attempt (user_id, created_at DESC);
