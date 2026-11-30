# Backend architecture

Nautica uses three runtime layers. HTTP handlers call business services, which
call repositories. MongoDB collection handles and query operators stay in the
repository tier. Provider calls remain in services and their injected adapters.

```mermaid
flowchart TD
  browser[React client] --> http[HTTP controllers]
  http --> services[Application and domain services]
  services --> repositories[Repositories and transaction adapter]
  repositories --> mongo[(Shared MongoDB replica set)]
  services --> providers[SMTP / TextBee / Razorpay / scanner]
  composition[Composition: index.js and runtime.js] -. wires dependencies .-> http
  composition -. wires dependencies .-> services
  composition -. wires dependencies .-> repositories
```

## Where code belongs

| Layer                   | Location                                                                                                                                        | Responsibility                                                                                                                                                             |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HTTP                    | `server/http/app.js`                                                                                                                            | Routes, request bodies, cookies, origin checks, authentication middleware, response status/headers and safe public errors.                                                 |
| Feature controllers     | `server/http/fleet-controller.js`, `verification-controller.js`                                                                                 | Translate authenticated requests to service calls; stream authorized files with private response headers.                                                                  |
| Application services    | `server/services/application.js`                                                                                                                | Account/session, booking/inventory and history workflows; payment recovery and boarding decisions.                                                                         |
| Feature services        | `server/services/fleet.js`, `admin-mfa.js`, `owner-verification.js`, `cancellations.js`, `refunds.js`, `document-reminders.js`, `operations.js` | Validation, ownership checks, state transitions, review rules, MFA, cancellation/refund policy and workflow orchestration.                                                 |
| Notification services   | `server/services/delivery-records.js`, `notices.js`, `email.js`, `sms.js`                                                                       | Recipient eligibility, verified-email requirements, notice freshness, formatting and delivery.                                                                             |
| Provider adapters       | Existing Razorpay/TextBee/SMTP/scanner modules                                                                                                  | Bounded calls to external services, with credentials restricted to the server.                                                                                             |
| Domain rules            | `server/domain/`, fleet/domain, security/totp and aftercare/policy                                                                              | Shared validation, calculations and projections. No database commands or HTTP response handling.                                                                           |
| Query repositories      | `server/repositories/queries/`                                                                                                                  | Named database operations, filters, projections, aggregations, conditional writes and audit persistence. Methods take explicit values and an optional transaction session. |
| Other repositories      | `server/repositories/mongo-outbox.js`, `mongo-sms.js`, `delivery-records.js`                                                                    | Atomic job leases/fences and record lookups. They do not call notification workflows.                                                                                      |
| Database infrastructure | `server/repositories/mongo-database.js`, `mongo-connection.js`                                                                                  | Connections, indexes, majority transactions, bounded retries and lifecycle.                                                                                                |
| Composition             | `server/index.js`, `server/runtime.js`                                                                                                          | Construct services, repositories, providers and workers; configure shutdown.                                                                                               |

A method such as `FleetRepository.uploadBoatDocumentsInsertOne` is the persistence
operation used by the fleet service's `upload` workflow. The service decides
whether the actor can upload and how the boat changes; the repository executes
that write. Query methods return records, counts or write results. Streamed
operations expose async iterables rather than a MongoDB cursor to services.

## Request flow

For a boat submission:

1. The fleet controller checks the route/body and receives the authenticated actor.
2. `BoatRegistry.submit` checks ownership, current revision, contact verification,
   required documents and the declaration.
3. Repository methods read/update the relevant records and append the audit entry
   using the same transaction context.
4. The service returns the private, allowlisted boat view; the controller sends it.

The controller never constructs a MongoDB filter. The repository never decides
whether a caller is an authorized owner/admin; the service performs that check
before invoking scoped database operations. Repository filters still bind owner
IDs and revisions where required for integrity and concurrency.

## Transactions and consistency

Services own workflow boundaries and invoke the injected unit of work via
`application.transaction(work)`. The callback receives an opaque session that is
passed through to every participating repository operation. Do not create an
independent repository transaction for each write in a workflow.

`MongoDatabase.transaction` retains the existing retry behavior: retry transient
transaction failures, and retry only COMMIT after an uncertain commit result.
Seat holds, seat reservations, booking/payment records, outbox jobs and audit
entries retain their previous atomicity. All replicas still use the same online
MongoDB database. This refactor requires no data migration or database reset.

External provider calls and file scans stay **outside** transaction callbacks.
A scan's result still binds to its original bytes and boat revision. Quarantined
files remain inaccessible until a clean scan; this architecture change adds no
approval or download bypass. MFA, email/mobile proof, idempotency, ownership,
expiry and privacy projections remain enforced in services.

## Dependency injection and extension

Production uses `openApplication()` and `createHttpApp({ application, ... })`.
The application passed to HTTP has no `c`, `db` or `client` accessors. Its internal
repositories receive the database adapter from the composition root.

`ApplicationService` accepts `{ repositories }` as its second constructor
argument. Override `accounts`, `access`, `fleet`, `verification`, `operations`,
`adminMfa`, `emailOtp`, `emailProof`, `cancellations`, `refunds`, `reminders`,
`notices`, `paymentAttempts` or `paymentRecords` with implementations of the
methods the corresponding workflow uses. Feature services accept the application
context and use these overrides. `DeliveryRecordsService` also accepts a
repository explicitly; email/SMS factories accept a `records` service.

Service tests can inject plain JavaScript fakes without starting MongoDB or an
HTTP server. A new database implementation must preserve scoped reads, write
result semantics and the transaction contract. Adding an adapter alone is not a
proof that its consistency guarantees match MongoDB: run concurrency, payments,
MFA, failover and recovery tests against that implementation.

For a new endpoint, add a controller mapping, put its decisions in a service and
add named repository methods for database access. Controllers must not receive a
raw connection. Repositories must not import controllers or business services.

## Existing imports and maintenance scripts

`server/app.js` remains a compatibility factory for older tests, including the
legacy SQLite regression adapter. Production imports `server/http/app.js`
directly. SQLite is still outside the production runtime; it is retained for
migration/recovery verification, with no online/offline fallback.

`server/repositories/mongo.js` is a small compatibility facade that extends the
application service and exposes explicit database access for trusted migration,
backup and maintenance scripts. `openRepository()` retains that interface. Do not
inject this maintenance facade into new HTTP handlers.

The old fleet/verification/operations `repository.js`, security workflow modules,
aftercare workflow modules and `mongo-payments.js`/`payment-records.js` paths are
compatibility exports. Their implementations live under `server/services/`.
Existing imports and saved data remain usable; new work should import the
canonical service/controller modules shown above. Legacy notification-store
constructors can still receive an application context so existing worker factories
resolve eligibility through `DeliveryRecordsService`; production passes the
adapter and delivery service explicitly.

## Checks

```sh
npm run architecture:check
npm test
npm run test:mongodb
npm run test:recovery
npm run build
npm run format:check
npm run docs:check
npm run security:check
```

The architecture check runs in CI. It checks runtime imports, common database
commands, MongoDB operators outside repositories and HTTP responses inside
services. It is a static guard for common violations, not a complete semantic or
security analysis. Behavioral tests remain necessary. Integration tests exercise
shared sessions, concurrent seats/payments, MFA, private file access, notices and
production service-only HTTP composition. Recovery tests restore an encrypted
backup into an isolated replica set. These checks do not contact live payment,
SMTP, TextBee or identity services.
