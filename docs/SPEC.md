# SecurePay: Secure Digital Payments and Fraud Monitoring Platform

## 1. Project Overview

SecurePay is a secure digital payment platform designed to provide customers with wallet management and money transfer facilities, merchants with payment acceptance and revenue management tools, and administrators with fraud monitoring and system management capabilities.

The system will use a modern web interface, a Spring Boot backend, a relational database, Keycloak authentication, Apache Kafka for event-driven processing, and Razorpay test mode for payment integration.

The main objective is to develop a professional, responsive and functional payment platform with appropriate security measures, transaction consistency, role-based access, fraud detection and audit logging.

The project must be suitable for a college major-project demonstration while following sound software engineering practices that can support future enhancement towards a commercial product.

**Project deadline:** 27 October 2026  
**Development approach:** Build from scratch, configure external services explicitly, implement in short phases, test every phase and push the completed work to GitHub.

## 2. Main Objectives

1. Develop an attractive and professional digital payments website.
2. Provide separate customer, merchant and administrator portals.
3. Implement registration, login, email verification, password recovery, OAuth and MFA.
4. Implement persistent wallet balances, internal transfers and transaction history.
5. Integrate Razorpay in test mode for payment collection.
6. Use Apache Kafka for asynchronous events and event-driven processing.
7. Implement a Saga workflow for appropriate multi-step operations.
8. Develop a transparent rule-based fraud detection engine.
9. Provide merchant payment management, refunds, API keys and analytics.
10. Maintain audit logs, notifications, security activities and error records.
11. Ensure backend authorization, data protection, transaction consistency and duplicate-request protection.
12. Maintain a clean GitHub repository with setup documentation and configuration templates.

## 3. Technology Stack

### Frontend

- React with TypeScript.
- Vite as the frontend build tool.
- Tailwind CSS and a suitable component library for consistent styling.
- React Router for navigation and protected routes.
- A suitable charting library for financial and fraud analytics.
- A centralized API client for backend communication.

### Backend

- Java 21.
- Spring Boot 3.x, selecting a compatible stable release through Spring Initializr.
- Maven for dependency and build management.
- Spring Web for REST APIs.
- Spring Security OAuth2 Resource Server for JWT validation.
- Spring Data JPA and Hibernate.
- Bean Validation for request validation.
- Spring Kafka for event publishing and consumption.
- PostgreSQL as the primary database.
- Flyway for database schema migrations.
- Spring Boot Actuator for operational health checks.
- JUnit 5 and appropriate integration-testing libraries.

### External services and infrastructure

- Keycloak for authentication and identity management.
- Google OAuth configured through Keycloak.
- TOTP-based MFA compatible with standard authenticator applications.
- Apache Kafka, with its required broker coordination configuration.
- Razorpay test mode.
- SMTP configuration for verification and recovery emails.
- Docker Compose for local infrastructure where practical.
- Git and GitHub for source control.

The exact dependency versions must be compatible and selected explicitly. Do not mix incompatible Spring Boot, Java, Keycloak, Kafka or library versions.

## 4. Application Architecture

The application should use a modular Spring Boot backend with clear module boundaries and event-driven communication. The architecture must support the required distributed-system concepts without introducing unnecessary complexity under the submission deadline.

The frontend should communicate with the backend through authenticated REST APIs. Keycloak should issue access tokens, and Spring Security should validate those tokens and enforce authorization.

### Backend modules

1. Identity integration and user profiles.
2. Customer wallet and ledger.
3. Payment initiation and payment verification.
4. Internal transfers and beneficiaries.
5. Merchant payments and refunds.
6. Fraud detection and investigation cases.
7. Notification management.
8. API key management.
9. Audit logging.
10. Administrative configuration and system monitoring.

These modules may initially reside in one Spring Boot application, with clearly separated packages and service interfaces. If separate deployable services are introduced, their responsibilities, APIs, database ownership and configuration must be explicitly documented.

### Event-driven architecture

