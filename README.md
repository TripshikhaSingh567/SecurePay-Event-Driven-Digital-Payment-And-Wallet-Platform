# SecurePay - Digital Wallet & Payment Platform (Test Mode)

> **Academic Notice**: SecurePay is a solo major college project designed to explore high-reliability financial architecture, double-entry ledger systems, transactional outbox messaging, and real-time fraud detection. It operates **strictly in test-mode** using simulated minor monetary units (paise). It does not hold real bank funds or connect to production banking rails.

---

## 1. System Architecture

- **Backend**: Java 21, Spring Boot 4.1.1, Spring Framework 7, Spring Security 7 (Resource Server, JWT with `securepay-api` audience), Hibernate 7, Jackson 3 (`tools.jackson.*`).
- **Database & Migration**: PostgreSQL 16.15-alpine, Flyway migrations (`V1` to `V6`: baseline, user profile, ledger & topups, transfers saga & fraud, merchant payments & refunds, platform notifications & failed events & audit hardening).
- **Event Streaming**: Apache Kafka 3.9.0 (KRaft mode), transactional outbox pattern, bounded retries with Dead-Letter Recoverer (`securepay-dlt`).
- **Identity & Access**: Keycloak 26.7.5, OpenID Connect (OIDC), PKCE S256, realm roles (`CUSTOMER`, `MERCHANT`, `ADMIN`).
- **Frontend**: React 18, TypeScript, Vite 6, Tailwind CSS, shadcn/ui primitives, TanStack Query, React Router v6, Lucide icons, `oidc-client-ts`.
- **Testing & Tooling**: Testcontainers 2.0 (PostgreSQL, Kafka), Mailpit (local SMTP mock).

---

## 2. Prerequisites

- **Java**: OpenJDK 21 (LTS)
- **Node.js**: Node.js 20+ (tested on v24) and `npm`
- **Docker**: Docker Desktop (Docker Compose v2) with at least 4 GB memory allocated
- **OS**: Windows / Linux / macOS (LF line endings for scripts)

---

## 3. Getting Started

### Step 1: Environment Configuration
Copy the template to `.env` in the project root:
```bash
cp .env.example .env
```
Ensure `.env` remains git-ignored and never committed.

### Step 2: Start Infrastructure
Launch PostgreSQL, Keycloak, Kafka, and Mailpit:
```bash
docker compose -f infra/docker-compose.yml up -d
```

Verify infrastructure health:
```powershell
.\scripts\verify-infra.ps1
```
Service ports:
- **PostgreSQL**: `localhost:5432` (`securepay` and `keycloak` databases)
- **Keycloak**: `http://localhost:8080` (Realm: `securepay`)
- **Kafka KRaft**: `localhost:9092`
- **Mailpit Web UI**: `http://localhost:8025` (SMTP on `1025`)

Keycloak Clients:
- `securepay-web`: Public client for web frontend. Authorization Code Flow with PKCE S256 (`directAccessGrantsEnabled=false` to protect browser login and TOTP). Uses the `securepay browser` flow enforcing mandatory TOTP MFA for ALL user roles (`CUSTOMER`, `MERCHANT`, `ADMIN`).
- `securepay-dev`: Public client with Direct Access Grants enabled (`grant_type=password`). Bound to `securepay direct grant` override without OTP. **Bypasses MFA by design for test scripts and CLI verification. LOCAL DEVELOPMENT ONLY.**
- `securepay-backend`: Confidential client for backend service accounts.

#### Seeded Development Accounts
The local Keycloak development realm is initialized and seeded via `scripts/dev-seed-keycloak.ps1` with the following test accounts:

| Email | Role | Description |
| :--- | :--- | :--- |
| `test.customer@example.com` | `ROLE_CUSTOMER` | Primary customer account for wallet top-ups, transfers, and merchant payments |
| `test.customer2@example.com` | `ROLE_CUSTOMER` | Secondary customer account for P2P transfer recipient verification |
| `test.merchant@example.com` | `ROLE_MERCHANT` | Test merchant account for creating payment requests, viewing revenue, and issuing refunds |
| `test.admin@example.com` | `ROLE_ADMIN` | Platform administrator account for fraud queue review, system health, audit logs, and config management |

