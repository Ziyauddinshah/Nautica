# Customer and boat-owner access

Nautica uses one customer account. Applying to operate boats does not replace the
account, create another password or prevent the person from booking a journey.
Admin accounts and their MFA/session remain separate.

## Account progression

| Access          | What the account can do                                                                                                                                                                                                                            |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Customer        | Book trips and view its own customer history. The owner link says **Become a boat owner**.                                                                                                                                                         |
| Owner applicant | After explicitly accepting the owner responsibilities, create and manage its own private boat drafts. The link says **My owner application**. Contact proof, document scanning and independent admin review are still required before publication. |
| Approved owner  | After an admin approves an owned boat, use **Owner dashboard** and view bookings for its own approved boats. Customer booking features remain available.                                                                                           |

At `/owner`, a customer first sees the application steps and an unchecked
responsibility acknowledgement. Applying records a server timestamp and
`owner-v1` responsibilities version in the existing user document. Registration
input and application JSON cannot set approval status, role, user ID or admin
privileges. The authenticated session determines the account being updated.

There is no extra approval shortcut: submitting the boat places it in the admin
fleet-review queue. Existing independent approval and valid-document rules decide
whether it can be approved and accept reservations. Applicant access alone never
publishes a boat or grants passenger-booking access.

## Backend enforcement

`OwnerAccess` is the business service; `OwnerAccessRepository` owns all queries.
The authenticated endpoints are:

- `GET /api/owner/application`: safe capability/status projection for this account.
- `POST /api/owner/application`: explicit application with
  `{ "acceptResponsibilities": true }`.
- `GET /api/owner/bookings?offset=0`: approved-vessel booking records, 50 per page.

Boat registration and owner-verification HTTP endpoints check applicant access.
The fleet service separately checks owner access and record ownership; a hidden
button is not an authorization control. Applicant/approved-owner sessions cannot
use admin approval routes. Other users' private boats and documents still return
404 rather than disclosing their existence.

Owner booking queries derive the allowed boat IDs from the database. Request
parameters cannot select another owner. Responses include the booking ID, vessel,
trip/seats, passenger name/phone and payment amount/status needed for operations.
They exclude passenger email, payment references, card details, credentials,
provider payloads and documents. The dashboard explains that contact details are
for operating the booked journey, not marketing. Access checks run on every
request; the client never stores roles or passenger lists in local storage.

## Existing accounts and access changes

Existing accounts with owned boats retain applicant access, without requiring
new consent to be invented for historical users. An existing approved boat gives
approved-owner access. An administrator assigning an existing boat to a registered
account also makes that account an owner applicant/approved owner as appropriate.
No bulk role migration or blanket promotion of registered customers is needed.

Approval is derived from live, admin-controlled boat status. If an account has no
remaining approved boat, it falls back to applicant access and cannot query the
owner booking ledger. Suspending or transferring a boat removes it from that
account's allowed booking IDs. Document/verification expiry still blocks sales
through the existing publication rules; owner status does not override them.
Menus refresh in the background and on account changes, while the backend remains
authoritative even if a browser has stale labels.

Deploy frontend and backend together. Older clients attempting a first boat
registration without applying receive 403 and must open the new application flow.
SQLite remains a legacy test/migration adapter; owner applications require the
online MongoDB runtime.

Regression tests cover explicit opt-in, cross-account UI changes, attempted
self-promotion, HTTP access checks, real independent boat approval, ownership
isolation, suspension, existing-owner continuity and private document boundaries.