Apache Kafka must be used for actual business events, not simply added as an unused dependency.

Suggested event topics include:

- `payment.events`
- `wallet.events`
- `transfer.events`
- `fraud.events`
- `notification.events`
- `audit.events`

Use a consistent event envelope containing an event ID, event type, schema version, aggregate or transaction ID, timestamp and relevant business metadata.

Sensitive credentials, passwords, complete card information and unnecessary personal information must not be published in events.

Consumers must be idempotent, and failures must be handled through bounded retries, suitable dead-letter handling and operational visibility.

Use a transactional outbox or an equivalent reliable mechanism to coordinate database changes with event publication.

### Saga pattern

Implement the Saga pattern for a meaningful multi-step workflow, such as an internal transfer that requires risk evaluation and coordinated wallet updates.

The workflow should define:

1. Transfer initiation and validation.
2. Risk evaluation.
3. Funds reservation or debit, according to the chosen ledger design.
4. Recipient credit.
5. Completion event and notification.
6. Compensation or recovery when a subsequent step fails.

The implementation must document transaction states, duplicate-event handling, timeout behaviour and compensation rules.

Do not implement a Saga as a decorative class with no working orchestration. Conversely, do not attempt to build a large microservices ecosystem solely to demonstrate the pattern.

## 5. Public Website

The public home page should present SecurePay as a professional fintech platform.

It should include:

- SecurePay branding and navigation.
- A well-designed hero section.
- An explanation of the platform and its services.
- Highlights of customer, merchant and security capabilities.
- A clear explanation of supported payment functionality.
- Registration and login links.
- Responsive layouts for desktop, tablet and mobile.
- A consistent visual design using a restrained fintech colour palette, readable typography and clear spacing.

The site must not claim production banking partnerships, regulatory approvals or real-money capabilities that have not actually been implemented.

## 6. Registration and Authentication

### 6.1 Registration

Users should be able to register as either a Customer or a Merchant.

Registration should collect:

- Full name.
- Email address.
- Strong password.
- Account type.

Email syntax and domain configuration should be validated appropriately. Email ownership must be established through a verification link before the account is treated as verified.

Email validation must not be represented as proof of ownership merely because an address passes a syntax or domain check.

The system must reject duplicate accounts and correctly handle registration failures.

The selected account type must be validated by the backend. Administrator privileges must never be assignable through public registration.

### 6.2 Login

Support:

- Email and password.
- Continue with Google through Keycloak.
- Appropriate authentication error messages.
- Logout and session handling.
- Role-based routing.
- Onboarding completion checks.
- MFA challenges according to the configured authentication policy.

Google login must link or identify accounts safely. A successful Google login must not automatically grant access to an existing account solely because a matching email string is present without a safe account-linking policy.

### 6.3 Password recovery

Use Keycloak's configured password-recovery flow.

A reset link must be sent through the configured email service, expire according to policy, and be usable only through the intended recovery process.

Passwords must never be stored or updated as plaintext in the SecurePay application database.

### 6.4 MFA

Implement genuine TOTP MFA using Keycloak's supported authentication mechanisms or a separately documented implementation if necessary.

Users must be able to enroll using an authenticator application, scan a QR code, enter a valid six-digit code and complete enrollment.

Subsequent logins must require MFA when the applicable account policy enables it.

Sensitive operations must use appropriate step-up verification or a sufficiently recent authenticated MFA session. Examples include changing security settings, revoking API keys and performing designated high-risk actions.

MFA must not be simulated by accepting arbitrary six-digit numbers.

## 7. Customer Portal

The customer portal should use a consistent navigation shell with:

- SecurePay logo and name.
- Sidebar navigation.
- User profile and avatar.
- Notification access.
- Responsive sidebar controls.
- Page titles, breadcrumbs where useful and contextual back navigation.
- Consistent loading, empty, success and error states.

### 7.1 Customer Dashboard

Display:

