# SecurePay Configuration & Integration Inventory

This document tracks all external and infrastructure integrations, environment variables, and verification status across project phases.

## Integration Status Table

| Integration | Type / Component | Target / Host Port | Status | Verification Method & Evidence |
| :--- | :--- | :--- | :--- | :--- |
| **PostgreSQL** | Database & Persistence | `localhost:5432` (Docker) | `VERIFIED` | • Docker healthcheck: `pg_isready` passed.<br>• Init script created `securepay` and `keycloak` DBs.<br>• Flyway baseline `V1__baseline.sql` successfully applied 5 tables.<br>• Actuator health `http://localhost:8081/actuator/health` reports `db: UP` (PostgreSQL 16.15). |
| **Keycloak** | Identity & Access Management (OIDC) | `localhost:8080` (Docker) | `VERIFIED` | • Docker healthcheck: `curl -f http://localhost:8080/health` passed.<br>• Realm `securepay` imported with roles (`CUSTOMER`, `MERCHANT`, `ADMIN`) and client `securepay-web` with `securepay-api` audience mapper.<br>• OIDC discovery endpoint `http://localhost:8080/realms/securepay/.well-known/openid-configuration` returns HTTP 200 with issuer matching. |
| **Kafka (KRaft)** | Event Streaming & Message Broker | `localhost:9092` (Docker) | `VERIFIED` | • KRaft single node running with dual listeners (`PLAINTEXT://kafka:29092,EXTERNAL://localhost:9092`).<br>• Actuator health reports `kafka: UP, clusterId: 4L622nShTUiBenA3heprop, nodes: 1`.<br>• Testcontainers integration test (`KafkaIntegrationTest`) verified producer and consumer roundtrip with DLQ configuration. |
| **Mailpit** | SMTP Testing Server & Web UI | `localhost:1025` (SMTP)<br>`localhost:8025` (HTTP) | `VERIFIED` | • Docker healthcheck passed.<br>• Mailpit API endpoint `http://localhost:8025/api/v1/info` returns HTTP 200.<br>• Keycloak SMTP configured to point to `mailpit:1025` with auth disabled. |
| **Razorpay** | Payment Gateway (Test Mode) | Razorpay API | `BLOCKED` | • Backend includes `RazorpayVerificationRunner` under profile `verify-razorpay`.<br>• Runner executed on startup: detected `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are unset/placeholders and outputted:<br>`=== RAZORPAY SMOKE CHECK: BLOCKED ===`<br>`Reason: RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET is missing or has placeholder value.`<br>• **Action needed:** Supply valid test-mode Razorpay API keys (`rzp_test_...`) in `.env` to execute live test order creation. |
| **Google OAuth** | Identity Provider (Keycloak IdP) | Google Cloud Console | `NOT STARTED` | • Deferred to Phase 2 (Identity and Authentication).<br>• Placeholders defined in `.env.example` (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`). |
| **GitHub** | Repository / CI | GitHub | `NOT STARTED` | • Local git repository initialized; remote sync pending explicit user signoff. |

---

## Environment Variables Inventory

| Variable | Description | Sensitivity | Pinned / Default Value |
| :--- | :--- | :--- | :--- |
| `POSTGRES_PORT` | PostgreSQL host port | Low | `5432` |
| `POSTGRES_USER` | Admin user for PostgreSQL | Low | `securepay_admin` |
| `POSTGRES_PASSWORD` | PostgreSQL admin password | **High** | Root `.env` only (git-ignored) |
| `POSTGRES_DB_KEYCLOAK` | Database name for Keycloak | Low | `keycloak` |
| `KEYCLOAK_ADMIN` | Bootstrap Keycloak admin user | Low | `admin` |
| `KEYCLOAK_ADMIN_PASSWORD` | Keycloak admin password | **High** | Root `.env` only (git-ignored) |
| `KEYCLOAK_ISSUER_URI` | Keycloak realm issuer URI | Low | `http://localhost:8080/realms/securepay` |
| `KEYCLOAK_BACKEND_CLIENT_SECRET` | Backend service account secret | **High** | Root `.env` only (git-ignored) |
| `KAFKA_BOOTSTRAP_SERVERS` | Kafka host bootstrap address | Low | `localhost:9092` |
| `SMTP_HOST` | Outgoing mail host | Low | `mailpit` (internal docker) |
| `SMTP_PORT` | Outgoing mail SMTP port | Low | `1025` |
| `RAZORPAY_KEY_ID` | Razorpay test key ID | Medium | Unset in Phase 1 (`BLOCKED`) |
| `RAZORPAY_KEY_SECRET` | Razorpay test secret | **High** | Unset in Phase 1 (`BLOCKED`) |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay webhook signature secret | **High** | Root `.env` only (git-ignored) |
| `GOOGLE_CLIENT_ID` | Google OAuth Client ID | Medium | Deferred to Phase 2 |
| `GOOGLE_CLIENT_SECRET` | Google OAuth Client Secret | **High** | Deferred to Phase 2 |
