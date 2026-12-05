<!-- prettier-ignore-start -->
# Repository file reference

Generated with `npm run docs:generate`. Start with [the developer guide](DEVELOPER_GUIDE.md).
Purpose comments describe modules; feature guides explain business rules and security limits.

## Root

| File | Purpose |
| --- | --- |
| [.dockerignore](../.dockerignore) | Files excluded from container build contexts. |
| [.env.example](../.env.example) | Placeholder server environment settings; copy privately, never commit populated secrets. |
| [.gitignore](../.gitignore) | Files Git must exclude, including local data, keys and private backups. |
| [.prettierignore](../.prettierignore) | Generated and private files excluded from formatting. |
| [.prettierrc.json](../.prettierrc.json) | Shared code layout rules. |
| [ACTIVITY_LOG.md](../ACTIVITY_LOG.md) | Central activity log. |
| [ADMIN_SECURITY_OPERATIONS.md](../ADMIN_SECURITY_OPERATIONS.md) | Admin two-factor authentication and operational alerts. |
| [ADMIN_WORK_QUEUES.md](../ADMIN_WORK_QUEUES.md) | Admin work queues. |
| [AFTERCARE.md](../AFTERCARE.md) | Cancellation, refunds and document-expiry reminders. |
| [APPEARANCE_AND_CATALOG.md](../APPEARANCE_AND_CATALOG.md) | Appearance and Explore Boats. |
| [ARCHITECTURE.md](../ARCHITECTURE.md) | Architecture and extension points. |
| [BACKEND_ARCHITECTURE.md](../BACKEND_ARCHITECTURE.md) | Backend architecture. |
| [BACKUP_RESTORE_PILOT.md](../BACKUP_RESTORE_PILOT.md) | Backup restoration and small launch pilot. |
| [BOAT_ONBOARDING.md](../BOAT_ONBOARDING.md) | Quick and assisted boat registration. |
| [CHECKOUT_EXPERIENCE.md](../CHECKOUT_EXPERIENCE.md) | Seat selection, mobile checkout and payment recovery. |
| [COMMERCIAL_LAUNCH.md](../COMMERCIAL_LAUNCH.md) | Multi-server commercial launch. |
| [CONTRIBUTING.md](../CONTRIBUTING.md) | Working on Nautica. |
| [CREDENTIAL_SECURITY.md](../CREDENTIAL_SECURITY.md) | Customer credential hardening. |
| [DAILY_TRIP_SCHEDULE.md](../DAILY_TRIP_SCHEDULE.md) | Daily three-hour boat trips. |
| [Dockerfile](../Dockerfile) | Production application image build; no production secrets belong in image layers. |
| [EMAIL_VERIFICATION_CODES.md](../EMAIL_VERIFICATION_CODES.md) | Verify email on the page, then verify the owner's mobile. |
| [FLEET_REGISTRATION.md](../FLEET_REGISTRATION.md) | Boat registration — India / Varanasi. |
| [GATEWAY.md](../GATEWAY.md) | Backend gateway and load balancing. |
| [JOURNEY_LISTING_ACCESSIBILITY.md](../JOURNEY_LISTING_ACCESSIBILITY.md) | Journey shortcuts, cancellation preview and accessible boat listings. |
| [LOCAL_SETUP.md](../LOCAL_SETUP.md) | Local testing. |
| [OWNER_ACCESS.md](../OWNER_ACCESS.md) | Admin-controlled boat-owner approval. |
| [OWNER_LISTING_UPDATES.md](../OWNER_LISTING_UPDATES.md) | Owner maintenance: photos and expired certificates only. |
| [OWNER_VERIFICATION.md](../OWNER_VERIFICATION.md) | Boat-owner contact and hosted identity verification. |
| [README.md](../README.md) | Nautica — React, Node and shared MongoDB. |
| [REFUND_POLICY.md](../REFUND_POLICY.md) | Cancellation policy and booking acceptance. |
| [SECURITY.md](../SECURITY.md) | Security reporting and maintenance. |
| [SHARED_DATA.md](../SHARED_DATA.md) | Shared online data and SQLite migration. |
| [UPLOAD_TROUBLESHOOTING.md](../UPLOAD_TROUBLESHOOTING.md) | Private uploads and admin safety checks. |
| [compose.yaml](../compose.yaml) | Application replicas and ingress deployment wiring. |
| [index.html](../index.html) | Browser HTML entry loaded by Vite. |
| [package-lock.json](../package-lock.json) | Generated dependency versions and integrity hashes; update through npm. |
| [package.json](../package.json) | Runtime dependencies, development tools and npm commands. |
| [vite.config.js](../vite.config.js) | Build/test configuration and development restrictions on private file access. |

## .github

| File | Purpose |
| --- | --- |
| [.github/PULL_REQUEST_TEMPLATE.md](../.github/PULL_REQUEST_TEMPLATE.md) | Project documentation.. |
| [.github/workflows/quality.yml](../.github/workflows/quality.yml) | Repository automation; checks run against synthetic data without production secrets. |

## deploy

| File | Purpose |
| --- | --- |
| [deploy/Caddyfile](../deploy/Caddyfile) | Ingress/deployment configuration; review trusted proxy and network boundaries before production. |
| [deploy/Caddyfile.gateway](../deploy/Caddyfile.gateway) | Ingress/deployment configuration; review trusted proxy and network boundaries before production. |
| [deploy/gateway.env.example](../deploy/gateway.env.example) | Ingress/deployment configuration; review trusted proxy and network boundaries before production. |

## docs

