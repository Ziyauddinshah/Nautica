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
