# Quick and assisted boat registration

Admin-approved owner accounts can save private boat drafts before collecting
boat documents. Legacy operators may retain the earlier contact-verification
timing. New customers must first complete the separate owner application,
identity/contact checks and admin approval described in [OWNER_ACCESS.md](OWNER_ACCESS.md). This separates registration from activation; it does not
allow incomplete boats to accept bookings.

## Owner flow

1. Open **Register a boat → Add boat**. Enter a name, select a boat type and
   boarding pier, and declare passenger capacity. The registered account supplies
   owner contact details. Amenities and a later photo upload are optional.
2. Select **Save basic registration**. The draft is stored in shared MongoDB and
   can be reopened from another device after sign-in. No document is required.
3. Use **Request admin assistance** with a reason and optional note. The portal
   shows **Verification pending — our team will help you activate your boat**.
   Owners may still upload available files, return later, or choose **Complete
   detailed information myself**.

The longer activation checklist is initially collapsed for basic drafts. Contact
verification also has a collapsible section; it is required before submission
and activation, not before saving basic details. A help request is not an
appointment reservation: staff arrange contact/inspection manually.

## Admin flow

Use **Admin → Fleet → Registration queue → Needs assistance**. Open a request to
see the owner's contact details, reason and available records. Contact details
are owner-provided and must be verified before activation. Detailed contact data
is returned only to authenticated admins while assistance is requested.

The owner's request authorizes admins to complete details and upload documents
on behalf of that owner. It does not authorize changing an existing legal
registration identity or transferring ownership. Without a request, existing
submitter-only edit/upload permissions remain in force. Pending submissions must
be withdrawn before editing, and upcoming-booking/checkout edit restrictions
remain enforced.

Complete the operator/legal registration details, actual capacity, price,
boarding/public description, life-jacket count and captain declaration. The
numbered seating diagram is generated from declared capacity; the reviewing
admin must confirm it against the real boat and capacity evidence. Store and
scan the applicable documents, then submit for independent review.

Every admin who changes assisted details, uploads a document/photo or submits
on behalf of the owner is recorded in `assistedBy` and audited. A contributing
admin cannot approve or reject that same submission. A different admin must
complete the authority checklist and notes. Approval completes the assistance
request and removes it from the assistance queue. Assistance does not grant an
unrelated admin ongoing edit rights after activation.

## Upload now, let the admin enter certificate details

For basic or owner-assisted drafts, an owner only chooses a document category
and uploads the available PDF/image. Certificate number, issuer and dates may be
left for the team. These files carry `metadataPending=true`; unknown dates are
stored as unknown, never fabricated. Expired or missing information is not
silently treated as valid.

The admin scans the file and uses **Review document manually** to inspect it.
**Complete document details** then records the actual certificate number, issuer
and issue/expiry dates. Completing details requires admin authority, the owner's
assistance request (or the original admin submitter), a clean scan and a current
boat revision. The action is audited and makes that admin a contributor who
cannot approve their own work. Original bytes and the scan receipt do not change.

Even non-expiring documents block activation while metadata is pending. Owners
cannot clear that flag themselves, and metadata deferral cannot be used on an
approved boat's renewal. Complete details and independent review are still
required before paid trips.

## Documents and activation

This release does not waive documents or claim that the eight existing Nautica
categories are eight separate legal requirements. The current activation
checklist remains enforced until applicability and alternatives are confirmed
with the competent local authority. Staff help assemble the required evidence;
owners do not have to supply everything to save a draft or request help.

Missing/expired documents, incomplete detailed operating fields, unverified
email/mobile, unclean files and missing independent approval still block paid
bookings and public listing. A basic draft is never bookable, even if a legacy
record has accidentally been marked approved. Uploaded files stay in private
quarantine and must pass scanning before opening for manual review.

Existing complete registrations keep their workflow. A basic draft has an
internal unique draft identity; the first completed legal identity is checked
against the existing unique registration index and is subsequently immutable.
Legacy ownerless records with incomplete details return to the basic stage when
an authorized admin links the owner, so those details can be completed safely.
No database reset or migration command is needed.

