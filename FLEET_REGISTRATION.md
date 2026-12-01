# Boat registration — India / Varanasi

## Quick registration and admin assistance

Owners may now save a basic private draft without documents or contact proof,
then request help. Owners can also upload available files with certificate details
left for admin completion after scanning. Detailed fields, documents, contact verification and independent
review remain mandatory for activation. Admins may edit/upload for an owner only
after that owner requests assistance; contributors cannot approve their own work.
See [BOAT_ONBOARDING.md](BOAT_ONBOARDING.md) for the current workflow, dropdowns,
legacy completion and permission rules. This supersedes any older instruction
that required all verification or legal details before saving a basic draft.

Owners sign in at `/owner`, create a draft, enter the actual boat's details and upload private supporting documents. Administrators use `/admin/fleet` to register boats or review owner submissions. Existing customer accounts can submit a boat; submission does not grant an approved owner role or permission to sell trips.

Only approved boats appear in the customer catalogue. Draft, pending, rejected, suspended and expired-document boats cannot accept new bookings, including requests made directly to the API. The server validates document validity for the requested travel date and derives capacity, seats and fare from the registered record. Test/sample boats are never automatically registered or approved in the running application.

## Initial platform checklist

The initial review policy in `src/domain/fleet.js` covers:

- Boat registration and the issuing authority.
- Ownership or operator authorization.
- Passenger operation / local permission for the actual operating area.
- Survey / fitness, insurance and safety equipment inspection.
- Captain / operator qualifications.
- Numbered seat layout and evidence of certified passenger capacity.

The declared life-jacket count must cover all passengers plus the captain. The generated numbered seating diagram must match the uploaded layout and actual boat before approval. Passenger capacity is currently limited to 60; the captain has a separate position. Only Assi Ghat and Dashashwamedh Ghat are supported initially, with India time and INR pricing. Boat art is illustrative; it is not a verified photograph.

This is a conservative platform admission checklist, **not an exhaustive legal checklist or legal authorization**. Requirements vary with propulsion, vessel class, operating area and applicable state/local rules. Admins must confirm requirements and document authenticity with competent authorities, including the relevant Varanasi/local authorities, and record verified authority references in review notes. Do not fabricate expiry dates or upload unrelated certificates. Resolve applicability with the authority and configure the platform policy before admitting a class whose documents differ. Changing policy requires a code review, tests and rechecking existing approvals; do not silently relax live requirements.

Official starting references (reviewed 25 November 2026):