> **Password Configuration**: The password for all seeded dev accounts is configured via the `DEV_USER_PASSWORD` variable in the root `.env` file (default configured in `scripts/dev-seed-keycloak.ps1`). Hardcoded passwords are never committed to version control.

### Step 3: Run Backend
From the project root:
```bash
cd backend
./mvnw clean package
java -Dspring.profiles.active=local -jar target/securepay-backend-0.0.1-SNAPSHOT.jar
```
Verify endpoints:
- **Health Check**: `GET http://localhost:8081/actuator/health` (Reports `UP` for DB and Kafka)
- **Public Ping**: `GET http://localhost:8081/api/public/ping`
- **Public Register**: `POST http://localhost:8081/api/public/register` (Account registration: `CUSTOMER` or `MERCHANT`, triggers email verification)
- **Identity Me**: `GET http://localhost:8081/api/me` (Authenticated, lazily creates and retrieves profile)
- **Wallet & Ledger**: `GET http://localhost:8081/api/wallet/summary`, `GET http://localhost:8081/api/transactions`
- **Beneficiaries**: `POST http://localhost:8081/api/beneficiaries`, `GET http://localhost:8081/api/beneficiaries`
- **Transfers**: `POST http://localhost:8081/api/transfers` (Idempotent, executes hold saga with fraud evaluation)
- **Admin Fraud Alerts**: `GET http://localhost:8081/api/admin/fraud-alerts`, `GET http://localhost:8081/api/admin/fraud-alerts/{id}`, `POST http://localhost:8081/api/admin/fraud-alerts/{id}/approve`, `POST http://localhost:8081/api/admin/fraud-alerts/{id}/reject`
- **Merchant Payment Requests**: `POST http://localhost:8081/api/merchant/payment-requests`, `GET http://localhost:8081/api/merchant/payment-requests`, `GET http://localhost:8081/api/merchant/payment-requests/{id}`, `POST http://localhost:8081/api/merchant/payment-requests/{id}/cancel`
- **Customer Payment Requests**: `GET http://localhost:8081/api/payment-requests/{code}` (Rate-limited via Bucket4j 20 req/min), `POST http://localhost:8081/api/payment-requests/{code}/pay` (Executes hold saga as `MERCHANT_PAYMENT`)
- **Merchant Payments & Refunds**: `GET http://localhost:8081/api/merchant/payments`, `GET http://localhost:8081/api/merchant/payments/{id}`, `POST http://localhost:8081/api/merchant/payments/{id}/refunds` (Strict refundable cap, reversing ledger journal), `GET http://localhost:8081/api/merchant/refunds`
- **Merchant Revenue Summary**: `GET http://localhost:8081/api/merchant/summary` (Gross, successfulCount, pendingCount, refunded, net, walletBalance, and 6-month monthly series in Asia/Kolkata timezone with zero fees)
- **User Notifications**: `GET http://localhost:8081/api/notifications`, `GET http://localhost:8081/api/notifications/unread-count`, `POST http://localhost:8081/api/notifications/{id}/read`, `POST http://localhost:8081/api/notifications/read-all`
- **User Profile & Activity**: `GET http://localhost:8081/api/profile`, `PUT http://localhost:8081/api/profile`, `GET http://localhost:8081/api/security/activity`
- **Admin Operations & Telemetry**: `GET http://localhost:8081/api/admin/users`, `GET http://localhost:8081/api/admin/users/{id}`, `GET http://localhost:8081/api/admin/transactions`, `GET http://localhost:8081/api/admin/transactions/{id}`, `GET http://localhost:8081/api/admin/audit-logs`, `GET http://localhost:8081/api/admin/health`, `GET http://localhost:8081/api/admin/config`, `PUT http://localhost:8081/api/admin/config/{key}`
- **Swagger UI**: `http://localhost:8081/swagger-ui.html`
- **OpenAPI Docs**: `http://localhost:8081/v3/api-docs`

Run tests (uses Testcontainers for Postgres and Kafka):
```bash
./mvnw verify
```

### Step 4: Run Frontend
From the project root:
```bash
cd frontend
npm install
npm run dev
```
Navigate to `http://localhost:5173`.

Run linting and automated Vitest tests:
```bash
npm run lint
npm test
```

