# SecurePay Configuration & Integration Inventory

This document tracks all external and infrastructure integrations, environment variables, and verification status across project phases.

## Integration Status Table

| Integration | Type / Component | Target / Host Port | Status | Verification Method & Evidence |
| :--- | :--- | :--- | :--- | :--- |
| **PostgreSQL** | Database & Persistence | `localhost:5432` (Docker) | `VERIFIED` | • Docker healthcheck: `pg_isready` passed.<br>• Init script created `securepay` and `keycloak` DBs.<br>• Flyway baseline `V1__baseline.sql` successfully applied 5 tables.<br>• Flyway `V2__user_profile_and_security_activity.sql` applied `user_profile` and `security_activity` tables.<br>• Flyway `V3__ledger_and_topups.sql` applied `ledger_account`, `transaction`, `journal_entry`, `payment_order`, `payment_attempt` tables and seeded system accounts (`RAZORPAY_CLEARING`, `TRANSFER_HOLD`).<br>• Flyway `V4__transfers_saga_and_fraud.sql` updated `transaction` status check constraint (added `HELD`), applied `beneficiary`, `saga_instance`, and `fraud_alert` tables.<br>• Flyway `V5__merchant_payments_and_refunds.sql` applied `payment_request` and `refund` tables with constraints and indexes.<br>• Flyway `V6__platform_notifications_failed_events_and_audit_hardening.sql` applied `notification` and `failed_event` tables, immutable audit trigger `trg_audit_log_append_only`, audit schema hardening (`outcome`, `correlation_id`), and seeded application configurations.<br>• Actuator health `http://localhost:8081/actuator/health` reports `db: UP` (PostgreSQL 16.15). |
| **Keycloak** | Identity & Access Management (OIDC) | `localhost:8080` (Docker) | `VERIFIED` | • Docker healthcheck passed.<br>• Realm `securepay` imported with roles (`CUSTOMER`, `MERCHANT`, `ADMIN`), default client scopes (`basic`, `profile`, `email`, `roles`, `web-origins`, `securepay-api`).<br>• Password policy enforced: length 10, uppercase, lowercase, digit, special character, not username.<br>• OTP Policy configured: TOTP, 6 digits, 30 seconds period, HmacSHA1 algorithm, look-ahead window 1.<br>• Browser flow `securepay browser`: Enforces mandatory TOTP MFA for ALL roles (`CUSTOMER`, `MERCHANT`, `ADMIN`) via REQUIRED `auth-otp-form`. First login prompts TOTP setup/enrolment; subsequent logins require the 6-digit code.<br>• Client `securepay-web`: Public client, Authorization Code + PKCE S256 (`directAccessGrantsEnabled=false` to protect browser login and TOTP flow). Direct grant rejected by design.<br>• Client `securepay-dev`: Public client, Direct Access Grants enabled (`directAccessGrantsEnabled=true`, no redirect URIs, scopes: `basic`, `profile`, `email`, `roles`, `securepay-api`). Bound to `securepay direct grant` flow override which **bypasses MFA by design for local development and test automation scripts (LOCAL DEVELOPMENT ONLY)**.<br>• Client `securepay-backend`: Confidential client for backend service account automation with scoped realm-management roles (`manage-users`, `view-users`, `query-users`, `view-realm`). Verified via live registration flow.<br>• Step-up verification for individual sensitive actions: **Planned**.<br>• OIDC discovery endpoint `http://localhost:8080/realms/securepay/.well-known/openid-configuration` returns HTTP 200. |
| **Kafka (KRaft)** | Event Streaming & Message Broker | `localhost:9092` (Docker) | `VERIFIED` | • KRaft single node running with dual listeners (`PLAINTEXT://kafka:29092,EXTERNAL://localhost:9092`).<br>• Actuator health reports `kafka: UP, clusterId: 4L622nShTUiBenA3heprop, nodes: 1`.<br>• Outbox poller publishes domain events (`WALLET_TOPUP_COMPLETED`, `TRANSFER_REQUESTED`, `FRAUD_EVALUATED`, `TRANSFER_APPROVED`, `TRANSFER_REVERSED`, `PAYMENT_RECEIVED`, `REFUND_COMPLETED`) to Kafka.<br>• Kafka consumers process events with idempotency via `processed_event` table, Dead-Letter Recoverer (`securepay-dlt`), and `NotificationConsumer` generating user notifications.<br>• Verified end-to-end via Testcontainers and live real flow. |
| **SMTP / Mailpit** | SMTP Testing Server & Web UI | `localhost:1025` (SMTP)<br>`localhost:8025` (HTTP) | `VERIFIED` | • Docker healthcheck passed.<br>• Mailpit API endpoint `http://localhost:8025/api/v1/info` returns HTTP 200.<br>• Keycloak SMTP configured to point to `mailpit:1025` with auth disabled; Keycloak test email received.<br>• Live verification action emails delivered to Mailpit (`/api/v1/messages`) on user registration with 24h action token lifespan. |
| **Razorpay** | Payment Gateway (Test Mode) | Razorpay API | `VERIFIED` | • Verified live test order creation via `RazorpayVerificationRunner` under profile `verify-razorpay`.<br>• Test order created successfully with status `created`.<br>• Verified automatic `.env` loading in `application-local.yml` without manual environment variable export. |
| **Swagger / OpenAPI** | API Documentation & UI | `localhost:8081` | `VERIFIED` | • SpringDoc OpenAPI 3 UI accessible at `http://localhost:8081/swagger-ui.html`.<br>• OpenAPI v3 specification endpoint `http://localhost:8081/v3/api-docs` returns HTTP 200 JSON schema. |
| **Google OAuth** | Identity Provider (Keycloak IdP) | Google Cloud Console | `NOT WIRED` | • Client created, not wired to Keycloak (deferred to Phase 2).<br>• Placeholders defined in `.env.example` (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`). |
| **GitHub** | Repository / CI | GitHub | `NOT STARTED` | • Local git repository initialized; remote sync pending explicit user signoff. |

---

## Environment Variables Inventory

| Variable | Description | Sensitivity | Pinned / Default Value |
| :--- | :--- | :--- | :--- |
| `POSTGRES_PORT` | PostgreSQL host port | Low | `5432` |
| `POSTGRES_USER` | Admin user for PostgreSQL | Low | `securepay_admin` |
| `POSTGRES_PASSWORD` | PostgreSQL admin password | **High** | Root `.env` only (git-ignored) |
| `POSTGRES_DB_SECUREPAY` | Database name for SecurePay | Low | `securepay` |
| `POSTGRES_DB_KEYCLOAK` | Database name for Keycloak | Low | `keycloak` |
| `KEYCLOAK_ADMIN` | Bootstrap Keycloak admin user | Low | `admin` |
| `KEYCLOAK_ADMIN_PASSWORD` | Keycloak admin password | **High** | Root `.env` only (git-ignored) |
| `KEYCLOAK_ISSUER_URI` | Keycloak realm issuer URI | Low | `http://localhost:8080/realms/securepay` |
| `KEYCLOAK_BACKEND_CLIENT_ID` | Backend service account client ID | Low | `securepay-backend` |
| `KEYCLOAK_BACKEND_CLIENT_SECRET` | Backend service account secret | **High** | Root `.env` only (git-ignored) |
| `DEV_USER_PASSWORD` | Password assigned to dev test users | Medium | Root `.env` only (git-ignored) |
| `KAFKA_BOOTSTRAP_SERVERS` | Kafka host bootstrap address | Low | `localhost:9092` |
| `SMTP_HOST` | Outgoing mail host | Low | `mailpit` (internal docker) |
| `SMTP_PORT` | Outgoing mail SMTP port | Low | `1025` |
| `RAZORPAY_KEY_ID` | Razorpay test key ID | Medium | Test key in `.env` |
| `RAZORPAY_KEY_SECRET` | Razorpay test secret | **High** | Test secret in `.env` |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay webhook signature secret | **High** | Root `.env` only (git-ignored) |
| `GOOGLE_CLIENT_ID` | Google OAuth Client ID | Medium | Deferred to Phase 2 |
| `GOOGLE_CLIENT_SECRET` | Google OAuth Client Secret | **High** | Deferred to Phase 2 |