- [IWAI: Inland Vessels Act 2021 and Jalyan/Navic portal](https://www.iwai.gov.in/inland-vessel-act-2021-and-jalyan-navic-portal)
- [Ministry of Ports, Shipping and Waterways: Inland Vessels Act](https://shipmin.gov.in/en/content/inland-vessels-act-2021)
- [India Code: Inland Vessels Act 2021](https://www.indiacode.nic.in/bitstream/123456789/17048/1/aA2021-24.pdf)

These national sources do not establish an exhaustive Varanasi checklist, particularly for manually propelled boats. Obtain local verification before commercial launch.

## Review and operational controls

Initial uploads and boat-detail edits produce drafts. Replacements on approved boats are staged for independent renewal review; approved documents stay effective until that review. The submitting owner/admin declares authenticity and submits for review. An admin must check ownership, registration, seating/capacity, safety, insurance, permissions, captain qualifications and independence from ownership/conflicts, and supply review notes. An admin who created a boat cannot approve their own submission; another admin account is required. Admins should never approve boats in which they have an interest, even when they also have a separate customer account. Account separation cannot establish human independence; enforce that organizationally.

Every mutation uses a revision number and a majority-committed MongoDB transaction with audit history. Duplicate registration identities are rejected. Owners can only access their own records and document downloads; admin and customer cookies remain separate. Admins can inspect all submissions but may edit only their own drafts. They can reject with a reason or suspend approved boats immediately.

Upcoming confirmed bookings and active checkouts block owner changes to boat details. Document renewals can be staged without altering approved validity, capacity or fares; see AFTERCARE.md. Suspension blocks new sales but preserves existing tickets and payments; operations must contact affected guests and reconcile cancellation/refund obligations. A captured payment that cannot become a valid booking is flagged `refund_required`; it is **not automatically refunded**. Review payment attention in the admin dashboard and approve the refund through Refund administration; see AFTERCARE.md for provider confirmation and exceptional reconciliation.

New checkouts and confirmations fence the boat record inside the same transaction as inventory. A concurrent edit/suspension cannot commit against a stale approval. A completed booking can still be recovered by its original idempotency key after suspension. Existing bookings contain immutable public boat snapshots and remain visible in history, passes and payment records.

## Private document storage and scanning

PDF, PNG and JPEG files up to 5 MiB are signature/MIME validated and stored in
shared private MongoDB quarantine. Upload and submission do not need a running
scanner. Neither owners nor administrators can download quarantined originals.
Admin MFA sessions can request a server-side scan of stored bytes; only a clean
receipt releases the file. Boat approval and bookings require clean, valid
current documents in every environment. Cover photos must also pass scanning
before preview/publication. Failed scanning cannot be replaced by an admin checkbox.

Use a private maintained ClamAV service (`CLAMAV_HOST` / `CLAMAV_PORT`) for admin
safety checks. No Docker Desktop is required. Scanning is outside transactions;
results are bound to the stored bytes and boat revision, and updates/audit are
transactional. Existing unscanned files stay blocked until scanned. Renewals keep
approved documents active while replacement files are quarantined. Read
[UPLOAD_TROUBLESHOOTING.md](UPLOAD_TROUBLESHOOTING.md) for setup and workflow.

## Upgrade existing installations

Deploy the web branch, run `npm ci`, `npm test` and `npm run build`, then start normally. Startup creates fleet indexes alongside the existing schema. No `db:init`, deletion or repeat SQLite migration is needed for an initialized database. All servers must run the updated version before accepting fleet bookings; older server versions lack approval enforcement.

Register each real boat and obtain admin review. Existing sample IDs such as `b1` will no longer be sold; historical bookings stay intact. Do not map a historical sample ID onto an unrelated real boat. Reconcile any upcoming legacy bookings with their passengers and the actual operator. If an admin registers boats, create a separate reviewer using `npm run admin:create` as described in local setup.

Owner verification is now mandatory: see [OWNER_VERIFICATION.md](OWNER_VERIFICATION.md). Admins must register boats against a verified owner email. Legacy ownerless admin boats require an explicit owner link and fresh independent review. Missing/expired owner verification blocks new sales while preserving history.

Reviewed public listings now support real cover photos, accessibility/safety notes
and optional Hindi content. Photos are separate from private legal documents and
need a clean scan and independent listing review. See
[JOURNEY_LISTING_ACCESSIBILITY.md](JOURNEY_LISTING_ACCESSIBILITY.md).

Upload errors and inactive submission controls now include specific safe feedback
and a required-document checklist. Public photos need clean scanning even in
local development. See [UPLOAD_TROUBLESHOOTING.md](UPLOAD_TROUBLESHOOTING.md)
for private scanner setup and the no-file `scanner:verify` readiness check.

## Admin document inventory

The authenticated admin fleet view includes **All boat documents**. It lists every
required category, including missing documents, with current and pending renewal
files separated for comparison. Admins can inspect the declared number, issuer,
issue/expiry dates, file type/size, scan status and last scan time. These details
remain visible while the file is quarantined. They are owner-supplied claims;
admins must independently verify them.

**Download for manual review** appears only after a clean scan. Quarantined,
rejected and legacy unscanned originals remain inaccessible to both admins and
owners; the server also enforces this rule. Scan controls stay available in the
file safety section so checks can be run later. Manual review does not mark a
file clean, replace scanning, or bypass independent approval requirements. Only
current/replacement files are shown here; superseded private blobs are not added
to the review inventory.

## Manual review after scanning and approval emails

A clean scan has a green **Clean** badge with a check mark. Quarantined files show
**Awaiting scan**; rejected files show **Rejected**. Text and symbols distinguish
states in addition to color, including in dark mode. A scan alone does not approve
a boat or establish document authenticity.

Admins can use **Review documents manually** to jump to and focus the complete
document inventory. Each clean file has a **Review document manually** download
button. Unscanned/rejected files remain unavailable. Inspect the documents, check
each authority-verification item and enter review notes before approving.

Successful boat approval atomically queues an owner email and an admin email in
the shared outbox. No SMS is added for this event. Workers deliver using the
existing Gmail SMTP configuration; `SMTP_ENABLED=true`, valid SMTP credentials
and `SMTP_ADMIN_TO` are required for delivery. A queued message is not proof of
successful delivery. The boat's notification list shows approval delivery state;
existing worker leases, stable Message-IDs and retry handling apply. Concurrent
or repeated approval requests do not create another job for the same approval.
An uncertain provider acceptance can still cause email duplication on retry;
SMTP does not offer an exactly-once delivery guarantee.

Approval notices contain the boat reference/name, approval status and time. They
do not attach private documents or include document numbers or review notes.
Owner delivery remains bound to a verified account email. Jobs are suppressed
if the boat is suspended, ownership changes or a newer approval replaces the
queued event before sending. Approval and the two jobs roll back together if
queue persistence fails. Automated tests use synthetic messages/fake SMTP; no
live email is sent by the tests.