Build production bundle:
```bash
npm run build
```

---

## 4. Implementation Status

| Module / Phase | Status | Details |
| :--- | :--- | :--- |
| **Phase 1: Foundation & Infra** | **COMPLETED** | Docker compose (Postgres, Keycloak, Kafka, Mailpit), Spring Boot 4.1 backend scaffold, Flyway V1 baseline, Testcontainers tests, Actuator health, frontend scaffold with Vite & React. |
| **Phase 2: Auth & User Management** | **COMPLETED** | Backend registration (`POST /api/public/register`), Keycloak Admin API service account automation, Flyway V2 migration (`user_profile`, `security_activity`), email verification action tokens with subject "Verify email", lazy user profile creation (`GET /api/me`), frontend fintech design system, public landing page, registration with live password checklist, Keycloak OIDC PKCE login (`/login`, `/auth/callback`), role-based routing (`/app`, `/merchant`, `/admin`), and responsive app shells. |
| **Phase 3: Ledger & Wallet Core** | **COMPLETED** | Immutable double-entry ledger, multi-currency support (INR paise), wallet debit/credit with strict non-negative invariant (`CHECK balance_minor >= 0`), pessimistic row locks (`SELECT ... FOR UPDATE` in ascending ID order), wallet summary (`/api/wallet/summary`) and transaction history (`/api/transactions`). |
| **Phase 4: Payments & Gateways (Top-ups)** | **COMPLETED** | Razorpay test checkout integration, webhook and checkout signature verification, idempotent wallet top-up, transactional outbox publishing (`securepay.wallet.topup`), and automated clearing ledger journals (`RAZORPAY_CLEARING`). |
| **Phase 5 / Feature 6A: Transfers, Fraud Saga & Admin Review** | **COMPLETED** | Beneficiary management with user ownership isolation (`/api/beneficiaries`), idempotent P2P transfer initiation (`POST /api/transfers`), transactional hold ledgering (`TRANSFER_HOLD`), outbox event publishing (`TRANSFER_REQUESTED`), asynchronous Kafka saga orchestration, deterministic fraud scoring engine (rules R1-R5), admin fraud alert management (`/api/admin/fraud-alerts`), review details with explained rules, approve/reject endpoints, and 409 conflict checks. |
| **Phase 5 / Merchant Backend: Payment Requests & Refunds** | **COMPLETED** | Flyway V5 migration (`payment_request`, `refund`), unambiguous 12-char secure code generation, merchant payment requests (`/api/merchant/payment-requests`), customer lookup and payment saga integration (`/api/payment-requests/{code}` & `/pay`), transaction outbox (`PAYMENT_RECEIVED`, `REFUND_COMPLETED`), merchant payments list & detail with privacy-preserving customer masking (`/api/merchant/payments`), idempotent partial & full refunds with strict refundable cap enforcement, and merchant revenue analytics (`/api/merchant/summary`). |
| **Phase 5 / Merchant Frontend: Portal & Customer Checkout** | **COMPLETED** | Merchant portal navigation (Overview `/merchant`, Payment Requests `/merchant/requests`, Payments `/merchant/payments`, Refunds `/merchant/refunds`, Revenue `/merchant/revenue`), real cards and monthly Recharts bar chart from `/api/merchant/summary`, paged requests with status badges, create payment request dialog with paise conversion, monospace code modal with copy button, cancel dialog, payments filterable table & detail dialog, customer refund modal with strict refundable balance cap and network retry idempotency key reuse, paged refunds table, transparent revenue callout & monthly breakdown table, and customer "Pay Merchant" flow (`/app/pay`) with code normalization, lookup, confirmation, 20s status polling, and result screens (`SUCCESSFUL`, `HELD`, `FAILED`, `REVERSED`). |
| **Phase 5 / Feature 6: Transfers, Fraud Saga & Admin Review** | **COMPLETED** | Complete full-stack implementation. Backend: Flyway V4 migration, beneficiary isolation, idempotent transfer hold saga (`TRANSFER_HOLD`), outbox publishing, Kafka consumer orchestration, deterministic rules R1-R5, admin decision endpoints. Frontend: Beneficiaries page (`/app/beneficiaries`) with active/blocked tabs and add recipient dialog; Send Money page (`/app/transfer`) with 3-step review flow, paise conversion helper, network failure idempotency key reuse, and status polling; updated Activity and Customer Dashboard with counterparty names, direction icons, and HELD/REVERSED badges; Admin Alerts queue (`/admin/alerts`) and investigation detail (`/admin/alerts/:id`) with approve/reject dialogs and live metrics on Admin Dashboard. |
| **Feature 8A: Platform Backend & Admin Operations** | **COMPLETED** | Complete backend implementation. Flyway V6 migration (`notification`, `failed_event`, append-only audit trigger `trg_audit_log_append_only`, seeded configurations). Kafka `NotificationConsumer` turning outbox events (`WALLET_CREDITED`, `TRANSFER_SENT`, `TRANSFER_RECEIVED`, `TRANSFER_HELD`, `TRANSFER_REVERSED`, `PAYMENT_RECEIVED`, `REFUND_RECEIVED`) into user notifications with unread counts and read state. In-app user notifications API (`/api/notifications`). Identity user profile and security activity endpoints (`/api/profile`, `/api/security/activity`). Admin operations: filterable audit logs (`/api/admin/audit-logs`) with sensitive data masking, user listing (`/api/admin/users`) with privacy-preserving email masking and balance aggregates, comprehensive system telemetry health (`/api/admin/health`) with DB latency, Kafka broker status, outbox backlog, and dead-letter mirror counters, dynamic platform configuration (`/api/admin/config`) with range validation and audit trails, and platform maintenance mode toggle enforcing HTTP 503 on money-moving routes. |
| **TOTP Multi-Factor Authentication (MFA)** | **COMPLETED** | Enforced real TOTP MFA for ALL roles (`CUSTOMER`, `MERCHANT`, `ADMIN`) via Keycloak `securepay browser` flow with `auth-otp-form` required. First login triggers TOTP QR code enrolment; subsequent logins require the 6-digit code. `securepay-dev` client overrides `direct_grant` without OTP (**bypasses MFA by design, LOCAL DEVELOPMENT ONLY**). Profile API (`/api/profile`) reports real Keycloak OTP status (`mfaEnabled`), and Profile Settings page (`/app/settings`, `/merchant/settings`, `/admin/settings`) displays status and direct authenticator management link. Step-up verification for individual sensitive actions remains *Planned*. |
| **Feature 8A: Platform Frontend & Admin Suite** | **COMPLETED** | Complete frontend implementation. Notification bell in customer, merchant, and admin app shells with unread count badge (30s polling when tab visible), dropdown with latest 5 notifications, and dedicated paged Notifications page (`/app/notifications`, `/merchant/notifications`, `/admin/notifications`). Profile & Security settings (`/app/settings`, `/merchant/settings`, `/admin/settings`) with full name edit, read-only masked email, TOTP MFA status badge with direct Keycloak account console link, and real security activity audit log. Admin management suite replacing all placeholders: User Directory (`/admin/users`) with Customer/Merchant tabs, search, and user inspection dialog; Platform Transactions (`/admin/transactions`) with filters, inspect dialog showing double-entry ledger entries, linked fraud alerts, and audit trail; Audit Trail (`/admin/audit`) with filters, monospace IDs, and payload inspector; System Health (`/admin/health`) with cards per check (Database latency, Kafka cluster, Outbox backlog, Dead-letter queue, Operational financial signals) and 30s auto-refresh; Platform Configuration (`/admin/config`) with range validation, edit modals, and emergency Maintenance Mode toggle; Admin Dashboard updated with live telemetry and operational cards; and 503 Maintenance Mode handling with amber warnings and disabled action buttons across all 4 money-moving screens (Top-up, Send Money, Pay Merchant, Refunds). |
| **Phase 6: Merchant API & Checkout** | *Planned* | Merchant checkout SDK/widget, payment links, refund processing, automated settlement batch jobs. |
| **Phase 7: Observability & Production Hardening** | *Planned* | Structured JSON logging with trace IDs, Prometheus metrics, Grafana dashboards, rate-limiting, load testing. |