## Dropdowns and suggestions

**Amenities** offers a dropdown of common options and removable selections. An
optional custom entry supports uncommon amenities and preserves existing values.
Choose only what is actually available; a preset is not a verified certification.
The server still validates the list and limits it to 12 entries.

Detailed forms offer selectable suggestions for descriptions, boarding,
accessibility and safety instructions. Text remains editable. Previously used
issuer names from the same boat are suggested in the document issuer field;
Nautica does not invent an issuing authority. Boat type, pier, propulsion,
document category and assistance reasons remain constrained selections. English
and Hindi labels are available throughout.

## Persistence, permissions and notifications

Draft fields, assistance requests, contributor IDs, audit history and notification
jobs are server records shared by all replicas. Owners can access only their own
boats. Contributor identities are not included in owner/public DTOs; contact
information and documents are never added to the public catalogue.

Assistance requests queue one owner and one admin email through the existing
SMTP outbox. Owner delivery waits for verified email; SMTP configuration is
required for actual delivery. Repeated requests do not create another job while
a request is already active. Outdated request notices are suppressed after
assistance completes or ownership changes. Approval notifications retain the
existing durable owner/admin delivery workflow.

Regression tests cover private quick drafts, cross-server persistence, assistance
permissions, verified activation, independent review, legal identity conflicts,
legacy completion, stale notices and preset/custom amenities. Tests do not send
live email or arrange real inspections.

## Assisted draft: missing submit or approve actions

An assistance request is not a review submission. A quick registration stays
`registrationStage: basic` until its full details are explicitly saved.

The admin fleet screen now shows the review workflow and jump links on drafts.
**Submit for admin review** stays visible for an authorized submitter even on a
basic draft, with its blocking reason beside the checklist. To proceed:

1. As the assisting admin, open the boat and complete the full registration form.
   Select **Save complete registration details**. This advances the stage to
   `complete`; uploading documents or a photo alone does not do that.
2. Complete document metadata and validity checks, accept the authorization
   declaration, then select **Submit for admin review**. The boat becomes Pending.
3. Sign in as an independent admin, refresh/select the Pending boat, complete the
   authority-verification checklist and notes, then select **Approve vessel**.

Approval controls are unavailable on a Draft. Any admin who edited or submitted
this boat is excluded from approving it. The independent reviewer should avoid
editing the draft if they intend to approve it. Backend checks enforce the same
sequence and do not accept a still-basic registration for submission. Contact
proof, current documents, required clean scans and manual verification still apply.

### Disabled submission: exact reasons

The submission action now uses one readiness model for both its disabled state
and the adjacent **Submission is blocked by** list. All blockers are shown at
once, with links to the full-registration form, contact verification, declaration
or document review. Missing files, deferred certificate metadata and expiry
problems are named separately. Metadata blockers explain that an admin must scan
the file and then save its real certificate number, issuer and dates.

The assisting-admin declaration now confirms the owner's authorization and the
authenticity of the saved information for independent review; it does not require
the assisting admin to claim to operate the boat personally. Saving changes clears
the declaration. Accept it after the final edit/upload, not before editing.

Use **Reload saved details and checks** after another person updates contact proof
or documents. Reloading replaces unsaved form edits and clears the declaration.
The backend still checks authorization, valid documents and contact proof; these
messages do not bypass any submission or independent-approval requirement.

## Admin fleet lifecycle controls

Open a boat in the admin fleet portal and expand **Suspend or delete boat**.
Admins can suspend drafts, pending, rejected or approved vessels with a reason.
Suspension stops new bookings without cancelling existing reservations. It does
not waive document checks or independent approval requirements.

**Delete boat (archive)** requires a reason and the exact boat ID. Confirmed
journeys today or later, live checkout holds, requested cancellations and unresolved
refunds block archival. Archived vessels remain visible to admins with their
history; owners cannot access them and customers cannot book them. Document-expiry
reminders stop for archived boats. This is record retention, not physical deletion.
A suspension or archival action is audited with the acting admin and reason.

