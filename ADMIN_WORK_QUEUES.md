# Admin work queues

Open `/admin` and sign in with the existing admin MFA flow. Four labeled cards
separate the work, with counts from the shared MongoDB database:

- **New bookings:** bookings created in the last 24 hours, newest first. This is
  a rolling creation-time window, not an unread acknowledgement or trip date.
- **Refund requests:** cancellation requests awaiting an admin decision, plus
  captured payments without bookings that need refund approval. The booking
  table is restricted to requested cancellations. Refund administration and
  payment-attention actions appear only in this section.
- **Fleet approval requests:** submitted boats with `pending` status and reviewed boats with pending photos
  or document replacements. Open
  **Review boat** to go directly to its existing document/approval screen.
  Drafts, rejected boats and assistance requests remain in the full fleet portal.
- **Payments received:** durable INR receipt records for real payments, including
  receipts now in refund processing or refunded. Demo, unfinished and failed
  payments are excluded. Amounts are gross receipts, not net revenue. Refund
  status remains visible. Older installations must backfill their historical
  payment records using the existing payment backfill procedure.

Account-security settings are collapsible so the daily work queues stay prominent.

**All bookings** returns to the complete booking table. Selecting a queue clears
previous booking filters and the selected passenger detail. Fleet and payment
lists use server pagination (50 records per page); card totals count all records,
not just the visible page. Refresh and the existing background-refresh mechanism
update the queues. Unavailable counts show a dash and retry action, never a false
zero. Personal records and queue counts are not stored in browser local storage.
English/Hindi labels and the shared light/dark theme apply throughout.

## Backend boundaries

The HTTP routes `/api/admin/activity` and `/api/admin/payments` require the existing
authenticated admin session. Customer sessions receive 401. The application
service owns response allowlists, and the account query repository owns counts,
filters and receipt queries. MongoDB snapshot transactions keep each response
consistent; commands within a session run sequentially. Fleet filtering reuses
`/api/admin/fleet?status=pending` and its existing authorization rules. Deep links
never bypass admin authentication, scan requirements or independent approval.

The receipt API excludes stored user IDs, payloads, credentials and internal
provider details. New receipt statuses or payment methods must be added to the
explicit received-payment filter deliberately; do not count order creation as
money received. Receipt and refund processing rules are otherwise unchanged.

Regression checks cover access control, queue switching, payment/demo separation,
whole-database counts, pagination beyond 50 receipts, fleet status filtering and
cross-replica consistency.

## Boat owner operations

The `/admin` header links to the dedicated **Boat owner operations** page at
`/admin/owners`. The page opens with **All boat owners** selected and displays the
complete directory through server pagination (50 owners per page). Admin MFA is
required before any owner records load; sign-out removes the private directory.
It combines registration review with ongoing owner access management:

| Filter                        | Available work                                                                                 |
| ----------------------------- | ---------------------------------------------------------------------------------------------- |
| Pending registration requests | Review evidence, approve or reject applications; deactivate or archive when appropriate.       |
| Approved / active             | Review the owner, deactivate access for misconduct, or archive after obligations are resolved. |
| Suspended / deactivated       | Review the suspension reason and current evidence, then activate access or archive.            |
| Rejected                      | Review the reason and reconsider approval after evidence is corrected.                         |
| Deleted / archived            | Inspect retained owner records; activation remains blocked.                                    |
| Legacy owner registrations    | Review existing owners whose registration predates explicit application decisions.             |
| All boat owners               | Browse all registered owner profiles.                                                          |

Each filter uses the server's complete result count and 50-record pagination.
Selecting a different status clears the selected owner and unfinished decision.
Open **Review owner application** to see the owner ID, verification state and last
decision reason. Changes require a reason; approval/activation additionally requires
current verification evidence and admin acknowledgement. Archival requires the
exact owner ID and is blocked by unresolved operational/financial obligations.
Success messages confirm the completed action. All existing authorization, revision
checks, audits and retention rules apply. Deactivation means suspension of owner
privileges; customer accounts and history remain intact. Owner access and vessel
approval remain separate workflows.

## Fleet operations

Open the dedicated `/admin/fleet` page from **Fleet operations** in admin navigation.
It defaults to **All boats**, including archived records for authorized admin review.
Filter by draft registration, pending fleet review, approved/active, suspended,
rejected or deleted/archived status. **Pending fleet reviews** includes both initial
submissions and staged photo/document updates, matching the dashboard review queue.
The assistance selector can narrow any status filter; conflicting filters show no
matches rather than silently switching status. Counts and pagination use all matching
MongoDB records, not only the current 50-record page.

Select a boat for its existing registration workflow, private documents and scans,
manual review, independent approval, suspension, reactivation or archival controls.
Owner and boat approvals remain separate. Status changes refresh directory membership
and totals without discarding the selected boat. Changing filters clears the previous
selection. Archived boats remain unavailable to owners and cannot be reactivated by
approval. Customer booking/payment history, scan gates, admin MFA, revision checks,
independent review and audit requirements remain enforced.