| File | Purpose |
| --- | --- |
| [docs/ACCESS_PRIVACY_SECURITY.md](../docs/ACCESS_PRIVACY_SECURITY.md) | Third-party access, privacy and security controls. |
| [docs/API_GUIDE.md](../docs/API_GUIDE.md) | API orientation for authorized integrations. |
| [docs/DEVELOPER_GUIDE.md](../docs/DEVELOPER_GUIDE.md) | Developer onboarding and code navigation. |
| [docs/FILE_REFERENCE.md](../docs/FILE_REFERENCE.md) | Generated file-by-file navigation index; regenerate with npm run docs:generate. |

## integration

| File | Purpose |
| --- | --- |
| [integration/gateway.test.js](../integration/gateway.test.js) | Real Caddy smoke test with disposable HTTP replicas; no production database or providers. |
| [integration/mongodb.test.js](../integration/mongodb.test.js) | Regression tests for mongodb behavior using isolated fixtures. |
| [integration/recovery.test.js](../integration/recovery.test.js) | Regression tests for recovery behavior using isolated fixtures. |

## scripts

| File | Purpose |
| --- | --- |
| [scripts/admin-check.js](../scripts/admin-check.js) | Read-only admin MFA setup diagnostics; never prints keys, seeds or account identifiers. |
| [scripts/admin-create.js](../scripts/admin-create.js) | Trusted operator CLI to create/update an individual admin without printing its password. |
| [scripts/admin-mfa-reset.js](../scripts/admin-mfa-reset.js) | Trusted interactive console recovery that revokes sessions and authorizes MFA re-enrollment. |
| [scripts/aftercare-run.js](../scripts/aftercare-run.js) | Runs shared refund reconciliation and document reminder jobs as an operator command. |
| [scripts/backfill-payments.js](../scripts/backfill-payments.js) | Repeatable historical payment-record backfill for existing bookings. |
| [scripts/backup.js](../scripts/backup.js) | Legacy read-only-source SQLite backup CLI; does not back up MongoDB. |
| [scripts/check-architecture.js](../scripts/check-architecture.js) | Enforces the runtime HTTP/service/repository boundaries; complements behavioral tests. |
| [scripts/check-boundaries.js](../scripts/check-boundaries.js) | Checks tracked private artifacts and the browser/server code boundary. This is not a full secret scanner. |
| [scripts/db-connect.js](../scripts/db-connect.js) | Read-only MongoDB connectivity and authentication diagnostics with sanitized output. |
| [scripts/db-init.js](../scripts/db-init.js) | Initializes a deliberately new MongoDB database; never a production repair shortcut. |
| [scripts/db-restore.js](../scripts/db-restore.js) | Legacy SQLite restoration to a new private path without overwriting existing data. |
| [scripts/db-status.js](../scripts/db-status.js) | Reports shared database readiness and record counts without customer payloads. |
| [scripts/dev-runtime.js](../scripts/dev-runtime.js) | Development startup waits for API readiness and shares its actual proxy target with Vite. |
| [scripts/dev.js](../scripts/dev.js) | Starts development API and frontend processes with local-only defaults. |
| [scripts/email-verify.js](../scripts/email-verify.js) | Operator SMTP connectivity verification; keep server credentials private. |
| [scripts/file-reference.js](../scripts/file-reference.js) | Generates or checks the repository file index from tracked and unignored source files. |
| [scripts/gateway.js](../scripts/gateway.js) | Starts or validates the native Caddy gateway using private server configuration. |
| [scripts/migrate-sqlite.js](../scripts/migrate-sqlite.js) | Imports a consistent read-only SQLite backup into a new MongoDB namespace. |
| [scripts/mongo-backup.js](../scripts/mongo-backup.js) | Creates a new private encrypted snapshot of the configured small MongoDB database. |
| [scripts/mongo-local.js](../scripts/mongo-local.js) | Starts a persistent loopback MongoDB replica set for local development. |
| [scripts/mongo-restore-test.js](../scripts/mongo-restore-test.js) | Restores an encrypted archive into a disposable local replica set without starting workers. |
| [scripts/pilot-simulate.js](../scripts/pilot-simulate.js) | Runs the synthetic pilot checks and writes a private result report without live providers. |
| [scripts/production-check.js](../scripts/production-check.js) | Operator readiness/configuration checks; not legal approval or provider-delivery proof. |
| [scripts/scanner-verify.js](../scripts/scanner-verify.js) | Private operator ClamAV readiness probe; sends PING only, no files or personal data. |
| [scripts/share.js](../scripts/share.js) | Serves a built development app on a trusted LAN; not a production HTTPS deployment. |
| [scripts/sms-verify.js](../scripts/sms-verify.js) | Operator TextBee configuration verification against the intended provider environment. |

## server