- Current wallet balance.
- Total money sent.
- Total money received.
- Total successful top-ups.
- Number of active beneficiaries.
- Recent transactions.
- Wallet activity overview.
- Account security status.
- Quick actions for Add Money and Send Money.
- Notifications and relevant security reminders.

All financial metrics must be calculated from actual persisted records. Charts must not use invented figures.

### 7.2 Add Money

The page should contain:

- Amount input.
- Quick amount selections.
- Supported payment method selection.
- Payment summary.
- Confirm payment action.
- Payment status and error feedback.

Integrate Razorpay test-mode checkout.

The backend must create a pending top-up record, initiate the appropriate payment order, verify payment completion and credit the wallet only after successful server-side verification.

Use verified provider identifiers, signature verification and webhook processing as appropriate. Webhooks must be authenticated, idempotent and reconciled with stored payment state.

A browser redirect or frontend success message must never be sufficient evidence to credit a wallet.

### 7.3 Send Money

Users should be able to:

- Select an eligible active beneficiary.
- Enter a transfer amount.
- Add an optional note.
- Review the transfer details.
- Confirm the transfer.
- View the resulting status and transaction ID.

Validate the available balance and applicable transaction limits on the backend.

Internal transfers must update the sender's and recipient's balances consistently, create balanced ledger entries and prevent duplicate processing.

Failed transfers must not leave unexplained or inconsistent balances.

### 7.4 Beneficiaries

Provide:

- Add Beneficiary.
- Active Beneficiaries.
- Blocked Beneficiaries.
- Beneficiary detail view.
- Block and unblock actions.

Collect only the information needed for the supported beneficiary type.

For internal SecurePay transfers, the preferred recipient identifier is a verified SecurePay account or an appropriate account reference. Do not imply that entering arbitrary bank details enables external bank transfers.

Beneficiary blocking must be enforced by the backend during transfer initiation.

### 7.5 Transaction History

Display transactions with:

- Unique transaction ID.
- Transaction type.
- Amount.
- Date and time.
- Counterparty where applicable.
- Status.
- Relevant payment reference.

Use a green upward indicator for received funds and successful top-ups, and a red downward indicator for outgoing transfers. Status labels must distinguish pending, successful, failed, refunded and other applicable states.

Clicking a transaction should open its details.

### 7.6 Cards

Provide a card-management page with supported payment method metadata, masked display, expiry information where available, status and a detail view.

Users may add a payment method only through an appropriately supported and secure integration.

Do not store CVV, raw card credentials or full payment-card data in the application database. Use provider-managed tokenization or references.

Expired cards must be treated as expired based on their actual expiry information.

### 7.7 Notifications

Display persistent user-specific notifications for relevant events, such as:

- Successful or failed payments.
- Incoming and outgoing transfers.
- Refund updates.
- Security events.
- MFA changes.
- Account or profile changes.

Support unread and read states, a mark-as-read action and suitable timestamps.

Notifications should be generated from real application events rather than hardcoded examples.

### 7.8 Security

Display:

- MFA status.
- Account security status.
- Trusted-device information where genuinely implemented.
- Recent security activity.
- Security settings and MFA enrollment.

Provide a secure MFA setup and verification flow.

Device registration must use a defensible device/session identifier rather than assuming that a browser fingerprint proves device identity. Device removal must invalidate the appropriate trusted-device association or session where supported.

Sensitive security changes must be authorized and audited.

### 7.9 Profile

Allow users to view and edit permitted profile details, including their name and other supported account information.

Profile changes must be validated, persisted and audited where appropriate.

Changing a primary email address must follow the relevant identity-provider verification process.

## 8. Merchant Portal

The merchant portal should be a professional payment-management dashboard with merchant-specific navigation and server-enforced access controls.

### 8.1 Merchant Dashboard

Display:

- Gross successful payment volume.
- Number of successful payments.
- Number of pending payments.
- Total refunded amount.
- Net revenue according to the documented calculation.
- Monthly revenue chart.
- Recent payment activity.
- Recent refund activity.

