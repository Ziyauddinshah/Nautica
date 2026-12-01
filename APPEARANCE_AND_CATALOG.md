# Appearance and Explore Boats

## Light, dark and system appearance

Customer, owner and admin headers provide a single sun/moon icon button to
switch between light and dark mode, with an accessible action label in English
and Hindi. Before an explicit choice, the app follows the device preference,
including changes while Nautica is open. Clicking the icon saves an explicit
choice in that browser. Other tabs receive changes through the storage event.
Clearing the browser appearance preference restores the system default.

The account page includes quick links to explore boats and manage owned boats,
selected history summaries, keyboard-accessible history tabs and mobile payment
cards. History failures offer a retry instead of an empty-history message.

Only `light`, `dark` or `system` is stored at `nautica.web.theme`. No account,
booking, credential or payment data is stored with it. If storage or the system
preference API is unavailable, the controls continue to work for the current
session. Appearance is a per-browser preference; it is not an account record
synchronized through MongoDB.

`src/theme/ThemeProvider.jsx` owns preference loading, synchronization and document
appearance. `DisplayPreferences.jsx` provides an accessible theme icon button and language select. The
shared stylesheet uses semantic text, surface, status and seat-state colors.
Photos and SVG artwork are not inverted. QR codes keep their white background,
and printed content uses the light palette. Adding another screen should reuse
these controls and palette variables rather than hard-coded text/surface colors.

## Why Explore Boats can be empty

A successful `/api/boats` response can legitimately contain an empty `boats`
array. The catalogue only returns boats that:

- Have independent admin approval and an approved status.
- Have all required current documents with valid expiry dates and clean scans.
- Have a clean-scanned cover photo, if a photo was uploaded.
- Belong to an owner with verified current email and an unexpired mobile proof.

Uploading documents or submitting for review does not publish a boat. Missing
scanner configuration does not disable these rules. Existing draft, rejected,
suspended, unscanned, expired or ownerless records are not public sample data.
The private registration portal now shows **Explore Boats visibility**, identifying
approval, document validity, scan and known contact-verification blockers. Admins
can open the boat in `/admin/fleet`; owners use `/owner`. Reload details after
changes so the displayed contact state is current. The server always rechecks
eligibility; the panel is explanatory, not an approval control.

The public empty state explains these requirements without exposing private boat
records or owner details. **Refresh boats** reloads the catalogue after approval.
When published boats exist but none match the selected pier/type/capacity,
**Reset boat filters** clears those filters and sets one guest. It preserves the
chosen date and departure time. Booking still rechecks expiry for the actual
journey date, seat availability and eligibility on the server.

An API/network error has a separate error/retry state. If the API cannot be
reached, follow the backend startup guidance in README.md. Do not insert fake
approved records, disable scans, remove contact proof or reset the database to
make the catalogue look populated. Existing bookings/history remain in MongoDB.

## Verification

Frontend tests cover preference overrides/system changes, storage failures,
cross-tab synchronization, refresh/filter recovery and private publication
feedback. Existing fail-closed catalogue tests remain in place. Theme previews
use synthetic boats rather than a live account or production database.