| File | Purpose |
| --- | --- |
| [server/activity.test.js](../server/activity.test.js) | Activity policy excludes secrets and preserves explicit HTTP/domain semantics. |
| [server/admin-availability.test.js](../server/admin-availability.test.js) | Admin setup outages fail closed with safe diagnostics and no false password lockout. |
| [server/aftercare.test.js](../server/aftercare.test.js) | Regression tests for aftercare behavior using isolated fixtures. |
| [server/aftercare/cancellations.js](../server/aftercare/cancellations.js) | Compatibility import for the cancellations service; workflows live in services and queries in repositories. |
| [server/aftercare/notices.js](../server/aftercare/notices.js) | Compatibility import for the notices service; workflows live in services and queries in repositories. |
| [server/aftercare/policy.js](../server/aftercare/policy.js) | Cancellation cutoff policy and departure-time calculations. |
| [server/aftercare/refunds.js](../server/aftercare/refunds.js) | Compatibility import for the refunds service; workflows live in services and queries in repositories. |
| [server/aftercare/reminders.js](../server/aftercare/reminders.js) | Compatibility import for the document-reminders service; workflows live in services and queries in repositories. |
| [server/aftercare/worker.js](../server/aftercare/worker.js) | Background coordination for cancellation, refund and document reminder jobs, with bounded work and graceful stopping. |
| [server/app.js](../server/app.js) | Compatibility HTTP factory for legacy tests; production composition injects application services directly. |
| [server/app.test.js](../server/app.test.js) | Regression tests for app behavior using isolated fixtures. |
| [server/architecture.test.js](../server/architecture.test.js) | Architectural regression checks prevent HTTP, workflow and database code from mixing. |
| [server/config.js](../server/config.js) | Validates runtime and production settings before the server starts. |
| [server/contributor-safety.test.js](../server/contributor-safety.test.js) | Regression tests for contributor-safety behavior using isolated fixtures. |
| [server/credential-hardening.test.js](../server/credential-hardening.test.js) | Password checks preserve existing hashes without blocking the event loop or exposing full hashes. |
| [server/database-path.js](../server/database-path.js) | Resolves legacy SQLite test/migration paths and protects public directories. |
| [server/devPrivacy.test.js](../server/devPrivacy.test.js) | Regression tests for dev privacy behavior using isolated fixtures. |
| [server/devStartup.test.js](../server/devStartup.test.js) | Development never exposes a frontend before the API is ready or silently targets a different port. |
| [server/domain/accounts.js](../server/domain/accounts.js) | Account validation, password verification and public account projections. |
| [server/domain/booking.js](../server/domain/booking.js) | Trip, boat, seat and price rules shared by this layer. |
| [server/domain/history.js](../server/domain/history.js) | Booking/payment history filters and journey dates for authorized account views. |
| [server/domain/payment-record.js](../server/domain/payment-record.js) | Pure validation and public data rules for payment record. |
| [server/domain/policy-consent.js](../server/domain/policy-consent.js) | Strict policy consent validation and server-authored acceptance evidence. |
| [server/domain/refund-view.js](../server/domain/refund-view.js) | Pure validation and public data rules for refund view. |
| [server/domain/signature.js](../server/domain/signature.js) | Pure validation and public data rules for signature. |
| [server/domain/sms.js](../server/domain/sms.js) | Pure validation and public data rules for sms. |
| [server/email-otp.test.js](../server/email-otp.test.js) | Email OTP messages contain the code and expiry, without link tokens or provider diagnostics. |
| [server/email.js](../server/email.js) | Email settings, notice rendering and legacy notification test support. |
| [server/email.test.js](../server/email.test.js) | Regression tests for email behavior using isolated fixtures. |
| [server/errors.js](../server/errors.js) | Shared API errors and one-way token digests. |
| [server/fleet.test.js](../server/fleet.test.js) | Regression tests for fleet behavior using isolated fixtures. |
| [server/fleet/domain.js](../server/fleet/domain.js) | Pure validation and business rules for boat ownership, private document and approval workflows. |
| [server/fleet/http.js](../server/fleet/http.js) | Compatibility HTTP helper; production handlers live in server/http. |
| [server/fleet/photo.js](../server/fleet/photo.js) | Validates public listing photos and removes metadata by decoding and re-encoding JPEG. |
| [server/fleet/repository.js](../server/fleet/repository.js) | Compatibility import for the fleet service; workflows live in services and queries in repositories. |
| [server/fleet/scanner-health.js](../server/fleet/scanner-health.js) | ClamAV PING readiness only; never sends uploaded files or returns private addresses. |
| [server/fleet/scanner.js](../server/fleet/scanner.js) | Private malware scanner integration for uploaded boat documents. |
| [server/gateway.test.js](../server/gateway.test.js) | Gateway config safeguards and backend readiness/draining checks. |
| [server/history.test.js](../server/history.test.js) | Regression tests for history behavior using isolated fixtures. |
| [server/http/app.js](../server/http/app.js) | HTTP routing, request validation, session authorization and safe responses. |
| [server/http/fleet-controller.js](../server/http/fleet-controller.js) | Authenticated HTTP endpoints and request validation for boat ownership, private document and approval workflows. |
| [server/http/verification-controller.js](../server/http/verification-controller.js) | Authenticated HTTP endpoints and request validation for owner identity and mobile verification workflows. |
| [server/index.js](../server/index.js) | Server composition root: configures storage, providers, workers and graceful shutdown. |
| [server/mongo-config.js](../server/mongo-config.js) | Validates private MongoDB connection settings and production consistency requirements. |
| [server/mongo-config.test.js](../server/mongo-config.test.js) | Regression tests for mongo-config behavior using isolated fixtures. |
| [server/mongo-diagnostics.js](../server/mongo-diagnostics.js) | Maps database failures to safe diagnostic categories without connection secrets. |
| [server/mongo-diagnostics.test.js](../server/mongo-diagnostics.test.js) | Regression tests for mongo-diagnostics behavior using isolated fixtures. |
| [server/operations/catalog.js](../server/operations/catalog.js) | Feature message/condition catalog; no private provider settings are exposed. |
| [server/operations/repository.js](../server/operations/repository.js) | Compatibility import for the operations service; workflows live in services and queries in repositories. |
| [server/operations/webhook.js](../server/operations/webhook.js) | HTTPS operational webhook transport with safe payloads and stable event identity. |
| [server/operations/worker.js](../server/operations/worker.js) | Background coordination for operational incident and delivery jobs, with bounded work and graceful stopping. |
| [server/passwordReset.test.js](../server/passwordReset.test.js) | Regression tests for password reset behavior using isolated fixtures. |
| [server/payment-record.test.js](../server/payment-record.test.js) | Regression tests for payment-record behavior using isolated fixtures. |
| [server/payments.js](../server/payments.js) | Legacy SQLite payment adapter for isolated regression tests. |
| [server/payments.test.js](../server/payments.test.js) | Regression tests for payments behavior using isolated fixtures. |
| [server/persistence.test.js](../server/persistence.test.js) | Regression tests for persistence behavior using isolated fixtures. |
| [server/policy-consent.test.js](../server/policy-consent.test.js) | Policy consent rejects bypasses and records only server-authored acceptance evidence. |
| [server/privacy.test.js](../server/privacy.test.js) | Regression tests for privacy behavior using isolated fixtures. |
| [server/recovery/snapshot.js](../server/recovery/snapshot.js) | Bounded encrypted MongoDB snapshots and exact BSON/index restoration verification. |
| [server/repositories/delivery-records.js](../server/repositories/delivery-records.js) | Read-only recipient/booking lookups for delivery services; no notification policy. |
| [server/repositories/mongo-connection.js](../server/repositories/mongo-connection.js) | Opens MongoDB and creates required collections and indexes with majority guarantees. |
| [server/repositories/mongo-database.js](../server/repositories/mongo-database.js) | MongoDB connection lifetime and majority transactions; no business workflows. |
| [server/repositories/mongo-outbox.js](../server/repositories/mongo-outbox.js) | Durable email jobs with fenced claims and bounded retries across replicas. |
| [server/repositories/mongo-payments.js](../server/repositories/mongo-payments.js) | Compatibility import for the payment-attempts service; workflows live in services and queries in repositories. |
| [server/repositories/mongo-sms.js](../server/repositories/mongo-sms.js) | Durable SMS jobs and provider acceptance reconciliation without blind resending. |
| [server/repositories/mongo.js](../server/repositories/mongo.js) | Compatibility application facade for existing scripts; database mechanics and workflows are separate. |
| [server/repositories/payment-records.js](../server/repositories/payment-records.js) | Compatibility import for the payment-records service; workflows live in services and queries in repositories. |
| [server/repositories/queries/accounts.js](../server/repositories/queries/accounts.js) | accounts persistence operations; only this tier constructs and executes MongoDB queries. |
| [server/repositories/queries/activity.js](../server/repositories/queries/activity.js) | Central activity persistence and projected views of existing domain audit trails. |
| [server/repositories/queries/admin-mfa.js](../server/repositories/queries/admin-mfa.js) | adminMfa persistence operations; only this tier constructs and executes MongoDB queries. |
| [server/repositories/queries/base.js](../server/repositories/queries/base.js) | Shared collection access for MongoDB query repositories, including legacy injected test doubles. |
| [server/repositories/queries/cancellations.js](../server/repositories/queries/cancellations.js) | cancellations persistence operations; only this tier constructs and executes MongoDB queries. |
| [server/repositories/queries/email-otp.js](../server/repositories/queries/email-otp.js) | emailOtp persistence operations; only this tier constructs and executes MongoDB queries. |
| [server/repositories/queries/email-proof.js](../server/repositories/queries/email-proof.js) | emailProof persistence operations; only this tier constructs and executes MongoDB queries. |
| [server/repositories/queries/fleet-review-filter.js](../server/repositories/queries/fleet-review-filter.js) | Private admin queue includes initial approvals and staged maintenance submissions. |
| [server/repositories/queries/fleet.js](../server/repositories/queries/fleet.js) | fleet persistence operations; only this tier constructs and executes MongoDB queries. |
| [server/repositories/queries/journey-end-expression.js](../server/repositories/queries/journey-end-expression.js) | MongoDB expression for the same journey end instant as the pure domain model. |
| [server/repositories/queries/notices.js](../server/repositories/queries/notices.js) | notices persistence operations; only this tier constructs and executes MongoDB queries. |
| [server/repositories/queries/operations.js](../server/repositories/queries/operations.js) | operations persistence operations; only this tier constructs and executes MongoDB queries. |
| [server/repositories/queries/owner-access.js](../server/repositories/queries/owner-access.js) | Owner application, ownership and approved-vessel booking queries. |
| [server/repositories/queries/payment-attempts.js](../server/repositories/queries/payment-attempts.js) | paymentAttempts persistence operations; only this tier constructs and executes MongoDB queries. |
| [server/repositories/queries/payment-records.js](../server/repositories/queries/payment-records.js) | paymentRecords persistence operations; only this tier constructs and executes MongoDB queries. |
| [server/repositories/queries/refunds.js](../server/repositories/queries/refunds.js) | refunds persistence operations; only this tier constructs and executes MongoDB queries. |
| [server/repositories/queries/reminders.js](../server/repositories/queries/reminders.js) | reminders persistence operations; only this tier constructs and executes MongoDB queries. |
| [server/repositories/queries/service-health.js](../server/repositories/queries/service-health.js) | Bounded, read-only health evidence queries; no credentials or customer records. |
| [server/repositories/queries/suspension-assurance.js](../server/repositories/queries/suspension-assurance.js) | Private suspension assurance metadata and quarantined binary file persistence. |
| [server/repositories/queries/verification.js](../server/repositories/queries/verification.js) | verification persistence operations; only this tier constructs and executes MongoDB queries. |
| [server/repositories/sqlite.js](../server/repositories/sqlite.js) | Legacy SQLite adapter for migration and regression only; no production fallback. |
| [server/runtime.js](../server/runtime.js) | Composition factories for application services and trusted maintenance access; no offline fallback. |
| [server/security.test.js](../server/security.test.js) | Regression tests for security behavior using isolated fixtures. |
| [server/security/admin-mfa.js](../server/security/admin-mfa.js) | Compatibility import for the admin-mfa service; workflows live in services and queries in repositories. |
| [server/security/email-otp.js](../server/security/email-otp.js) | Compatibility import for the email-otp service; workflows live in services and queries in repositories. |
| [server/security/email-proof.js](../server/security/email-proof.js) | Compatibility import for the email-proof service; workflows live in services and queries in repositories. |
| [server/security/passwords.js](../server/security/passwords.js) | Bounded asynchronous password derivation and privacy-preserving breached-password checks. |
| [server/security/totp.js](../server/security/totp.js) | RFC-compatible TOTP verification and account-bound AES-GCM seed encryption. |
| [server/service-health.test.js](../server/service-health.test.js) | Health evidence is bounded, coalesced, private and never inferred from configuration alone. |
| [server/services/activity.js](../server/services/activity.js) | Privacy-preserving business events and durable request intents; no raw bodies or query values. |
| [server/services/admin-mfa.js](../server/services/admin-mfa.js) | Admin password challenges, encrypted TOTP enrollment, recovery codes and trusted reset. |
| [server/services/application.js](../server/services/application.js) | Application workflows for accounts, sessions, booking inventory and history; persistence is delegated to query repositories. |
| [server/services/cancellations.js](../server/services/cancellations.js) | Cancellation eligibility, requests, approvals and atomic seat release. |
| [server/services/delivery-activity.js](../server/services/delivery-activity.js) | Notification attempt metadata only; audit failures never trigger another provider send. |
| [server/services/delivery-records.js](../server/services/delivery-records.js) | Delivery eligibility, notice freshness and verified-recipient policy, independent of HTTP. |
| [server/services/document-reminders.js](../server/services/document-reminders.js) | Document expiry reminder milestones and version-aware duplicate suppression. |
| [server/services/email-content.js](../server/services/email-content.js) | Private email configuration and safe message rendering without database access. |
| [server/services/email-otp.js](../server/services/email-otp.js) | Account-bound email codes with keyed storage, shared cooldown, attempt budget and single use. |
| [server/services/email-proof.js](../server/services/email-proof.js) | Account-bound email proof with expiring hashed tokens and transactional single use. |
| [server/services/email.js](../server/services/email.js) | Fenced shared email delivery with injected SMTP transport and bounded retries. |
| [server/services/fleet.js](../server/services/fleet.js) | Boat ownership, document safety and approval workflows; repositories own database operations. |
| [server/services/listing-updates.js](../server/services/listing-updates.js) | Staged public listing edits keep approved inventory available until independent review. |
| [server/services/notices.js](../server/services/notices.js) | Sanitized customer/admin notifications for aftercare events. |
| [server/services/operations.js](../server/services/operations.js) | Operational incident policies and delivery workflows; repositories own database operations. |
| [server/services/owner-access.js](../server/services/owner-access.js) | Server-controlled owner capabilities derived from applications and independently approved boats. |
| [server/services/owner-verification.js](../server/services/owner-verification.js) | Persistence, authorization and transactional state changes for owner identity and mobile verification workflows. |
| [server/services/payment-attempts.js](../server/services/payment-attempts.js) | Checkout validation, held-seat and provider-confirmation workflows using persistence repositories. |
| [server/services/payment-records.js](../server/services/payment-records.js) | Stores linked booking payment records and supports historical backfill. |
| [server/services/payments.js](../server/services/payments.js) | Provider-neutral checkout and capture coordination outside retryable database transactions. |
| [server/services/razorpay.js](../server/services/razorpay.js) | Razorpay gateway adapter: signatures, authoritative evidence and sanitized provider health. |
| [server/services/refunds.js](../server/services/refunds.js) | Admin-approved refund issuance, durable reconciliation and financial audit events. |
| [server/services/service-health.js](../server/services/service-health.js) | Cached health registry: bounded safe probes, readiness and timestamped replica evidence. |
| [server/services/sms.js](../server/services/sms.js) | Shared SMS send/poll coordination that distinguishes failure from unknown acceptance. |
| [server/services/suspension-assurance.js](../server/services/suspension-assurance.js) | Owner undertakings are revision-bound, quarantined and reviewed before reactivation. |
| [server/services/textbee.js](../server/services/textbee.js) | Private TextBee transport and sanitized SMS provider health observations. |
| [server/sms.test.js](../server/sms.test.js) | Regression tests for sms behavior using isolated fixtures. |
| [server/store.js](../server/store.js) | Legacy SQLite booking and admin fixture; not the production database runtime. |
| [server/travel-experience.test.js](../server/travel-experience.test.js) | Public listing sanitization and refund estimates preserve private data boundaries. |
| [server/upload-safety.test.js](../server/upload-safety.test.js) | File safety failures stay bounded and public diagnostics never expose scanner details. |
| [server/users.js](../server/users.js) | Legacy SQLite customer/authentication fixture used by regression and migration tests. |
| [server/users.test.js](../server/users.test.js) | Regression tests for users behavior using isolated fixtures. |
| [server/verification.test.js](../server/verification.test.js) | Regression tests for verification behavior using isolated fixtures. |
| [server/verification/http.js](../server/verification/http.js) | Compatibility HTTP helper; production handlers live in server/http. |
| [server/verification/provider.js](../server/verification/provider.js) | Server-only authorized identity bridge integration and signed evidence validation. |
| [server/verification/repository.js](../server/verification/repository.js) | Compatibility import for the owner-verification service; workflows live in services and queries in repositories. |
| [server/views.js](../server/views.js) | Builds allowlisted API responses so private persistence fields stay server-side. |

