# Maintaining an owner's boat listing

Owners can maintain photos, documents and the details customers need to plan a
journey. All changes remain limited to boats owned by the signed-in account.

## Approved boats: update public information without stopping sales

In **Owner dashboard**, select an approved boat and use **Update customer-facing
listing**. Owners can propose:

- A replacement JPEG/PNG cover photo and accessible photo description.
- Public description, amenities, boarding instructions, accessibility and safety
  notes, including Hindi text.

**Send listing changes for review** saves a pending proposal. Uploading a new photo
also saves the current proposed text. The existing approved description, photo,
fares and capacity stay public, and existing reservations remain unchanged.
Owners can revise the proposal while it is pending; admins must review the latest
revision. A full legal/operating registration edit still uses the original draft
review flow and its protection against changes affecting booked journeys.

Only reviewed presentation text and photos are public. The legal operator name,
account phone numbers, passenger contacts, legal document numbers and private files
are not published with a listing. Approved owners can already view the minimum passenger
name/phone and booking details for their own approved boats in the owner dashboard.

## Documents

The existing document-upload section and renewal review remain available.
Replacement certificates for an approved boat are staged separately, so a valid
current certificate remains in use while a replacement is scanned and reviewed.
Expiry, verification, legal validity and independent review rules still apply.
Only clean-scanned documents can be opened; this feature does not bypass quarantine.
Draft/unapproved boats continue using their existing photo and document forms.

## Admin review

Fleet approval counts and `/api/admin/fleet?status=pending` now include approved
boats with a pending listing proposal, alongside newly submitted boats. Open
**Review boat** to compare proposed public details with the approved details.

A proposed photo must pass **Scan proposed photo** before it can be viewed or
published. Admins enter review notes and select **Publish listing changes** or
**Reject listing changes**. Approval publishes only the allowlisted presentation
fields and clean photo. Rejection leaves the live listing untouched. The owner
sees the decision and review notes. Full registration edits clear obsolete
presentation proposals so they cannot be published after a different registration
has been reviewed.

## Security and persistence

`ListingUpdates` owns staging, scanning and review; `FleetRepository.saveListing`
owns persistence. Owner endpoints use `/api/owner/boats/:id/listing`; admin scan
and review use `/api/admin/fleet/:id/listing-scan` and `listing-review`. Every action
checks ownership/admin authority, current revision and current boat status. A
customer or owner cannot approve a proposal. Contact verification is checked again
before publication. Optimistic revision checks prevent approval of replaced photos
or stale text. Scanner errors keep the photo private and unapproved.

New images use the existing image decoder, EXIF removal, JPEG re-encoding and file
limits before private storage. Raw photo bytes are excluded from listing API
responses; the private preview endpoint requires a clean scan and authorization.
Public photo endpoints continue serving only the approved photo. Legal identity,
registration number, operator name, fare, capacity and document validity are never
accepted through the presentation allowlist. Audit events record proposal, scan
and decision actions; no booking seats or payment records are rewritten.

Tests cover live reservations during edits, public-data isolation, scan outages,
clean-only previews, stale revisions, self-approval, foreign-owner attempts,
approval/rejection, immutable prices/capacity and normal document renewal workflows.
