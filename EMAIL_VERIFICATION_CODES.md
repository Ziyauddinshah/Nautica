# Verify email on the page, then verify the owner's mobile

The default email-verification interface now uses a six-digit code. A customer can
stay on Account, the booking dialog or the owner page, read Gmail on any device,
and enter the code. No email link needs to open or become active.

1. Sign in to Nautica and find **Verify your email**.
2. Use the code already sent at signup, or choose **Send email code**.
3. Enter the six-digit email code and choose **Verify email code**.
4. The page fetches the verified account status. On the owner page, tick SMS
   consent and choose **Send verification code** in the **Mobile verification**
   section. That second code goes by TextBee SMS and verifies the phone, not email.
5. Once email and mobile are verified, add the boat and submit its documents for admin review. External identity verification is optional.

Email codes expire after ten minutes and allow at most five wrong guesses per
challenge. Resends require sixty seconds and shared IP/account throttles still
apply. New codes replace old ones. A recent signup send returns a safe resend timer
rather than sending duplicate emails. Requesting a code invalidates pending old
email links; already-issued links can otherwise still be confirmed through the
legacy endpoint during their lifetime. Password-reset links and admin MFA are
unchanged. Verifying one channel does not mark a phone or legal identity verified.

## Private server settings

Gmail SMTP still delivers the message. There is no new provider or API key. Keep
`PUBLIC_ORIGIN` configured for the application and password-reset/legacy links.
A shared secret of at least 32 characters is required for code storage. Set a
private, random `EMAIL_OTP_SECRET` on every replica, or use the existing configured
`MOBILE_OTP_SECRET`. If neither is supplied, the shared `ADMIN_MFA_ENCRYPTION_KEY`
is used as source material. A domain-separated HMAC derives the email-code key;
it is not the same effective key as mobile codes or MFA encryption.

Every replica must select the same secret source/value. Do not generate a different
key on each server or each restart, use a literal example placeholder, put it in
`VITE_*`, or paste it in chat. Key changes invalidate pending codes. Missing secret
or SMTP configuration fails closed; there is no bypass that marks accounts verified.
Restart all Node backends after changing server environment settings.

## API and data protection

`POST /api/user/email/request-code` and `/api/user/email/verify-code` require a
customer session, trusted same-origin JSON requests, the existing request marker
and shared throttles. The recipient/account comes from the session and database,
not a caller-selected email or user ID. Requests return expiry/cooldown metadata,
never the code. Only SMTP receives its clear text. No code is written to browser
storage or application logs.

MongoDB stores a keyed HMAC plus a random nonce, account ID, exact email, auth
version, expiry, send time and failed-attempt count in `email_codes`. A snapshot
transaction serializes resend cooldowns and enforces the guessing budget across
replicas. Failed guesses commit their count; successful verification atomically
updates the address proof, consumes the challenge and releases held customer
emails. Password changes/resets invalidate pending codes. An expired challenge is
rejected even before TTL housekeeping deletes it. The code alone cannot log in,
reset a password or verify another account.

Automated tests use fake SMTP and temporary replica sets. They cover the actual
owner-screen transition from blocked SMS to an enabled SMS action after email
proof, same-origin/session checks, secret-free API responses, cooldowns, lockout,
expiry and concurrent single use. They do not send real emails or SMS.
