# scripts/dev-fund-wallet.ps1
# Credits a user's wallet from RAZORPAY_CLEARING for local dev/testing.
# Uses docker exec to run double-entry ledger SQL.

param (
    [string]$Email = "test.customer@example.com",
    [long]$AmountMinor = 1000000 # 10,000 INR default (1,000,000 paise)
)

$ErrorActionPreference = "Stop"

Write-Host "`n=== Dev Funding Wallet for [$Email] ===" -ForegroundColor Cyan
Write-Host "Amount: $AmountMinor minor units ($( [Math]::Round($AmountMinor / 100, 2) ) INR)"

$sql = @"
DO `$BODY`$
DECLARE
    v_user_id UUID;
    v_wallet_id UUID;
    v_clearing_id UUID;
    v_tx_id UUID := gen_random_uuid();
    v_journal_id UUID := gen_random_uuid();
    v_amount BIGINT := $AmountMinor;
    v_email TEXT := '$Email';
BEGIN
    -- 1. Find user
    SELECT id INTO v_user_id FROM user_profile WHERE LOWER(email) = LOWER(v_email);
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'User profile not found for email %', v_email;
    END IF;

    -- 2. Find or create wallet account
    SELECT id INTO v_wallet_id FROM ledger_account WHERE owner_user_id = v_user_id AND type = 'WALLET';
    IF v_wallet_id IS NULL THEN
        v_wallet_id := gen_random_uuid();
        INSERT INTO ledger_account (id, type, code, owner_user_id, currency, balance_minor, version, created_at, updated_at)
        VALUES (v_wallet_id, 'WALLET', NULL, v_user_id, 'INR', 0, 0, NOW(), NOW());
    END IF;

    -- 3. Find RAZORPAY_CLEARING system account
    SELECT id INTO v_clearing_id FROM ledger_account WHERE code = 'RAZORPAY_CLEARING' AND type = 'SYSTEM';
    IF v_clearing_id IS NULL THEN
        RAISE EXCEPTION 'RAZORPAY_CLEARING system account not found';
    END IF;

    -- 4. Create Transaction
    INSERT INTO transaction (id, type, status, user_id, counterparty_user_id, amount_minor, currency, reference, version, created_at, updated_at)
    VALUES (v_tx_id, 'TOPUP', 'SUCCESSFUL', v_user_id, NULL, v_amount, 'INR', 'DEMO-SEED', 0, NOW(), NOW());

    -- 5. Create Journal
    INSERT INTO ledger_journal (id, transaction_id, kind, created_at)
    VALUES (v_journal_id, v_tx_id, 'TOPUP', NOW());

    -- 6. Create Ledger Entries
    INSERT INTO ledger_entry (id, journal_id, account_id, direction, amount_minor, created_at)
    VALUES (gen_random_uuid(), v_journal_id, v_clearing_id, 'DEBIT', v_amount, NOW());

    INSERT INTO ledger_entry (id, journal_id, account_id, direction, amount_minor, created_at)
    VALUES (gen_random_uuid(), v_journal_id, v_wallet_id, 'CREDIT', v_amount, NOW());

    -- 7. Update Balances
    UPDATE ledger_account SET balance_minor = balance_minor - v_amount, updated_at = NOW() WHERE id = v_clearing_id;
    UPDATE ledger_account SET balance_minor = balance_minor + v_amount, updated_at = NOW() WHERE id = v_wallet_id;

    RAISE NOTICE 'Successfully funded wallet % with % paise', v_wallet_id, v_amount;
END `$BODY`$;
"@

$result = $sql | docker exec -i securepay-postgres psql -U securepay_admin -d securepay
Write-Host $result
Write-Host "Wallet funded successfully!`n" -ForegroundColor Green
