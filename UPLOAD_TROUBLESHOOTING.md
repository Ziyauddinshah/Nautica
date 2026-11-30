# Private uploads and admin safety checks

Users can upload without Docker or a running scanner. PDFs, PNGs and JPEGs are
stored in shared private MongoDB storage, not a web-accessible upload directory.
Every new file starts as `quarantined`. Other application replicas see the same
file and status. Backups contain these private files: encrypt them and restrict access.

## Owner workflow

1. Save boat details and upload each required document (maximum 5 MiB each).
2. Enter issuer details and real validity dates. A cover photo is optional.
3. Accept the declaration and submit for admin review. Pending safety scans do
   not prevent submission; missing documents or invalid dates do.
4. An administrator runs safety checks, then separately verifies authority,
   ownership and documents before approval.

No owner or admin can download an original quarantined/rejected document. Photos
are decoded and re-encoded with pixel/output limits and EXIF removal before being
stored; their preview is also withheld until scanning passes. Validation and
quarantine reduce exposure but do not make malicious content harmless. Keep Node,
Sharp and the database patched and run the app with restricted OS privileges.

## Admin workflow

Sign in with admin MFA, open the boat, and use **Run safety scan** for each file
and **Scan boat photo** if present. The server streams stored bytes to the
configured private ClamAV service. `clean` releases the file for authenticated
review; `rejected` keeps it blocked. An unavailable scanner leaves it quarantined
and returns a safe error. There is no manual “mark clean” bypass. A clean scan
is not legal approval: complete the independent document review afterwards.

Configure `CLAMAV_HOST` and `CLAMAV_PORT` in the server's private `.env` and restart
Node. A privately hosted scanner can be used; Docker Desktop is not required.
Keep signatures updated, stream limits above 5 MiB and the service off the public
internet. The protocol uses private TCP; use a secure tunnel across untrusted
networks. `npm run scanner:verify` sends PING only and checks reachability, not
file safety. `npm run production:check` checks configuration, not scanner health.
Without a scanner, uploads/submission work but release and approval remain blocked.

A scan applies only to its stored file and boat revision. If another action
changes the boat during scanning, reload and retry. Existing `not_scanned` or
missing scan receipts remain blocked and can be scanned in place; no bulk trust
upgrade occurs. Approved renewal documents remain active while replacements are
quarantined and reviewed.

## Timeouts and inactive buttons

Local file reads have a 15-second deadline; upload/admin scan requests have a
45-second deadline including parsing. Scanning has a 15-second server deadline.
Failures release busy state. After an uncertain timeout, **Reload boat details**
before retrying; a lost response does not prove the write failed.

The submission checklist shows missing categories and invalid dates. Verified
email/mobile and the declaration are required. Approval additionally requires
all current documents and any cover photo to have clean scans. Replacing files
resets their scan state. Editing a pending submission requires withdrawal.

Tests use synthetic files, fake scanners and temporary replica sets. No live
scanner or production upload was configured or processed by this change.
