# Admin-controlled boat-owner approval

A customer keeps one account and can apply for owner privileges from `/owner`.
Owner approval is separate from boat approval: approving the person permits boat
registration, but every vessel still needs its own document and operating review.
Customer booking/history access is not removed by an owner rejection/suspension.

## Application and verification

New applicants provide business/operator name, operating city, years of experience
and the responsibilities acknowledgement. The legal identity name is the existing
account name and must match the trusted identity result. No full Aadhaar number,
Aadhaar image or Aadhaar document is collected in this application form. Direct
Aadhaar-number fields are rejected rather than stored. Do not put identity numbers
in free-text business fields.

After submission the status is Pending. Applicants can verify email, mobile and
identity, but cannot create/manage boats or view passenger records until approved.
The hosted identity workflow uses the existing authorized identity bridge. Users
enter Aadhaar information only on the provider's page; Nautica stores its bound
verification result, not a full Aadhaar number. Consent and account/request binding
are checked server-side. A verified account name must match the provider result.

### Required production dependency

Configure a real authorized verification provider through the existing server-only
bridge contract in [OWNER_VERIFICATION.md](OWNER_VERIFICATION.md). Its private
settings are `IDENTITY_BRIDGE_URL`, `IDENTITY_BRIDGE_KEY` and
`IDENTITY_CHECKOUT_ORIGIN`; the bridge validates responses from the authorized
service. These are not generic UIDAI endpoints and a made-up endpoint or key must
not be used. Provider credentials stay outside the browser and source control.

Without the provider, the UI says verification is unavailable and new owner
approvals remain blocked. SMS/email OTP only prove contact ownership and do not
claim to verify Aadhaar. Prior contact-only skipping applies to legacy access,
not to new `owner-v2` applications.

## Admin decisions

Sign in with admin MFA, then open **Boat owner operations** on `/admin`.
Filter Pending, Approved, Rejected, Suspended or All, select an application and
enter a decision reason (10–1000 characters).

- **Approve owner:** requires current verified email, mobile and identity, plus
  explicit confirmation of manual application review. A manual checkbox cannot
  substitute for signed/server-confirmed identity evidence.
- **Reject owner application:** returns the reason to the applicant, who can
  correct the details and resubmit. Pending applicants have no operating access.
- **Suspend owner access:** blocks registration/maintenance, passenger-booking
  access, public listings and new sales for that owner. The person cannot undo it
  by submitting another application. They may update verification evidence so an
  admin can later restore access through approval.

Owner approval does not approve a boat, bypass scanning, change seats or trigger
cancellation/refund. Existing tickets/history remain recorded; admins must manage
affected journeys through the existing operational/cancellation/refund workflows.
Approved owners can still submit only photos and expired-certificate replacements
for already-reviewed boats, as described in [OWNER_LISTING_UPDATES.md](OWNER_LISTING_UPDATES.md).

## Security and consistency

`OwnerAccess` owns role decisions; `OwnerAccessRepository` owns persistence. The
customer status and application endpoints remain `/api/owner/application`.
Admin-only routes are `GET /api/admin/owner-applications` and
`POST /api/admin/owner-applications/:userId/review`. They use existing admin MFA
sessions, same-origin protections, throttling and server-owned user IDs/actor names.
The request payload cannot grant a role or mark identity as verified.

The application has a revision counter and each admin decision is recorded in
`owner_application_audit`, including the actor, time, reason and verification
acknowledgement. Stale decisions fail instead of overwriting a newer review.
Application and audit writes share a majority transaction. Checkout writes a
shared account fence so concurrent suspension and reservation work serialize
across replicas. Public catalogues and private owner APIs recheck permissions.
New approved owners also need current identity proof to accept new sales.

Admin responses include application/contact information needed for review and
verification booleans, excluding raw identity numbers, credentials and provider
payloads. Owners receive only their own status/reason/profile. Roles and passenger
records are not cached in browser local storage. Owner booking responses remain
restricted to approved boats currently owned by the account.

## Existing data and rollout

Pre-existing applications without an explicit decision retain legacy behavior:
accounts with existing boats keep draft access and approved boats retain their
existing owner access. This avoids inventing Aadhaar proof or retroactively
locking all operators. New applications use `owner-v2` and require explicit admin
approval. An admin can explicitly suspend a legacy owner's access as well.
Once a decision exists, it takes precedence over any approved boat; a user cannot
recover permissions by pointing to an old approved boat.

No database reset is required. Startup creates the supporting application/audit
indexes in the existing MongoDB database. Deploy the updated backend/frontend on
**all replicas together**; older server code does not enforce the new decision
override. Existing password/session handling and separate boat approvals remain
unchanged. Keep actual provider credentials private and test its hosted flow on
staging before accepting real applications.

## Admin suspension and deletion

Admins open `/admin/owners` (**Boat owner operations**) to suspend owner access or choose
**Delete owner access (archive)**. The list includes existing boat owners as well
as new applicants. Use the status filter or **all** to locate them.

Suspension immediately stops new sales and owner operations across app replicas;
existing customer journeys and financial records remain available to admins.
An admin can subsequently approve a suspended owner after the normal evidence
checks. Deletion requires a reason and the exact owner ID, archives every owned
boat in the same transaction, and prevents self-reapplication. It does not delete
the person's customer login or customer booking/payment history. Archived owners
cannot be reapproved through the normal application review action.

Archival is blocked by confirmed journeys dated today or later (India time),
unexpired checkout holds, requested cancellations, or unresolved refunds. Resolve
these through the booking/cancellation/refund workflows first. Even when archival
is allowed, records and audit trails are retained rather than physically erased.
Deploy the same version to every replica so every server enforces these rules.

Admins can use **Deactivate owner access** for misconduct or operational issues.
This is reversible suspension of owner privileges, not deletion of the customer's
login. Enter a reason of at least 10 characters. Filter by **suspended**, review
the evidence, enter a resolution reason and select **Activate owner access**.
Activation requires current email/mobile/identity evidence and the review checkbox;
a checkbox alone cannot replace verification. Separately suspended boats stay
suspended until their own reapproval. Archived owners cannot use this flow.