---

---

## 5. UI Screenshots & Visual Demonstration Guide

The frontend design system follows Stripe and Revolut fintech aesthetic principles (Inter variable typography, tabular figures for paise, deep ink navy `#0B1220` with indigo-violet `#5B5BD6` accent, and 1px hairline borders).

| Screen | Route | Visual Focus & State | Screenshot Placeholder |
| :--- | :--- | :--- | :--- |
| **Public Landing Page** | `/` | Hero gradient, test-mode notice banner, static illustrative account preview card, feature grids. | `docs/screenshots/01-landing-hero.png` |
| **Register Page** | `/register` | Customer vs Merchant selection cards, live Keycloak password policy checklist, strength progress indicator. | `docs/screenshots/02-register-checklist.png` |
| **Registration Success** | `/register` | "Check your inbox" screen with user email and local Mailpit test environment shortcut. | `docs/screenshots/03-register-check-inbox.png` |
| **Login Portal** | `/login` | In-memory token notice, verified email guidance, Keycloak SSO sign-in trigger. | `docs/screenshots/04-login-page.png` |
| **Customer App Shell** | `/app` | Live profile data from `/api/me`, wallet balance (`₹0.00`), double-entry invariant status, honest empty state. | `docs/screenshots/05-customer-dashboard.png` |
| **Merchant App Shell** | `/merchant` | Wallet balance (`₹0.00`), payment requests with 12-char codes, revenue analytics, empty transaction state. | `docs/screenshots/06-merchant-dashboard.png` |
| **Admin App Shell** | `/admin` | Infrastructure telemetry (Postgres, Keycloak, Kafka, Mailpit UP), ledger reconciliation status, fraud queue. | `docs/screenshots/07-admin-dashboard.png` |
| **Access Denied (403)** | Protected | Cosmetic route guard 403 page displaying required role, user current roles, and dashboard return action. | `docs/screenshots/08-forbidden-403.png` |
| **Coming Soon** | Placeholder | Planned phase indicator, feature description, and return button for non-implemented navigation items. | `docs/screenshots/09-coming-soon.png` |
| **Notifications Center** | `/app/notifications`, `/merchant/notifications`, `/admin/notifications` | Bell dropdown preview (latest 5), unread counter badge, paged notification list with type icons and mark-as-read actions. | `docs/screenshots/10-notifications.png` |
| **Profile & Security Settings** | `/app/settings`, `/merchant/settings`, `/admin/settings` | Full name edit, read-only masked email, TOTP MFA badge with Keycloak account link, and real security activity audit trail. | `docs/screenshots/11-settings.png` |
| **Admin User Directory** | `/admin/users` | Customer and Merchant tabs, search by name/email, paged table, user inspection modal with wallet balance and alert count. | `docs/screenshots/12-admin-users.png` |
| **Admin Transactions & Ledger** | `/admin/transactions` | Filters by type, status, date range, search, detail modal with double-entry ledger entries, linked fraud review, and audit trail. | `docs/screenshots/13-admin-transactions.png` |
| **Admin Audit Trail** | `/admin/audit` | Filters by resource type, outcome, date range, action text search, correlation ID search, monospace IDs, JSON payload inspector. | `docs/screenshots/14-admin-audit.png` |
| **Admin System Health** | `/admin/health` | Real-time status cards (Database latency, Kafka broker status, Outbox backlog, Dead-Letter queue, Financial signals), 30s auto-refresh. | `docs/screenshots/15-admin-health.png` |
| **Admin Platform Config** | `/admin/config` | System parameter table with types/ranges, edit modal with range validation, and emergency Maintenance Mode toggle modal. | `docs/screenshots/16-admin-config.png` |

---

## 6. Security & Invariants

1. **Financial Precision**: All monetary values are integer `BIGINT` minor units (paise). Floating-point types are strictly forbidden for money.
2. **Double-Entry Principle**: Every transaction requires balanced debit and credit entries committed atomically with account balance updates.
3. **Idempotency**: All state-mutating requests require an `Idempotency-Key` header enforced by database unique constraints.
4. **Transaction Outbox**: Distributed Kafka events are written to the `outbox_event` table in the business transaction and published reliably via an outbox poller.
5. **Least Privilege**: Backend enforces authorization on all endpoints; tokens are checked for signature, issuer, and `securepay-api` audience.