## Payment operations

Open `/admin/payments` from admin navigation. Admin MFA is required before records
load; sign-out and expired sessions remove private records. The page provides:

- **All payment records:** all persisted payment attempts and booking payment records.
- **Payments received:** the existing real INR receipt filter; demo and unfinished
  attempts remain excluded. These are gross receipts, not net revenue.
- **Pending payments:** pending/authorized records and unexpired checkout attempts.
- **Failed / expired payments:** failed/cancelled records and expired checkout holds.
  Expiry is a display classification; viewing records never rewrites payment state.
- **Provider failure events:** the separate durable `payment_failures` event history.
  These events are not additional payments or receipts and must not be added to
  payment totals. A subsequent attempt can succeed after an earlier failure.
- **Uncertain payments:** unknown order creation or records needing manual review.
  This page does not blindly retry charges or mark them paid.
- **Refund-related payments:** payment records in refund-required, attention,
  pending, failed or refunded states.
- **Demo payments:** simulation records, clearly separate from real receipts.
- **Refund operations:** the existing refund history, provider reconciliation,
  reviewed retries, bank-reference refresh, financial audit and approval of refunds
  for unbooked captured payments. The existing attention feed shows up to 100 items;
  processing them and refreshing exposes the next items. Refund history and both
  payment/event ledgers use server pagination with 50 records per page.

Booking cancellation eligibility and approval remain in Booking administration.
Approved refund processing is available on the payment page. All existing reason,
provider-evidence, idempotency and audit requirements remain in force. No UI action
can directly mark a charge paid or a refund processed. Background refresh preserves
unfinished refund review notes. English/Hindi and the shared theme are supported.

`GET /api/admin/payment-records` and `GET /api/admin/payment-failures` are admin-only
read models with explicit response fields. They exclude user IDs, checkout payloads,
provider credentials and card secrets. `/api/admin/payments` retains its original
received-only meaning for dashboard compatibility. Filter totals are counts of
records, not monetary sums or unique transactions across collections.

## Service health

Open `/admin/health` from **Service health** in admin navigation. The admin-only
`GET /api/admin/service-health` API returns fixed service names, safe statuses,
check evidence, timestamps, incident counts and pseudonymous replica identifiers.
It does not return settings, addresses, secrets, raw exceptions or customer records.

- **Healthy:** a bounded read-only probe succeeded, a recent worker run completed,
  or recent provider activity succeeded. Read the evidence column for the distinction.
- **Ready:** configuration is present; this is not a full workflow test.
- **Degraded / unavailable:** a probe failed, a worker failed, or relevant operational
  incidents require review. Another active replica's recent provider failure can
  degrade the aggregate even when this replica's live connectivity check passes.
- **Not configured / disabled:** the required configuration is incomplete or the
  integration is intentionally switched off.
- **Not checked:** no sufficiently recent operational evidence is available.
- **Stale:** a replica heartbeat or recorded evidence is too old to establish health.

MongoDB schema/monitoring reads establish database dependency readiness for sessions,
seat inventory, registry, ledger, document quarantine and outbox components; they do
not simulate registration, booking, cancellation or successful message delivery.
Outbox and ledger incidents can degrade these dependency results. SMTP verification
checks the transport without sending email. TextBee reads the configured gateway
device; it does not send SMS or prove delivery to a handset. ClamAV receives PING
only, not customer files. Razorpay and identity verification use recent operational
results; no synthetic payment, refund or identity session is created. Operational
webhook health comes from real alert delivery. Worker evidence covers monitoring,
refund processing and enabled document-expiry reminders. MFA and OTP rows show
configuration readiness only. Backup restoration stays **Not checked** here: use
the existing isolated restoration-test procedure; opening the dashboard never
restores a database or certifies recovery.

Checks coalesce per application replica and are cached for up to 60 seconds.
Provider checks have a five-second dashboard deadline; the ClamAV socket closes
within 3.5 seconds. SMTP retains its existing bounded transport timeouts. Monitoring
reads have two-second database deadlines. Query results are bounded to 1,000 active
replicas and 1,000 recent provider observations. Provider activity older than 15
minutes is not treated as current success; monitor heartbeats expire after five
minutes. The page supports filtering, automatic refresh, English/Hindi and both themes.

Configuration readiness and direct probes describe the replica serving the request;
shared monitoring evidence adds visibility of other replicas. These checks run when
admins access the page; existing operational monitoring continues independently.
An application dashboard cannot remain reachable during a total app/network outage,
and database-backed admin authentication can fail during a database outage. Keep
external uptime monitoring on `/api/health` and the existing independent alert path.
The public health endpoint does not expose this detailed admin view.

## Activity log

Open `/admin/activity` for the centralized business and request audit viewer,
including registrations, access decisions, bookings, payments, refunds, notifications,
security, incidents and admin report reads. See [ACTIVITY_LOG.md](ACTIVITY_LOG.md)
for coverage, response-versus-commit semantics, privacy, retention and extension.