Use real merchant-owned payment records and consistent definitions for every metric.

### 8.2 Payments

Display:

- Payment ID.
- Customer name or appropriate customer reference.
- Masked email where appropriate.
- Payment method.
- Date and time.
- Status.
- Amount.

Clicking a payment should open the corresponding detail view, including provider reference, status history where available and relevant refund information.

Merchants must only see payments they are authorized to access.

### 8.3 Transactions

Provide searchable and filterable transaction records with details, IDs, amounts, dates, statuses and references.

Use the same underlying transaction data as the other merchant screens.

### 8.4 Refunds

Refunds should be initiated against an eligible original payment rather than by collecting arbitrary recipient bank details.

Provide:

- Original payment selection.
- Payment reference.
- Refund amount.
- Reason.
- Optional internal notes.
- Review and confirmation.
- Refund status and provider reference.

Support partial refunds only when the provider and payment state permit them.

Prevent duplicate refunds and ensure cumulative refunds cannot exceed the refundable amount.

If a refund fails or its result is uncertain, maintain the correct pending or failed state and provide reconciliation capability.

### 8.5 Revenue

Display:

- Gross successful payment amount.
- Refund amount.
- Net amount after refunds.
- Successful payment count.
- Relevant payment and refund activity.

Clearly document how gross and net amounts are calculated. Do not subtract hypothetical fees unless a fee model is implemented.

### 8.6 API Keys

Provide:

- Create API key.
- Key name or purpose.
- Key identifier.
- Creation timestamp.
- Status.
- Last-used information where available.
- Detail view with safe masking.
- Revoke action.

Generate keys using a cryptographically secure random generator.

Display the complete secret only at creation, then store a secure hash for verification. Never store the complete secret in plaintext or log it.

Revoke keys immediately for subsequent authorization checks. Scope API keys to the relevant merchant and permitted operations.

The API key page must represent working key management, not a mock list of arbitrary secrets.

### 8.7 Analytics

Provide charts and summaries for payments, transaction volume, refunds and revenue over appropriate periods.

Filters must operate on actual persisted records, and the dashboard and analytics pages must agree on their financial totals.

### 8.8 Merchant Profile and Security

Provide profile editing, MFA enrollment and security status, recent security events and applicable session/device controls.

Sensitive actions must be authorized and audited.

## 9. Admin Portal

The administrator portal must be separate from public user registration and protected by a dedicated administrative role.

Administrator accounts should be provisioned explicitly through Keycloak administration or an approved administrative provisioning mechanism.

Do not hardcode administrator passwords in source code or permit users to select an administrator role during registration.

### 9.1 Admin Dashboard

Display:

- Total transactions.
- Successful transactions.
- Pending transactions.
- Failed transactions.
- Flagged transactions.
- Blocked or rejected transactions where those states are implemented.
- Fraud rate.
- Daily fraud trend.
- Recent fraud alerts.

Define every metric mathematically and calculate it from actual records.

For example, the fraud rate may be defined as the percentage of evaluated transactions that were flagged during a selected period. If a confirmed-fraud rate is displayed instead, its numerator must use confirmed fraud cases, not all risk alerts.

The interface must distinguish between a flagged transaction and confirmed fraud.

### 9.2 Fraud Alerts

Display:

- Alert ID.
- Related transaction ID.
- Risk score.
- Severity.
- Triggered rules.
- Creation time.
- Current investigation status.
- Assigned reviewer where supported.

Clicking an alert should show the relevant transaction and a human-readable explanation of the rules that triggered it.

Provide suitable filtering and investigation actions.

### 9.3 Users

Separate customer and merchant listings.

Display appropriate profile information, account status and registration details.

Allow an administrator to view relevant account details and perform only explicitly supported and authorized account-management actions.

Never display passwords, MFA secrets or complete sensitive payment credentials.

### 9.4 Transactions

