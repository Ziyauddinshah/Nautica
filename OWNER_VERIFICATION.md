# Boat-owner contact and hosted identity verification

New `owner-v2` applications require admin owner approval with verified email,
mobile and provider-confirmed identity **before** boat registration access is
granted. See [OWNER_ACCESS.md](OWNER_ACCESS.md). The compatibility notes below
apply to existing operators and do not approve a new owner application.

## Legacy verification timing for basic drafts

A signed-in owner can save a quick private boat draft and request registration
assistance before email/mobile proof is complete. This is not permission to
activate, publish or sell trips. Verified current email/mobile remain required
before submission and independent approval. See
[BOAT_ONBOARDING.md](BOAT_ONBOARDING.md) for the simplified workflow.

Owners must verify their **email and mobile number** at `/owner` before submitting a boat for approval and activation. Basic drafts can be saved first. The legacy detailed-create path still requires verified contacts. For legacy access, no external identity-provider step is required. This applies to admin-submitted boats too: the linked owner's contact proofs must be valid. Existing records and history remain accessible.

Contact verification does not establish a legal name, government identity or boat ownership. No identity grant is fabricated: `identityVerified` remains false unless an actual authorized provider verifies it. Required boat documents, ownership/authority review, independent admin approval, valid mobile proof and email/address binding remain enforced before publication and new sales. The hosted identity integration is required for new owner-v2 approvals; legacy operators retain the prior contact-only rule until explicitly reviewed.

## Mobile verification with TextBee

Configure existing server-side `SMS_ENABLED=true`, `TEXTBEE_API_KEY`, and `TEXTBEE_DEVICE_ID`, plus a cryptographically random `MOBILE_OTP_SECRET` of at least 32 characters, shared by all app replicas. Generate at least 32 random bytes privately, for example with Node's `crypto.randomBytes(32).toString('hex')`. Never commit the secret or expose it through `VITE_*`. Restart all replicas after changing configuration.

The owner explicitly consents and requests an SMS to an Indian mobile number (+91, ten local digits beginning 6–9). Codes have six random digits, expire after five minutes and allow five incorrect attempts. The server enforces a 60-second resend cooldown and shared IP/account rate limits. Resends replace earlier challenges. OTPs are HMAC protected with user, challenge and destination binding; plaintext codes are neither stored nor returned to the browser. Successful verification consumes the challenge transactionally and updates the account's phone. Verification is valid for 180 days and must continue to match the account's current phone.

TextBee acceptance is not delivery proof. Only entry of the correct, current code verifies the number. Failed/uncertain sends do not create a usable challenge and are not automatically resent. TextBee itself and the receiving handset necessarily see the SMS; protect provider/device access and set suitable SMS retention. Configure any applicable commercial SMS sender/template requirements before launch.

## Optional Aadhaar and alternative identity — pending provider selection

Choose a provider authorized for the intended verification mode and your business's use case, complete its onboarding, then implement the small **merchant-controlled bridge contract below**. These are Nautica's bridge endpoints, not UIDAI endpoints or a claim that any particular vendor offers this API. Vendor-specific credentials and the vendor's Aadhaar flow belong in the bridge. No provider costs, enrollment or live identity checks are performed by this code.

The bridge must host an informed-consent Aadhaar flow and a viable alternative identity flow, verify evidence according to its authorized process, bind results to the supplied subject/request, and support expiry/revocation procedures. A number checksum or uploaded image is not identity verification. Nautica does not offer a full Aadhaar-number input, accept Aadhaar OTPs, inspect Aadhaar XML, or store Aadhaar numbers, biometrics, PID blocks or document images for this feature. Do not upload Aadhaar cards among boat documents. Storage of other boat documents is separate and requires its own access/retention controls.

UIDAI references, reviewed 25 November 2026:

- [Aadhaar Act](https://uidai.gov.in/en/aadhaar-act)
- [Authentication and Offline Verification Regulations, clean copy dated 30 December 2025](https://www.uidai.gov.in/images/The_Aadhaar_Authentication_and_Offline_Verifications_Regulations_2021-_Clean_copy-30122025.pdf)

Verify current requirements with the provider and competent advice before production, including consent, alternatives, permitted purposes, operator eligibility, data location/security, retention and withdrawal. This implementation does not establish regulatory approval.

### Configuration

Set privately, on every app replica:

```
IDENTITY_BRIDGE_URL=https://your-private-bridge.example/api
IDENTITY_BRIDGE_KEY=<strong server-to-server key, at least 32 characters>
IDENTITY_CHECKOUT_ORIGIN=https://your-authorized-checkout.example
```

Only HTTPS is supported. Redirects from bridge HTTP requests are rejected. Returned hosted URLs must have exactly the configured checkout origin, with no embedded username/password or fragment. Do not include Aadhaar or other personal details in URLs. Bridge keys and base URLs never go to the browser; the opaque hosted session URL does.

### `POST /sessions`

Nautica calls the bridge with a Bearer key and JSON:

```
{
  "subject": "<Nautica user ID>",
  "requestId": "<server-generated UUID>",
  "method": "aadhaar",
  "purpose": "boat_owner_registration",
  "consentVersion": "owner-identity-v1"
}
```

`method` is `aadhaar` or `alternative`. Create an idempotent provider session for this exact subject/request and return:

```
{"id":"session_opaque_reference", "url":"https://your-authorized-checkout.example/session/opaque-token"}
```

Session IDs must be opaque ASCII references of 8–150 characters (letters, digits, underscore or hyphen), never Aadhaar numbers. The bridge must preserve purpose and method and prevent session swapping. Check authorization on both bridge endpoints. The browser returns to `/owner` after completing the provider flow and selects “Check identity verification status”; client return parameters never grant verification.

### `GET /sessions/:id`

After independently checking the selected provider's authentic result, the bridge returns:

```
{
  "id": "session_opaque_reference",
  "subject": "<same Nautica user ID>",
  "requestId": "<same server-generated UUID>",
  "method": "aadhaar",
  "status": "verified",
  "name": "<verified legal name>",
  "consentVersion": "owner-identity-v1",
  "expiresAt": "<future ISO timestamp, no more than 366 days away>"
}
```

Use the provider's verified legal name, not a name supplied without verification. Require appropriate identity-holder binding in the provider flow; verifying that a number exists is insufficient. The legal name must match the account name after Unicode/whitespace/case normalization. Support must arrange an authenticated name correction for existing accounts with an incorrect name; do not bypass verification or edit verified receipts to match.

Return a non-verified status while incomplete or failed. Do not return Aadhaar numbers, last-four digits, other identity document numbers, biometric material, Aadhaar OTPs or raw vendor payloads. Nautica stores only the bounded legal name, method, opaque provider reference, consent version/time and validity. Each result must match all stored session bindings; an owner-supplied “verified” flag or receipt is never trusted. The bridge response itself is trusted server-to-server evidence, so protect its keys, endpoints and provider callback validation.

Nautica currently uses explicit server-side result polling, not provider callbacks. A provider's remote revocation is not automatically pushed into Nautica. If the optional provider is enabled, implement and test its revocation integration, monitoring and consent withdrawal process. Expired or missing government-identity receipts do not block contact-based registration or sales; they must still display as unverified. Administrators must separately act on authority/document issues under the review policy. This integration preparation must not be represented as a completed vendor connection.

## Existing boats and multi-server rollout

All app replicas must run the new code and share the MongoDB database and OTP secret. Startup creates `owner_verifications` and TTL-indexed `mobile_challenges`; no data reset or repeat migration is required. Completed verification persists across devices/servers. Phone/contact grants and account state are fenced in booking transactions, so concurrent changes cannot be sold against a stale verification.

Existing approved boats are hidden and cannot accept new sales until their linked owner has a verified email and current matching mobile proof. Historical passes and payments remain accessible. Legacy admin-created boats without an owner can be linked by an admin to a verified account in `/admin/fleet`, after checking authority and recording a reason. Linking resets the boat to draft and requires fresh independent review. It preserves tickets but can cause active paid checkouts to need refund attention; reconcile operations before linking. This action does not support transfers from an already linked owner.

Identity data and phone numbers remain personal data. Restrict database and backup access, use TLS/encryption at rest, and implement the merchant's approved retention/deletion and withdrawal procedures. MongoDB TTL removes expired OTP challenges; durable verification receipts are not automatically deleted solely on expiry. Public boat listings and customer passes never include owner identity receipts or OTP hashes.

## Send-code control is disabled or hard to find

The owner page always shows a full-width **Send verification code** button. The
nearby helper explains loading/status failure, required email verification,
SMS unavailability or missing consent. A failed status lookup offers **Refresh
verification status**; a missing identity provider does not disable mobile SMS.

For the deployment operator, SMS availability requires `SMS_ENABLED=true`, a valid
private `TEXTBEE_API_KEY`, the 24-character hexadecimal `TEXTBEE_DEVICE_ID`, and a
shared `MOBILE_OTP_SECRET` of at least 32 characters on every replica. Restart the
Node backend after editing its `.env`. Never expose these values in `VITE_*` or
support screenshots. The customer must verify their email and tick SMS consent.
The registered TextBee Android phone must be ready to send SMS for actual delivery;
a visible/enabled button alone does not prove provider or handset delivery.

## Email link prevents reaching mobile verification

Use **Send email code** in the email panel on the owner page, then enter that code
without opening a link. After email proof, the account refreshes and mobile SMS
verification can proceed. These are separate codes. See
[EMAIL_VERIFICATION_CODES.md](EMAIL_VERIFICATION_CODES.md).

## Registration screen

The owner-registration screen contains only email/mobile verification and the
resulting contact-ready status. It does not display an external identity section,
provider redirect, identity consent form or Aadhaar controls, even if old identity
bridge settings remain configured on the server. The retained server adapter is
separate compatibility/integration code; it is not part of this registration UI.
After updating a deployed build, rebuild the frontend, restart the app and refresh
existing browser tabs to avoid seeing an older bundle.

## Owner-application approval (owner-v2)

New owner applications now require admin approval backed by email, mobile and
current provider-confirmed identity evidence. The earlier contact-only bypass
remains a compatibility rule for pre-existing access; it cannot approve a new
owner-v2 application. Users complete the identity step on the provider's hosted
page, without a full Aadhaar-number input in Nautica. An unconfigured bridge leaves
this step unavailable and blocks new owner approval. See [OWNER_ACCESS.md](OWNER_ACCESS.md)
for the review state machine, audit records and deployment instructions.