## src

| File | Purpose |
| --- | --- |
| [src/App.jsx](../src/App.jsx) | Coordinates public booking screens, route selection and application UI state. |
| [src/components/AdminActivity.jsx](../src/components/AdminActivity.jsx) | Distinct admin work queues with database counts and paginated fleet/payment records. |
| [src/components/AdminActivityPage.jsx](../src/components/AdminActivityPage.jsx) | Central admin audit viewer: filtered records only, without raw payloads or credentials. |
| [src/components/AdminBoatDocuments.jsx](../src/components/AdminBoatDocuments.jsx) | Admin document inventory for manual review; file access remains enforced by the server. |
| [src/components/AdminBoatLifecycle.jsx](../src/components/AdminBoatLifecycle.jsx) | Admin-only fleet suspension and archival controls; the server checks obligations and revisions. |
| [src/components/AdminDashboard.jsx](../src/components/AdminDashboard.jsx) | React admin dashboard view; authorization and authoritative state remain on the server. |
| [src/components/AdminHealthPage.jsx](../src/components/AdminHealthPage.jsx) | Admin-only service health overview; safe statuses and timestamps, never provider settings. |
| [src/components/AdminOwnerApplications.jsx](../src/components/AdminOwnerApplications.jsx) | Central admin workspace for owner registration and ongoing access decisions. |
| [src/components/AdminOwnersPage.jsx](../src/components/AdminOwnersPage.jsx) | Dedicated MFA-protected owner directory and lifecycle administration page. |
| [src/components/AdminPaymentsPage.jsx](../src/components/AdminPaymentsPage.jsx) | MFA-protected payment ledger and existing refund operations; no browser-side settlement. |
| [src/components/AdminSecurity.jsx](../src/components/AdminSecurity.jsx) | React admin security view; authorization and authoritative state remain on the server. |
| [src/components/AdminSignIn.jsx](../src/components/AdminSignIn.jsx) | React admin sign in view; authorization and authoritative state remain on the server. |
| [src/components/AmenityPicker.jsx](../src/components/AmenityPicker.jsx) | Select common amenities without typing; preserve optional custom and legacy values. |
| [src/components/AuthForm.jsx](../src/components/AuthForm.jsx) | React auth form view; authorization and authoritative state remain on the server. |
| [src/components/BoardingPass.jsx](../src/components/BoardingPass.jsx) | React boarding pass view; authorization and authoritative state remain on the server. |
| [src/components/BoatApprovalRequirements.jsx](../src/components/BoatApprovalRequirements.jsx) | Explains approval gates shared by initial review and suspended-boat reactivation. |
| [src/components/BoatArt.jsx](../src/components/BoatArt.jsx) | React boat art view; authorization and authoritative state remain on the server. |
| [src/components/BoatDetails.jsx](../src/components/BoatDetails.jsx) | Public reviewed listing details with honest missing-information and photo fallbacks. |
| [src/components/BoatPublicationStatus.jsx](../src/components/BoatPublicationStatus.jsx) | Private listing readiness feedback; authoritative eligibility remains on the server. |
| [src/components/BoatSubmissionChecklist.jsx](../src/components/BoatSubmissionChecklist.jsx) | Explains every submission blocker next to the action; the backend remains authoritative. |
| [src/components/BookingDialog.jsx](../src/components/BookingDialog.jsx) | React booking dialog view; authorization and authoritative state remain on the server. |
| [src/components/CancellationControls.jsx](../src/components/CancellationControls.jsx) | React cancellation controls view; authorization and authoritative state remain on the server. |
| [src/components/CustomerAccount.jsx](../src/components/CustomerAccount.jsx) | React customer account view; authorization and authoritative state remain on the server. |
| [src/components/DisplayPreferences.jsx](../src/components/DisplayPreferences.jsx) | Keyboard-accessible language and appearance controls shared by all main headers. |
| [src/components/DocumentMetadataForm.jsx](../src/components/DocumentMetadataForm.jsx) | Admin completion of owner-uploaded certificate details after a clean scan. |
| [src/components/DocumentReminders.jsx](../src/components/DocumentReminders.jsx) | React document reminders view; authorization and authoritative state remain on the server. |
| [src/components/DocumentRenewals.jsx](../src/components/DocumentRenewals.jsx) | React document renewals view; authorization and authoritative state remain on the server. |
| [src/components/EmailVerification.jsx](../src/components/EmailVerification.jsx) | Email proof UI keeps tokens in memory, requires the matching signed-in account and explicit confirmation. |
| [src/components/FleetPortal.jsx](../src/components/FleetPortal.jsx) | React fleet portal view; authorization and authoritative state remain on the server. |
| [src/components/HoldCountdown.jsx](../src/components/HoldCountdown.jsx) | Accessible countdown based on server hold duration; expiry never proves payment failure. |
| [src/components/ListingPhotoUpload.jsx](../src/components/ListingPhotoUpload.jsx) | Owner photo upload with explicit public-sharing consent, separate from legal documents. |
| [src/components/OperationsDashboard.jsx](../src/components/OperationsDashboard.jsx) | React operations dashboard view; authorization and authoritative state remain on the server. |
| [src/components/OwnerBookings.jsx](../src/components/OwnerBookings.jsx) | Approved owners see only the minimum booking information needed for their own vessels. |
| [src/components/OwnerIdentityVerification.jsx](../src/components/OwnerIdentityVerification.jsx) | Hosted identity verification: Aadhaar is entered only with the configured authorized provider. |
| [src/components/OwnerListingEditor.jsx](../src/components/OwnerListingEditor.jsx) | Owners propose presentation changes while the reviewed listing and existing trips remain active. |
| [src/components/OwnerPortal.jsx](../src/components/OwnerPortal.jsx) | One-account owner application gate; server capability checks remain authoritative. |
| [src/components/OwnerVerification.jsx](../src/components/OwnerVerification.jsx) | React owner verification view; authorization and authoritative state remain on the server. |
| [src/components/PaymentForm.jsx](../src/components/PaymentForm.jsx) | React payment form view; authorization and authoritative state remain on the server. |
| [src/components/PaymentRecovery.jsx](../src/components/PaymentRecovery.jsx) | Read-only payment recovery: checks the owned attempt without creating another charge. |
| [src/components/PublicInformation.jsx](../src/components/PublicInformation.jsx) | Central public policy and company information, using the live server policy and shared wording. |
| [src/components/QrCode.jsx](../src/components/QrCode.jsx) | React qr code view; authorization and authoritative state remain on the server. |
| [src/components/QuickBoatForm.jsx](../src/components/QuickBoatForm.jsx) | Minimal private boat draft form; operating details are completed before activation. |
| [src/components/RefundAdministration.jsx](../src/components/RefundAdministration.jsx) | React refund administration view; authorization and authoritative state remain on the server. |
| [src/components/RegistrationAssistance.jsx](../src/components/RegistrationAssistance.jsx) | Owner-requested assistance enables audited admin completion, never automatic activation. |
| [src/components/ResetPassword.jsx](../src/components/ResetPassword.jsx) | React reset password view; authorization and authoritative state remain on the server. |
| [src/components/ScanStatus.jsx](../src/components/ScanStatus.jsx) | Safety scan state uses text and symbols as well as theme-aware colors. |
| [src/components/SeatMap.jsx](../src/components/SeatMap.jsx) | React seat map view; authorization and authoritative state remain on the server. |
| [src/components/SiteHeader.jsx](../src/components/SiteHeader.jsx) | Shared sticky navigation with identical admin routes and accessible active-page states. |
| [src/components/SuspensionAssurance.jsx](../src/components/SuspensionAssurance.jsx) | Private owner undertaking submission and admin scan/manual-review workspace. |
| [src/components/TripSlotPicker.jsx](../src/components/TripSlotPicker.jsx) | Live daily-trip choices help guests find seats and consolidate demand without changing fares. |
| [src/components/TripSummary.jsx](../src/components/TripSummary.jsx) | React trip summary view; authorization and authoritative state remain on the server. |
| [src/components/UpcomingJourney.jsx](../src/components/UpcomingJourney.jsx) | Nearest owned journey shortcut with pier directions and current boarding-pass access. |
| [src/domain/boardingPass.js](../src/domain/boardingPass.js) | Public UI constants and presentation rules for boardingPass. |
| [src/domain/booking.js](../src/domain/booking.js) | Trip, boat, seat and price rules shared by this layer. |
| [src/domain/fleet.js](../src/domain/fleet.js) | Boat registration fields, document requirements and review checklist. |
| [src/domain/operations.js](../src/domain/operations.js) | Public UI constants and presentation rules for operations. |
| [src/domain/owner-maintenance.js](../src/domain/owner-maintenance.js) | Maintenance of reviewed boats is limited to photos and already-expired certificates. |
| [src/domain/refund-policy.js](../src/domain/refund-policy.js) | Public refund rules shared by checkout, policy pages and the server. Bump the version when wording or rules change. |
| [src/domain/schedule.js](../src/domain/schedule.js) | Three non-overlapping daily trips; retired schedules remain readable for existing bookings. |
| [src/domain/suspension-assurance.js](../src/domain/suspension-assurance.js) | Shared suspension assurance choices; uploaded documents remain private. |
| [src/hooks/useBackgroundRefresh.js](../src/hooks/useBackgroundRefresh.js) | Refreshes visible data periodically and on browser focus/reconnect. |
| [src/hooks/useCustomerSession.js](../src/hooks/useCustomerSession.js) | Loads the customer session and clears legacy personal-data caches. |
| [src/i18n/I18nProvider.jsx](../src/i18n/I18nProvider.jsx) | Provides English/Hindi language state and translated UI text. |
| [src/i18n/catalog.js](../src/i18n/catalog.js) | Feature message/condition catalog; no private provider settings are exposed. |
| [src/lib/api.js](../src/lib/api.js) | Same-origin browser API client with safe response handling and language selection. |
| [src/lib/directions.js](../src/lib/directions.js) | Builds opt-in map links containing a boarding pier only, never guest or booking details. |
| [src/lib/passExport.js](../src/lib/passExport.js) | Browser helper for pass export; keep private server settings out of this module. |
| [src/lib/qr.js](../src/lib/qr.js) | Browser helper for qr; keep private server settings out of this module. |
| [src/lib/razorpay.js](../src/lib/razorpay.js) | Browser hosted checkout; capture evidence and all merchant secrets remain on the server. |
| [src/lib/refundStatus.js](../src/lib/refundStatus.js) | Browser helper for refund status; keep private server settings out of this module. |
| [src/lib/resetLink.js](../src/lib/resetLink.js) | Browser helper for reset link; keep private server settings out of this module. |
| [src/lib/smsStatus.js](../src/lib/smsStatus.js) | Browser helper for sms status; keep private server settings out of this module. |
| [src/lib/storage.js](../src/lib/storage.js) | Reads only safe legacy browser preferences; customer records belong on the server. |
| [src/lib/upload.js](../src/lib/upload.js) | Bounded local file reading and upload requests; uncertain outcomes require refreshing boat details. |
| [src/main.jsx](../src/main.jsx) | Browser entry: mounts the React application and providers. |
| [src/styles.css](../src/styles.css) | Application layout, typography, responsive behavior and accessible visual states. |
| [src/theme/ThemeProvider.jsx](../src/theme/ThemeProvider.jsx) | Non-sensitive appearance preference with system and cross-tab synchronization. |