Provide system-wide transaction search, filters, status information and detail views.

Administrators should be able to inspect related payment references, ledger entries, fraud alerts and audit events according to their permissions.

### 9.5 Disputes and Cases

Provide an investigation workflow for flagged or disputed transactions.

Cases should include:

- Case ID.
- Related transaction.
- Customer or merchant reference.
- Risk score and triggered rules.
- Reason for investigation.
- Current status.
- Reviewer notes.
- Decision history.

Support appropriate decisions such as approve, reject or escalate, according to the workflow.

Record the administrator, timestamp, decision and rationale.

A risk alert should not automatically imply a dispute or confirmed fraud. Case creation and decision-making must follow clearly defined rules.

### 9.6 System Health

Display operational health indicators based on real signals, including:

- Backend availability.
- Database connectivity.
- Kafka connectivity and consumer health where measurable.
- Payment-provider integration status where measurable.
- Event-processing failures.
- Dead-letter or retry backlog where implemented.
- Recent system errors.
- Fraud-monitoring activity.

Do not label the whole system healthy merely because the frontend loads.

### 9.7 Audit Logs

Provide searchable audit records containing:

- Event ID.
- Actor or service identity.
- Action.
- Resource type and identifier.
- Timestamp.
- Outcome.
- Appropriate correlation or trace ID.

Sensitive values must be masked or omitted.

Audit records should be append-oriented, protected from unauthorized modification and available for investigation. Never log passwords, TOTP codes, full card credentials or secret API keys.

### 9.8 Configurations

Provide authorized configuration controls for:

**Fraud policies**
- Transaction amount thresholds.
- Velocity limits.
- Risk-score weights.
- Severity thresholds.
- Review requirements.

**Transaction policies**
- Maximum transfer amount.
- Daily transfer limits.
- Top-up limits.
- Account restrictions.

**Security policies**
- MFA requirements.
- Session-related policies where supported.
- Failed-login and security alert thresholds.

**Operational settings**
- Payment-processing availability.
- Maintenance mode.
- Alert thresholds.
- Selected event-processing controls.

Every configuration must have a defined type, validation rules, safe default, authorization policy and audit trail.

Only implement controls that can be applied safely and whose effect is observable. Infrastructure secrets, database passwords and unrestricted system settings must not be editable through the ordinary admin portal.

### 9.9 Admin Profile and Security

Provide administrator profile information, security settings and permitted profile editing.

Require appropriate MFA and enforce the dedicated administrator role.

## 10. Rule-Based Fraud Detection

Implement a deterministic, configurable rule-based fraud engine.

Suggested initial rules:

1. Transaction amount exceeds a configured threshold.
2. Too many transfers occur within a defined time window.
3. Aggregate transaction amount exceeds a configured velocity limit.
4. Repeated payment failures exceed a threshold.
5. A blocked beneficiary or restricted account is involved.
6. A transaction violates a configured account or transaction policy.

Each rule should have a defined condition and risk contribution.

The engine should calculate a risk score, assign a severity according to configured thresholds, and record the reasons that triggered the decision.

The engine should be testable independently of the UI and use actual transaction and account information.

Fraud thresholds and scores must not be invented to produce attractive dashboard statistics. Test data should be explicitly identified as seeded or demonstration data.

Flagging and blocking must be separate concepts. A transaction may require review without automatically being permanently blocked. Any automatic hold or rejection must follow an explicit policy and a recoverable workflow.

## 11. Financial Data and Ledger Design

Use PostgreSQL as the authoritative persistent store.

Recommended core entities include:

- UserProfile.
- Wallet.
- LedgerAccount.
- LedgerEntry.
- Transaction.
- PaymentOrder.
- Refund.
- Beneficiary.
- PaymentMethodReference.
- Notification.
- SecurityActivity.
- ApiKey.
- FraudAlert.
- InvestigationCase.
- AuditLog.
- ApplicationConfiguration.
- OutboxEvent.

The final schema may be refined during architecture planning.

