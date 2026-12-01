# Cancellation policy and booking acceptance

The home page includes About Us, vision, mission and the full current refund
policy. `/refund-policy` is a shareable page. Checkout displays the same clauses
inline and links to this page in a new tab so guests do not lose their booking.
Both languages and both themes are supported.

## Current commercial rules

`src/domain/refund-policy.js` is the canonical public wording and version. The
server publishes the active numerical policy through `/api/payments/config`.
The default is a full refund of the booking amount paid for eligible requests
submitted at least 24 hours before departure, subject to admin approval. The
existing optional `CANCELLATION_CUTOFF_HOURS=0` setting has its own policy version;
it changes both the published deadline and the checkout acceptance requirement.
Do not change it casually after launch.

A cancellation request pauses boarding until reviewed or withdrawn. It does not
itself cancel the booking or complete a refund. Actual refunds use the original
payment provider; bank completion times vary. Demo payments are simulated.
Payment capture without a booking and operator service failures are reviewed
separately; mandatory consumer rights are not waived.

## Acceptance evidence

The checkbox is unchecked initially and must be selected for payment. A change
of policy version or cutoff invalidates the selection. The API validates explicit
boolean acceptance, the active version and cutoff before a new reservation.
Direct API callers must send:

```json
{
  "policyAcceptance": {
    "accepted": true,
    "version": "full-refund-v2",
    "cutoffHours": 24
  }
}
```

The backend creates the account ID, acceptance time, language, policy snapshot
and canonical English text snapshot. It ignores client-supplied timestamps,
account IDs and policy terms. These fields are stored with the payment attempt
and copied unchanged into the confirmed booking. Idempotent retries retain the
original evidence. Customer/admin history responses expose only version, cutoff,
time and language, within the existing ownership and admin authorization rules.
No IP address, browser fingerprint or additional identity document is collected.

Historical bookings keep their saved rules. Historical in-flight payment attempts
without acceptance evidence are not falsely marked as accepted. A payment already
captured before deployment can still be reconciled. Do not backfill acceptance
for old bookings. Deploy backend and frontend together; older clients without
consent are rejected for new bookings.

## Changes and launch responsibilities

When changing the policy wording or rules, increment the version in the shared
module, update both languages and retain the previous version in source history.
Existing booking policy snapshots must remain unchanged. `full-refund-v2` and
`full-refund-departure-v2` became effective on 1 December 2026.

The About Us, vision and mission describe the platform without inventing company
registration details, licences or guarantees. Before commercial launch, the
operator must add its actual legal business name, address, support/grievance
contact and any required disclosures, and have the published policies reviewed
for the operating jurisdiction and payment-provider obligations. Consent records
support dispute handling; they do not guarantee immunity from legal claims or
replace consumer protections, retention controls or legal advice.

Run `npm test` and `npm run test:mongodb` when modifying consent, reservation,
payment confirmation or policy rules. Tests cover missing/stale/forged consent,
policy changes, bilingual rendering, retries and evidence consistency across
replicas and hosted-payment callbacks.

## Cancellation and refund emails

The existing Gmail SMTP outbox now sends distinct messages for each event:

1. On a valid cancellation request, the customer gets **Cancellation request
   received**. The admin at the server-configured `SMTP_ADMIN_TO` address gets
   **Cancellation request requires review**, including the supplied reason.
2. On admin approval, the customer and admin get **Cancellation confirmed**.
   The message explicitly separates ticket cancellation from money returned.
3. Refund progress or attention notices do not claim completion. Only a
   provider-confirmed processed refund triggers **Refund confirmed**, with amount,
   refund reference and bank reference when supplied by the provider. Bank credit
   time can still vary. The admin also receives the refund update.

Rejected and withdrawn requests have their own messages. Demo cancellations get
an additional **Demo refund recorded** email, explicitly stating no real money
was returned. The customer’s saved English/Hindi booking language is used.
Messages include booking reference, boat, trip date, time and seats, without
card numbers, credentials or private provider errors. HTML fields are escaped.

Notice jobs are inserted transactionally with each state change and have stable
booking/event/audience keys. Replayed requests, approval retries and provider
callbacks do not create fresh copies of the same event. The existing shared SMTP
worker, fenced leases and bounded retry rules still apply; SMTP acceptance is not
a guarantee of inbox delivery. Existing pending notices retain their stored text.

Sending requires the existing server-only SMTP configuration, an active worker
and the customer's verified email. No new email provider or client-side SMTP
credentials are needed. Admin cancellation/refund decisions and provider evidence
remain authoritative; an email cannot itself change a booking or refund status.
