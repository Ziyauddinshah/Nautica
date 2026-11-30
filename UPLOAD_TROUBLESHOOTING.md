# Boat photo/document uploads and submission

## Photo says scanning is unavailable

Public boat photos require a **clean ClamAV scan in every environment**. This is a
separate service from MongoDB, TextBee and Gmail. A missing scanner previously
appeared as “Something went wrong”; the API now returns an allowlisted safe code
and the UI explains that the file was not saved. No scanner host, credentials,
provider response, private filename or stack trace is sent to the browser.

For local Windows development with Docker Desktop already installed, an example
loopback-only scanner service is:

```powershell
docker run -d --name nautica-clamav -p 127.0.0.1:3310:3310 clamav/clamav:stable
```

The image and virus definitions can be large and initial readiness takes time.
You can instead run ClamAV on a suitable private server. Do not install it inside
MongoDB or expose port 3310 publicly. The image tag here is a development example;
review/pin the approved scanner image and maintain signature updates in production.

In the application's private `.env` (not `.env.example`):

```dotenv
CLAMAV_HOST=127.0.0.1
CLAMAV_PORT=3310
```

This address is appropriate when Node runs on the host and the Docker port is
bound there. If Node itself runs in a separate container, use the scanner's private
service DNS/address reachable from that container; its own `127.0.0.1` is different.
Restart the backend after changing settings. From the Nautica project folder:

```powershell
npm run scanner:verify
```

The diagnostic sends only ClamAV PING, not an uploaded file, photo, customer detail
or credential. It has a five-second deadline and does not print the configured
host. Success proves basic scanner reachability, not full upload acceptance. If it
fails, check service readiness, correct private address/port and private access
rules; never disable scanning or TLS to suppress an error. No live scanner was
installed or file sent on your behalf by this code change.

## Upload appears to wait forever

The old disabled-button waiting cursor could appear even when a file or consent
was simply missing. Disabled controls now use a not-allowed cursor; actual photo/
document processing has text and busy state. Document upload shows a saved notice
only after the server returns success. Photo and document mutations share the
parent action lock to avoid conflicting boat revisions.

Local file reads have a fifteen-second deadline and handle error/abort events.
Upload requests have a forty-five-second deadline including response parsing.
ClamAV has a fifteen-second absolute deadline in addition to socket inactivity
limits, so a stalled or partial response cannot keep scanning alive indefinitely.
Failures release the UI busy state. A failed photo action shows its error beside
the photo control; document errors are focused so they are not missed offscreen.

After an upload timeout, use **Reload boat details** before retrying: losing a
response does not prove the database write failed. The server's existing revision,
authorization, ownership, file-type/size, scan and transaction checks still apply.
There are no automatic file resubmissions after an uncertain outcome.

## Submit for admin review is inactive

The visible submission checklist shows:

- Missing required document categories.
- Missing/expired validity dates.
- Missing clean safety scans where the server requires them.
- Required email/mobile proof, a current running action and the authorization
  declaration that must be accepted before submission.

A cover photo is optional. All required boat documents must be saved and valid;
one uploaded image does not complete the legal-document checklist. The declaration
is reset when a mutation changes the submission. When documents are ready and the
owner/declaration checks pass, the button enables. The server rechecks everything
on submission; changing client flags cannot approve a boat or bypass scanning.

Development can retain the existing `not_scanned` private-document fixture behavior;
production requires clean scans, and public photos always require them. Uploaded
files remain private until their applicable review/publication rules pass. Boat
ownership/authority and independent admin review are unchanged.

Automated tests use fake scanners/temporary databases and cover bounded stalls,
safe errors, busy-state release and missing/ready document checklists. They do not
prove a user's local ClamAV service or production deployment is configured.