### Financial consistency requirements

1. Store monetary values using an appropriate decimal representation or integer minor units, with explicit currency handling.
2. Never use floating-point arithmetic for authoritative financial amounts.
3. Maintain balanced ledger entries for completed internal transfers.
4. Update related financial records within the appropriate database transaction.
5. Use row locking, optimistic locking or another suitable concurrency-control mechanism for balance-changing operations.
6. Validate available funds at the point of execution.
7. Use idempotency keys for financial requests.
8. Prevent duplicate payment, transfer and refund processing.
9. Keep pending, successful, failed and reversed states distinct.
10. Reconcile uncertain payment-provider outcomes rather than assuming failure or success.
11. Derive balances and reporting figures from consistent financial records.
12. Preserve transaction and audit history rather than silently deleting financial records.

For an internal transfer, the ledger must reflect equal and opposite entries between the sender's and recipient's wallet accounts.

A failed transfer must not leave an unexplained debit or credit. Any reversal or compensation must be recorded as an auditable financial operation.

## 12. Security Requirements

- Use Keycloak for central identity management.
- Validate JWT signatures, issuer, audience and applicable authorization claims.
- Enforce role and resource-ownership checks in the backend.
- Never rely on frontend route guards as the sole authorization mechanism.
- Use HTTPS in deployment and appropriate secure cookie/session settings where applicable.
- Store secrets in environment variables or an appropriate secrets manager.
- Provide only placeholder values in `.env.example`.
- Never commit real credentials to GitHub.
- Encrypt sensitive bank information with authenticated encryption and protected encryption keys.
- Mask account numbers and other sensitive identifiers in UI responses.
- Store API key hashes, not recoverable plaintext API secrets.
- Never store CVV or raw card credentials.
- Apply request validation, rate limiting and appropriate abuse protection.
- Use parameterized database access through the framework's supported mechanisms.
- Implement secure CORS, CSRF and browser-token handling appropriate to the chosen authentication flow.
- Use safe error messages that do not disclose internal stack traces or secrets.
- Audit sensitive administrative and financial actions.
- Protect against duplicate requests, replay and invalid state transitions.

All cryptographic operations must use established libraries and appropriate algorithms rather than custom implementations.

## 13. Error Handling and Reliability

Implement centralized exception handling for REST APIs.

Return consistent error responses containing an appropriate status code, a stable error code, a safe message and a correlation ID where appropriate.

Handle:

- Validation failures.
- Authentication and authorization failures.
- Insufficient funds.
- Invalid beneficiary or payment method.
- Duplicate requests.
- Provider timeouts and rejected payments.
- Database failures.
- Kafka publishing and consumption failures.
- Invalid transaction state transitions.
- Refund failures.
- Configuration validation failures.

Retries must be bounded and applied only where appropriate. Non-idempotent financial actions must not be blindly retried.

Use explicit transaction states, observability and reconciliation for uncertain external operations.

## 14. Configuration and Environment Setup

Before implementation, create a verified configuration inventory.

The developer must generate and configure the necessary services and record their actual values.

### Spring Boot

Create the project using Spring Initializr with the selected Java, Spring Boot, Maven, packaging and dependencies.

Document the project coordinates, dependencies, environment profiles and run commands.

### PostgreSQL

Configure the actual database host, port, database name, username and password.

Run schema migrations and verify application connectivity.

### Keycloak

Configure:

- Actual Keycloak base URL.
- Realm name.
- Frontend public client ID.
- Backend resource-server configuration.
- Allowed redirect and logout URIs.
- Web origins.
- Google identity-provider settings.
- Email verification and password recovery.
- SMTP settings.
- Customer and merchant roles.
- Dedicated administrator role.
- Required TOTP authentication policy.

The client type, redirect URIs and token-handling design must match the selected authentication architecture. Do not place confidential client secrets in public frontend code.

### Google OAuth

Create the OAuth credentials through the actual Google configuration process.

