# SecurePay: Architecture Decisions (locked)

These decisions resolve gaps in the spec. Where they conflict with `SPEC.md`, **this file wins**. Items marked *(proposed)* are confirmed with the developer before that phase starts.

## 1. Ports and services (local)

| Service | Host port | Notes |
|---|---|---|
| Frontend (Vite) | 5173 | |
| Backend (Spring Boot) | 8081 | Future webhook tunnel target |
| Keycloak | 8080 | Realm `securepay` |
| PostgreSQL | 5433 | Avoids clash with a local Postgres. Two databases: `securepay`, `keycloak` |
| Kafka (KRaft, single node) | 9092 | Host listener `localhost:9092`, internal listener for containers |
| Mailpit | SMTP 1025, UI 8025 | Local SMTP, no auth. Emails are caught locally, not delivered |

## 2. Ledger design

- Double-entry. Amounts are `BIGINT` paise, currency `INR`.
- Account types: `WALLET` (one per user, customer or merchant) and `SYSTEM` (`RAZORPAY_CLEARING`, `TRANSFER_HOLD`).
- Wallet accounts hold a cached `balance_minor` with `CHECK (balance_minor >= 0)` and an optimistic `version`. Balance = credits - debits, updated in the same transaction as the entries.
- **Top-up:** debit `RAZORPAY_CLEARING`, credit user wallet, only after verification.
- **Transfer (hold model):** initiation moves sender to `TRANSFER_HOLD`. Approval moves hold to recipient. Rejection moves hold back to sender.
- Each journal has `SUM(debits) = SUM(credits)`, verified by tests.

## 3. Transfer saga (orchestrated, state persisted in `saga_instance`)

```
INITIATED -> (sender -> HOLD journal) -> RISK_PENDING
RISK_PENDING -> [fraud consumer on transfer.events]
   low risk  -> APPROVED -> (HOLD -> recipient journal) -> COMPLETED
   flagged   -> HELD_FOR_REVIEW -> admin approve -> COMPLETED
                                 -> admin reject  -> (HOLD -> sender journal) -> REVERSED
any technical failure before the hold journal -> FAILED (no money moved)
```

- Duplicate events: ignored through `processed_event`; each step checks the current state before acting.
- Timeouts: `RISK_PENDING` longer than 2 minutes: the recovery job republishes the risk request. `HELD_FOR_REVIEW` never auto-resolves; it is shown on the admin dashboard.
- Compensation is always a recorded reversing journal, never an edit or delete.
- Fraud flagging and blocking are separate: a flag means hold for review, not a permanent block.

## 4. Merchant payments and refunds *(proposed, confirm at Phase 4)*

- Merchant creates a **payment request** (amount, reference, expiry). A customer pays it from their wallet. This goes through the same ledger and saga (`type = MERCHANT_PAYMENT`) and credits the merchant wallet.
- **Refund = reverse journal** merchant wallet -> customer wallet, linked to the original transaction. The cumulative refund total is checked under a row lock on the original payment and can never exceed it. There is no Razorpay refund integration.
- Gross = sum of successful merchant payments. Refunded = sum of completed refunds. Net = Gross - Refunded. No fees.

## 5. Identity

- Keycloak realm `securepay`. Realm roles `CUSTOMER`, `MERCHANT`, `ADMIN`.
- Public frontend client `securepay-web`: Authorization Code + PKCE (S256), tokens held in memory.
- Resource server audience `securepay-api`, added through an audience mapper (Keycloak does not add it by default).
- **Registration *(proposed, Phase 2)*:** Keycloak self-registration is disabled. A public, rate-limited backend endpoint creates the user through the Keycloak Admin API using a service-account client, assigns only `CUSTOMER` or `MERCHANT`, and triggers the verification email. Google sign-ups arrive with no role and must complete a one-time onboarding step that chooses the account type.
- Admins are provisioned manually in Keycloak, with required TOTP. Step-up for sensitive actions uses the `acr` / `auth_time` claims.
- Realm export contains no secrets. Secrets use `${ENV_VAR}` placeholders resolved at import time (verify this works in the pinned Keycloak version).

## 6. Idempotency and recovery tables

`idempotency_key`, `processed_event`, `outbox_event`, `saga_instance`, `failed_event` (dead-letter mirror for the admin health page), `payment_attempt` (failed-payment counts for fraud rules).
Reconciliation job: polls Razorpay for orders pending longer than N minutes. Webhook is optional and added only if time allows.

## 7. Flyway plan

| Migration | Phase | Tables |
|---|---|---|
| V1 | 1 | `outbox_event`, `processed_event`, `idempotency_key`, `audit_log`, `application_configuration` |
| V2 | 2 | `user_profile` (id = Keycloak `sub`), `security_activity`, `notification` |
| V3 | 3 | `ledger_account`, `ledger_journal`, `ledger_entry`, `transaction`, `payment_order` (unique `razorpay_order_id`, unique `razorpay_payment_id`), `beneficiary` (unique owner + beneficiary), `saga_instance`, `payment_attempt` |
| V4 | 4 | `payment_request`, `refund`, `api_key` (public key id + secret hash, scopes, status, last_used_at) |
| V5 | 5 | `fraud_alert` (triggered rules as JSON), `investigation_case`, `case_decision`, `failed_event` |

Seeded demo data goes in a separate profile or script, never in versioned migrations.

## 8. Scope cut (3-day plan)

**Implemented:** auth, roles, email verify, password reset, TOTP, wallet and ledger, Razorpay top-up, beneficiaries, transfer saga, Kafka and outbox, fraud rules, alerts and cases, merchant payments, refunds, revenue dashboard, API keys, audit log, health page, ~5 configs, README and diagrams.

**Planned (state this honestly in the README):** Cards page, trusted devices and session controls, separate merchant analytics page, email-change flow, most configuration panels, Razorpay webhook (unless time allows), Google login (only if everything else is stable).
