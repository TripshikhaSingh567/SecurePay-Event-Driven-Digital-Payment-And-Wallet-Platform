# SecurePay: Agent Rules

You are working as a careful senior full-stack engineer on **SecurePay**, a test-mode digital payment and wallet platform. This is a solo college major project with a hard deadline of **27 Oct 2026 (may stretch to 28 Oct)**.

Read these before any task: `docs/SPEC.md` (full spec), `docs/ARCHITECTURE-DECISIONS.md` (locked decisions, which override the spec where they differ), and this file.

## 1. How to work

- Work on **one phase at a time**. Do only what the current phase prompt asks. No extra features.
- Before editing, read the actual files. Do not overwrite working config without saying why.
- After meaningful changes run `./mvnw verify` (backend) or `npm run build` (frontend).
- **Never claim something works unless you ran it and saw the result.** Never invent test results, API responses, credentials, payment outcomes or implemented features.
- No mocks in place of required real behaviour. If an integration fails, say so and stop that integration; do not skip it silently.
- If a required value is missing, mark it `BLOCKED` in `docs/CONFIG-INVENTORY.md`, ask for the exact value, and continue with independent work.
- At the end of each phase give: what changed, what was verified (with commands), what is BLOCKED or unverified.

## 2. Secrets (highest priority)

- Real secrets live only in the root `.env`, which must be git-ignored. Commit only `.env.example` with placeholders.
- **Never print, cat, echo, log or paste the contents of `.env`**, and never put secret values in code, tests, docs, commit messages or chat.
- Before every commit run `git status` and `git diff --staged`, and confirm no secrets, keys, `.env` or generated credentials are included.
- **Never run `git push` without the user's explicit go-ahead.** Committing locally is fine.
- Never log passwords, TOTP codes, full card data, API key secrets or tokens.

## 3. Stack and versions

- Java 21, **Spring Boot 4.1.x** (Spring Framework 7, Spring Security 7, Hibernate 7, Jackson 3), Maven wrapper, PostgreSQL, Flyway, Kafka (KRaft), Keycloak, React + TypeScript + Vite.
- Pin explicit versions everywhere. **Never use `latest` tags.** Verify any library is compatible with Boot 4.1 before adding it.
- **Boot 4 rules (do not write Boot 3 code):**
  - Jackson 3: use `tools.jackson.*` packages. Only the annotations stay in `com.fasterxml.jackson.annotation`.
  - Tests use `@MockitoBean` / `@MockitoSpyBean`, never `@MockBean` / `@SpyBean`. JUnit 5 only.
  - Spring Security 7: lambda DSL only, no `.and()` chains.
  - Use the modular starters already in the pom (`starter-webmvc`, `starter-flyway`, `starter-kafka`). Do not add `starter-web`.
  - If an API does not compile, check the Boot 4 migration notes. Do not guess from Boot 3 examples.
- Do not use Lombok. Use Java records and plain classes.

## 4. Code structure

Modular monolith, base package `com.securepay`. One package per module: `common`, `identity`, `ledger`, `wallet`, `payment`, `transfer`, `merchant`, `fraud`, `notification`, `apikey`, `audit`, `admin`, `outbox`.
Inside a module: `api` (controllers, DTOs), `service`, `domain` (entities), `repo`. Modules talk through **service interfaces, never another module's repository**. Controllers contain no business logic. Entities are never returned from controllers.

## 5. Financial invariants (never break)

1. Money is `BIGINT` minor units (paise) plus currency (`INR`). **No float or double for money, ever.** Use `long` or `BigDecimal` only for display conversion.
2. Double-entry ledger: every journal has equal debits and credits. Balance-changing code writes ledger entries and updates the cached balance **in the same DB transaction**.
3. `CHECK (balance_minor >= 0)` on wallet accounts. Lock accounts with `SELECT ... FOR UPDATE` in **ascending account-id order** to avoid deadlocks.
4. Every money-moving POST requires an `Idempotency-Key` header, enforced by a DB unique constraint on `(user_id, key)`. Same key and same payload returns the stored result. Same key and different payload returns 422.
5. A wallet is credited from a top-up only after **server-side verification** (Razorpay signature or provider fetch). A frontend success message or redirect is never evidence.
6. Financial records are never deleted. Reversals are new, auditable journals.
7. Pending, successful, failed and reversed are distinct states. State transitions go through one validated state machine per aggregate; invalid transitions throw.
8. Uncertain provider outcomes stay pending and are resolved by the reconciliation job. Never assume success or failure.

## 6. Events

- Kafka events are published only through the **transactional outbox** (written in the same DB transaction as the business change, published by a poller).
- Event envelope: `eventId, eventType, schemaVersion, aggregateId, occurredAt, payload`. No secrets, passwords, card data or unnecessary personal data in payloads.
- Consumers are idempotent via the `processed_event(event_id, consumer)` table. Retries are bounded (`DefaultErrorHandler` with backoff), then dead-letter (`DeadLetterPublishingRecoverer`). Non-idempotent financial actions are never blindly retried.

## 7. Security

- Backend enforces authorization on every endpoint (role plus resource ownership). Frontend route guards are cosmetic only.
- Validate JWT signature, issuer and **audience** (`securepay-api`). Map `realm_access.roles` to `ROLE_CUSTOMER`, `ROLE_MERCHANT`, `ROLE_ADMIN`.
- Administrator role can never be self-assigned or requested at registration. No hardcoded admin passwords anywhere.
- Consistent error body: `status, code, message, correlationId`. No stack traces or internals in responses.
- Request validation with Bean Validation. Parameterized queries only. CORS restricted to the frontend origin. Rate-limit auth and money endpoints (Bucket4j).
- User lookups (e.g. beneficiary search) return generic errors to prevent account enumeration.
- Use established crypto libraries only. API key secrets are shown once and stored as a hash.

## 8. Data honesty

- Dashboards and totals come only from persisted records. No invented numbers. Demo seed data must be clearly labelled and separable.
- The UI and README must not claim real banking, regulatory approval or real-money capability. This is a **test-mode** platform.
- Features not implemented are listed as "Planned" in the README. Do not stub them as if they work.

## 9. Git

Small meaningful commits (`feat:`, `fix:`, `chore:`, `docs:`). Default branch `main`. Monorepo: `backend/`, `frontend/`, `infra/`, `docs/`, `scripts/`.
