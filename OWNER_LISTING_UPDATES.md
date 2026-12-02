# Owner maintenance: photos and expired certificates only

After registration has been reviewed, a boat owner can submit a boat photo and
replace expired documents. Owners cannot edit public descriptions, amenities,
boarding instructions, pricing, capacity or legal registration information. The
backend enforces these limits as well as hiding general editing controls.

Initial registration is separate: applicants still provide the basic boat details
and initial documents required for admin review. Draft/rejected registrations can
be completed before their initial approval. Administrators control other changes
through the existing authorized registration/review process.

## Boat photos

Select a registered boat in the owner dashboard and use **Submit boat photo for
review**. The owner supplies a JPEG/PNG, an accessible photo description and an
explicit publishing-rights/privacy declaration. A pending photo never replaces the
approved public image automatically. The older photo-upload API follows the same
staging rule for approved or suspended boats.

The admin must scan the file, manually inspect the clean preview, explicitly
confirm that it shows the correct boat and contains no private information, enter
review notes, and approve publication. A clean scan alone does not publish it.
Rejected/unavailable scans prevent publication. Pending images cannot be opened
before a clean scan, including by the admin. The owner sees the final decision
and notes. Suspended boats stay private until separately reactivated; photo
approval does not bypass a suspension.

Older information-change proposals cannot publish descriptive fields under this
policy. If an old proposal contains a photo, only that photo can be approved; a
text-only proposal must be rejected. Uploading never changes fares, capacity,
passenger reservations or existing ticket snapshots.

## Expired documents

For approved or suspended boats, the upload dropdown contains only existing
certificates whose expiry is before today's date in India. A document expiring
today remains valid through today. Missing, non-expiring or still-valid documents
cannot be replaced by owners through maintenance APIs; contact an admin for those
changes. The replacement itself must be currently valid and include the required
certificate metadata and authenticity declaration.

Replacements are staged privately in `pendingDocuments`. Admin scanning, manual
verification and the existing independent renewal-approval checklist are required
before the replacement becomes active. Pending replacements never conceal the
fact that the approved certificate has expired: new bookings stay blocked until
valid replacement documents are approved. Accepting a replacement does not
reactivate a suspended boat. Existing booked seats are not released or rewritten.

## Review, privacy and consistency

The admin fleet queue includes new boat submissions, photo requests and document
replacements for approved/suspended boats. Revision checks prevent approval of an
obsolete submission. Owner/admin authorization and boat ownership checks apply to
every read, upload and review. The current public listing exposes only approved
content, never pending bytes, certificate numbers, legal operator identity or
account/contact data.

Images retain the existing size limits, EXIF removal, JPEG re-encoding and malware
scan requirements. MongoDB transactions keep the submission, revision and audit
records consistent across replicas. No extra public storage, SMTP configuration
or client-side secrets are introduced.

Tests cover photo-only maintenance, forbidden direct information edits, valid vs
expired certificates, the expiry-day boundary, clean-only previews, explicit
verification, approval/rejection, stale revisions and continued booking integrity.