## tests

| File | Purpose |
| --- | --- |
| [tests/AdminDashboard.test.jsx](../tests/AdminDashboard.test.jsx) | Regression tests for admin dashboard behavior using isolated fixtures. |
| [tests/App.test.jsx](../tests/App.test.jsx) | Regression tests for app behavior using isolated fixtures. |
| [tests/adminActivity.test.jsx](../tests/adminActivity.test.jsx) | Admin work queues separate financial receipts from action queues and handle unavailable data. |
| [tests/adminActivityPage.test.jsx](../tests/adminActivityPage.test.jsx) | Admin activity routing, filters, pagination and access isolation. |
| [tests/adminBoatDocuments.test.jsx](../tests/adminBoatDocuments.test.jsx) | Manual review inventory exposes declared details while preserving quarantine access rules. |
| [tests/adminHealthPage.test.jsx](../tests/adminHealthPage.test.jsx) | Admin health routing, status visibility, filters and expiration of private views. |
| [tests/adminOwnerApplications.test.jsx](../tests/adminOwnerApplications.test.jsx) | Admin approval is separate from boat review and requires actual identity evidence. |
| [tests/adminOwnersPage.test.jsx](../tests/adminOwnersPage.test.jsx) | Dedicated owner page routing, authentication and complete-directory defaults. |
| [tests/adminPaymentsPage.test.jsx](../tests/adminPaymentsPage.test.jsx) | Payment directory routing, filtering and authenticated refund workspace tests. |
| [tests/adminSecurity.test.jsx](../tests/adminSecurity.test.jsx) | Regression tests for admin security behavior using isolated fixtures. |
| [tests/aftercare.test.jsx](../tests/aftercare.test.jsx) | Regression tests for aftercare behavior using isolated fixtures. |
| [tests/apiMock.js](../tests/apiMock.js) | Browser test apiMock support using synthetic data and fake API responses. |
| [tests/availability.test.jsx](../tests/availability.test.jsx) | Regression tests for availability behavior using isolated fixtures. |
| [tests/boatApprovalRequirements.test.js](../tests/boatApprovalRequirements.test.js) | Approval explanations preserve required review, expiry and quarantine gates. |
| [tests/booking.test.js](../tests/booking.test.js) | Regression tests for booking behavior using isolated fixtures. |
| [tests/checkoutExperience.test.jsx](../tests/checkoutExperience.test.jsx) | Checkout usability tests cover held seats, server-clock countdown and read-only recovery. |
| [tests/customerAccount.test.jsx](../tests/customerAccount.test.jsx) | Regression tests for customer account behavior using isolated fixtures. |
| [tests/emailVerification.test.jsx](../tests/emailVerification.test.jsx) | Email verification requires explicit account confirmation and does not consume a link on page load. |
| [tests/fleet.test.jsx](../tests/fleet.test.jsx) | Regression tests for fleet behavior using isolated fixtures. |
| [tests/hostedCheckout.test.jsx](../tests/hostedCheckout.test.jsx) | Hosted checkout dismissal recovers a server-confirmed booking without a second order. |
| [tests/i18n.test.jsx](../tests/i18n.test.jsx) | Regression tests for i18n behavior using isolated fixtures. |
| [tests/journeyHistory.test.jsx](../tests/journeyHistory.test.jsx) | Regression tests for journey history behavior using isolated fixtures. |
| [tests/onboarding.test.jsx](../tests/onboarding.test.jsx) | Low-friction private drafts, selectable amenities and assisted registration UX. |
| [tests/ownerAccess.test.jsx](../tests/ownerAccess.test.jsx) | Customer-to-owner application gates and role-aware navigation, without caching personal roles. |
| [tests/ownerListing.test.jsx](../tests/ownerListing.test.jsx) | Listing changes stay pending and photo publication requires a clean scan. |
| [tests/ownerVerification.test.jsx](../tests/ownerVerification.test.jsx) | Regression tests for owner verification behavior using isolated fixtures. |
| [tests/passwordReset.test.jsx](../tests/passwordReset.test.jsx) | Regression tests for password reset behavior using isolated fixtures. |
| [tests/privacy.test.jsx](../tests/privacy.test.jsx) | Regression tests for privacy behavior using isolated fixtures. |
| [tests/publicationStatus.test.jsx](../tests/publicationStatus.test.jsx) | Private catalogue diagnostics explain missing approval and scans without changing eligibility. |
| [tests/refundPolicy.test.jsx](../tests/refundPolicy.test.jsx) | Public policy consistency, bilingual information and explicit checkout consent. |
| [tests/setup.js](../tests/setup.js) | Browser test setup support using synthetic data and fake API responses. |
| [tests/siteHeader.test.jsx](../tests/siteHeader.test.jsx) | Shared navigation consistency, current-page semantics and sign-out interaction. |
| [tests/sms.test.jsx](../tests/sms.test.jsx) | Regression tests for sms behavior using isolated fixtures. |
| [tests/storage.test.js](../tests/storage.test.js) | Regression tests for storage behavior using isolated fixtures. |
| [tests/submissionChecklist.test.jsx](../tests/submissionChecklist.test.jsx) | Every disabled-submission condition is visible and uses the same readiness model. |
| [tests/suspensionAssurance.test.jsx](../tests/suspensionAssurance.test.jsx) | Owner assurance choices, required signed uploads and clean-file admin gates. |
| [tests/synchronization.test.jsx](../tests/synchronization.test.jsx) | Regression tests for synchronization behavior using isolated fixtures. |
| [tests/theme.test.jsx](../tests/theme.test.jsx) | Appearance preferences follow system changes, persist explicit choices and tolerate unavailable storage. |
| [tests/travelExperience.test.jsx](../tests/travelExperience.test.jsx) | Journey shortcuts, cancellation confirmation, listing privacy and keyboard access. |
| [tests/tripSchedule.test.jsx](../tests/tripSchedule.test.jsx) | Daily trip suggestions use live availability and never force a customer's choice. |
| [tests/uploads.test.jsx](../tests/uploads.test.jsx) | Bounded file reading, safe upload failures and explicit document readiness. |

<!-- prettier-ignore-end -->