Record the client ID and configure the appropriate secret in Keycloak's protected configuration.

Use the exact callback URI shown by the configured Keycloak identity provider. Do not invent callback URLs.

### Apache Kafka

Configure the actual broker addresses, listeners, authentication if enabled, topic names, consumer groups and retry/dead-letter strategy.

Verify that the application can publish an event and consume it successfully.

### Razorpay

Configure the actual test-mode key ID and secret.

Document webhook configuration, signature verification and supported payment/refund flows.

Use test-mode credentials only for the development environment.

Never assume that an arbitrary test key, payment identifier or webhook secret is valid.

### Email

Configure the actual SMTP provider, host, port, username, password or app password, sender address and transport security.

Test email delivery for verification and recovery.

### GitHub

Create the repository under the chosen GitHub account or organization, configure the default branch and push the initial scaffold.

Ensure that credentials, private keys, local environment files and generated secrets are excluded from commits.

### Configuration management rules

- Store actual secrets in local environment files or a protected secrets manager.
- Commit a `.env.example` containing variable names and explanatory placeholders only.
- Never commit `.env` or actual production/test secrets.
- Use Spring profiles for local development and deployment differences.
- Do not invent values for required configuration.
- If a required value is unavailable, record it as `BLOCKED` and request it explicitly.
- Verify each integration with a real connection or end-to-end test before marking it complete.

## 15. UI and User Experience Requirements

The entire platform must look like a coherent, professional fintech product rather than a collection of unrelated demo pages.

Use a consistent design system with:

- Clear typography and spacing.
- Professional navigation and page layouts.
- Responsive sidebars and headers.
- Consistent buttons, forms, dialogs, tables and cards.
- Appropriate financial data visualizations.
- Clear success, warning, error and pending states.
- Loading indicators and useful empty states.
- Accessible labels and keyboard interaction.
- Search, filtering and pagination where useful.
- Masked sensitive information.
- Confirmation dialogs for irreversible or high-risk actions.

All important buttons must perform their advertised action.

Every page should have a sensible navigation path back to the previous page or its parent section.

Do not use fabricated transaction data as if it were live financial information. If seeded data is required for a presentation, identify it as demonstration data and keep it separate from real application state.

## 16. Testing Requirements

### Authentication
- Successful and failed login.
- Email verification.
- Password recovery.
- Customer and merchant routing.
- Unauthorized admin access.
- MFA enrollment and invalid-code rejection.

### Wallet and payments
- Successful Razorpay test payment.
- Invalid payment signature.
- Failed or delayed provider response.
- Wallet credit only after verified payment.
- Successful internal transfer.
- Insufficient balance.
- Concurrent transfer attempts.
- Duplicate request and event handling.
- Correct ledger entries.

### Merchant
- Payment ownership.
- Correct revenue calculations.
- Refund limits.
- Duplicate refund prevention.
- API key verification and revocation.

### Fraud and administration
- Each fraud rule produces the expected result.
- Risk scores and severity thresholds are correct.
- Alerts link to the relevant transactions.
- Case decisions are persisted and audited.
- Configuration changes are validated and authorized.

### Reliability
- Database transaction rollback.
- Kafka consumer retry behaviour.
- Duplicate event handling.
- Outbox recovery.
- Safe error responses.
- Health checks and integration failures.

The project must build successfully and the core demonstration flows must pass before submission.

## 17. GitHub and Project Documentation

The repository should contain:

- Frontend source.
- Spring Boot backend source.
- Database migration scripts.
- Infrastructure configuration where appropriate.
- `.env.example`.
- `.gitignore`.
- README.
- Architecture diagram.
- ER diagram.
- API documentation.
- Setup and run instructions.
- External-service configuration instructions.
- Testing instructions.
- Known limitations.
- Demonstration workflow.
- A clear record of implemented versus planned features.

Do not commit real credentials, private keys, tokens, payment secrets or user data.

Use small, meaningful Git commits and push regularly after verifying each phase.