### Reactivating a suspended boat

Select the suspended boat and use **Authority verification**. An independent
admin must complete every check and enter a resolution reason, then choose
**Approve and reactivate boat**. Documents must still be current and scan clean,
and the owner must have active, verified access. Reactivation records a fresh
approval audit and queues approval emails. Renew expired documents or resolve
owner deactivation first. Archived boats cannot be reactivated through approval.

### Disabled approval or reactivation button

The Authority verification form displays **Approval is blocked by** with each exact
outstanding requirement: unchecked review acknowledgements, review notes shorter
than 10 characters, incomplete registration details, missing metadata/documents,
expired certificates or unfinished/failed safety scans. Every approval/reactivation
requires a fresh review by an eligible admin; previous approval checks are not
silently reused. Once the listed blockers are resolved, the button becomes enabled.

Scanning the same stored file preserves the reviewing admin's notes and checkboxes.
Uploading/replacing files, changing details or selecting another boat requires a
fresh review. Expired current certificates must be replaced and approved through
the document-renewal workflow before reactivation; merely uploading replacements
does not publish them or reactivate the boat. Server-side verification, independent
review, owner access and document checks remain authoritative.

## Suspension assurance and signed undertaking

A suspended boat has a dedicated **Suspension assurance and signed undertaking**
section on the owner's boat page. It is separate from the certificate-renewal area.
Five dropdowns each provide five choices:

| Field              | Five choices                                                                                     |
| ------------------ | ------------------------------------------------------------------------------------------------ |
| Issue acknowledged | Safety/equipment; staff/customer complaint; documents/permits; trip operations; other            |
| Corrective action  | Repair/replacement; training/discipline; renewal/correction; procedure change; combined actions  |
| Completion         | Completed and checked; completed awaiting review; in progress; scheduled; not started            |
| Prevention         | Safety checklist; supervision/briefings; maintenance/inspections; expiry tracking; combined plan |
| Evidence           | Repair/service record; training/action record; renewed permit; inspection/photos; other          |

Owners must select a choice in each field, finish the corrective action, explain the
work/prevention plan in 30–3000 characters, upload a **signed undertaking**, and
accept the declaration. In-progress/scheduled/not-started work cannot be submitted
as completed. Include the boat ID, suspension reason, corrective actions, date,
owner name and signature in the undertaking. An optional second upload accepts
supporting evidence. PDF, PNG and JPEG are accepted; combined size is at most 5 MB.
Upload renewed mandatory certificates separately through document renewals.

Files are quarantined in private MongoDB document storage. They are unavailable to
open/download until an admin scans them clean. An admin reviews the signed document,
evidence and complaint resolution, records review notes and checks the manual-review
confirmation before choosing **Approve assurance only**. Rejection requires a reason
and the owner can submit corrected material. Pending assurances appear in the admin
fleet review queue, including unresolved suspensions undergoing registration repairs.

Assurance approval does **not** reactivate the vessel. Reactivation also requires
current clean certificates, an eligible independent reviewer, active verified owner
access, the normal review checklist and notes. The server enforces the assurance
requirement even if registration work changes the boat to draft/pending. Each new
suspension gets a new identity and clears assurance approval; previous assurance approvals
cannot be reused. Replacements/resubmissions invalidate the current assurance review.
Only owners can submit; only admins can scan or decide. Revision checks prevent a
stale scan/review from approving a changed submission.

Submission versions, private files, review history and existing audit events are
retained when the current submission changes or a new suspension begins. Historical
versions are retained privately, not published as public download links. Malware
scanning does not verify the signature or the truth of the declaration; manual admin
review remains necessary. Review the final undertaking/policy wording for your
commercial operation before treating it as a legal agreement.

Startup creates the `boat_assurances` index without resetting existing records.
Deploy the same version to every replica before allowing new suspension/reactivation
work. Existing suspended boats also need a current undertaking. If the owner's
entire owner account is deactivated, resolve that access decision through Owner
operations first; boat assurance does not override owner-account restrictions.
