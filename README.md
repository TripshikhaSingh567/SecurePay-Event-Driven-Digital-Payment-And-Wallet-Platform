# SecurePay - Digital Wallet & Payment Platform (Test Mode)

> **Academic Notice**: SecurePay is a solo major college project designed to explore high-reliability financial architecture, double-entry ledger systems, transactional outbox messaging, and real-time fraud detection. It operates **strictly in test-mode** using simulated minor monetary units (paise). It does not hold real bank funds or connect to production banking rails.

---

## 1. System Architecture

- **Backend**: Java 21, Spring Boot 4.1.1, Spring Framework 7, Spring Security 7 (Resource Server, JWT with `securepay-api` audience), Hibernate 7, Jackson 3 (`tools.jackson.*`).
- **Database & Migration**: PostgreSQL 16.15-alpine, Flyway migration (`V1__baseline.sql`).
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
- `securepay-web`: Public client for web frontend. Authorization Code Flow with PKCE S256 (`directAccessGrantsEnabled=false` to protect browser login and TOTP).
- `securepay-dev`: Public client with Direct Access Grants enabled (`grant_type=password`). **LOCAL DEVELOPMENT ONLY** for test scripts and CLI verification.
- `securepay-backend`: Confidential client for backend service accounts.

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
- **Swagger UI**: `http://localhost:8081/swagger-ui.html`
- **OpenAPI Docs**: `http://localhost:8081/v3/api-docs`

Run tests (uses Testcontainers for Postgres and Kafka):
```bash
./mvnw verify
```

### Step 4: Run Frontend
```bash
cd frontend
npm install
npm run dev
```
Navigate to `http://localhost:5173`. Build production bundle:
```bash
npm run build
```

---

## 4. Implementation Status

| Module / Phase | Status | Details |
| :--- | :--- | :--- |
| **Phase 1: Foundation & Infra** | **COMPLETED** | Docker compose (Postgres, Keycloak, Kafka, Mailpit), Spring Boot 4.1 backend scaffold, Flyway V1 baseline, Testcontainers tests, Actuator health, frontend scaffold with Vite & React. |
| **Phase 2: Auth & User Management** | *In Progress* | Backend registration (`POST /api/public/register`), Keycloak Admin API service account automation, Flyway V2 migration (`user_profile`, `security_activity`), email verification action tokens, and lazy user profile creation (`GET /api/me`) completed. Frontend login/registration and KYC tiers planned. |
| **Phase 3: Ledger & Wallet Core** | *Planned* | Immutable double-entry ledger, multi-currency support (INR primary), wallet debit/credit with strict non-negative invariant and row locks. |
| **Phase 4: Payments & Gateways** | *Planned* | Razorpay test checkout integration, webhook signature verification, wallet top-up, P2P transfers with idempotency keys. |
| **Phase 5: Fraud Engine & Limits** | *Planned* | Kafka stream consumer, rule-based velocity and volume checks, risk scoring, suspicious activity flags, admin review triggers. |
| **Phase 6: Merchant API & Checkout** | *Planned* | Merchant checkout SDK/widget, payment links, refund processing, automated settlement batch jobs. |
| **Phase 7: Observability & Production Hardening** | *Planned* | Structured JSON logging with trace IDs, Prometheus metrics, Grafana dashboards, rate-limiting, load testing. |

---

## 5. Security & Invariants

1. **Financial Precision**: All monetary values are integer `BIGINT` minor units (paise). Floating-point types are strictly forbidden for money.
2. **Double-Entry Principle**: Every transaction requires balanced debit and credit entries committed atomically with account balance updates.
3. **Idempotency**: All state-mutating requests require an `Idempotency-Key` header enforced by database unique constraints.
4. **Transaction Outbox**: Distributed Kafka events are written to the `outbox_event` table in the business transaction and published reliably via an outbox poller.
5. **Least Privilege**: Backend enforces authorization on all endpoints; tokens are checked for signature, issuer, and `securepay-api` audience.