## 18. Phased Implementation Plan

### Phase 1: Project foundation and configuration

Create the Spring Boot project, frontend project, GitHub repository, database and required infrastructure. Configure Keycloak, Google OAuth, SMTP, Kafka and Razorpay using verified values.

**Acceptance:** Both applications build, infrastructure is accessible, and configured services pass basic connectivity checks.

### Phase 2: Authentication and application shell

Implement registration, login, role-based access, email verification, password recovery, onboarding, MFA and the common navigation system.

**Acceptance:** Customer, merchant and administrator access policies work, including rejection of unauthorized access.

### Phase 3: Customer wallet and payment flow

Implement wallets, ledger, top-ups, internal transfers, beneficiaries, transaction history and notifications.

**Acceptance:** A verified test payment credits the correct wallet, and an internal transfer creates consistent financial entries for both users.

### Phase 4: Merchant workflows and event processing

Implement payments, refunds, revenue analytics, API key management, Kafka events and the applicable Saga workflow.

**Acceptance:** Merchant records are persisted, revenue calculations are correct, and the selected event-driven workflow handles success and failure paths.

### Phase 5: Admin, fraud and security operations

Implement fraud rules, alerts, cases, audit logs, configuration controls and system-health reporting.

**Acceptance:** Defined test transactions produce the expected risk decisions, and administrative actions are authorized and audited.

### Phase 6: Integration and submission

Complete responsive UI refinements, integration testing, error handling, documentation, GitHub cleanup and the demonstration script.

**Acceptance:** The complete core workflow runs reliably in the configured test environment, with no exposed secrets and no critical build or security blockers.

Each phase must remain short and independently verifiable. If a phase reveals a blocker, fix it before proceeding to dependent work.

## 19. Instructions for Antigravity

Antigravity must operate as a careful senior developer, not as an autonomous code generator that guesses missing details.

Before writing application code:

1. Read the complete project specification.
2. Present the proposed architecture, repository structure and dependency choices.
3. Identify all required external-service configuration values.
4. Use verified values supplied by the developer.
5. Identify unresolved decisions and blockers explicitly.
6. Establish a phased implementation plan with acceptance criteria.

During implementation:

- Complete one phase at a time.
- Make focused changes.
- Run builds and tests after meaningful changes.
- Inspect the actual source files before editing them.
- Do not overwrite working configurations without justification.
- Do not introduce mock implementations for required real functionality.
- Do not silently skip failed integrations.
- Do not mark an operation complete without verifying its result.
- Keep financial invariants and authorization requirements intact.
- Record configuration and setup instructions.
- Commit and push only after reviewing the changes and ensuring that no secrets are included.

When a required credential or configuration value is missing, stop the dependent integration work and request the exact missing value or configuration action. Continue with independent tasks where possible.

Never invent successful test results, API responses, service credentials, payment outcomes or implemented features.

## 20. Definition of Completion

SecurePay is considered ready for the major-project demonstration when:

1. The public website and three role-specific portals are functional and consistently designed.
2. Authentication, onboarding and the configured MFA flow work.
3. Customer wallet top-ups and internal transfers persist correctly.
4. Financial balances and ledger entries remain consistent.
5. Razorpay test-mode payment verification works end to end.
6. Kafka processes actual business events, and the selected Saga workflow has verified recovery behaviour.
7. Merchant payment, refund and revenue screens use persisted data.
8. API key creation and revocation work securely.
9. Rule-based fraud alerts and investigation cases are generated and managed correctly.
10. Administrative statistics reflect real data and documented definitions.
11. Audit logging, validation and exception handling are in place.
12. Required services can be started using the documented configuration.
13. The repository is pushed to GitHub without committed secrets.
14. The build, tests and end-to-end demonstration pass.

The result must be presented honestly as a test-mode digital payment platform. Production deployment, real bank transfers, regulatory compliance and full commercial readiness require additional work beyond the college demonstration scope.