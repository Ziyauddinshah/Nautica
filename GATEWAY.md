# Backend gateway and load balancing

Nautica uses one public HTTPS origin and a gateway in front of multiple stateless
backend replicas. API namespaces select named pools. Every pool currently runs the
same complete application release; these are independently scalable replica pools,
not separately extracted microservices. Authorization and business rules remain
in the existing HTTP, service and repository layers.

```mermaid
flowchart LR
  Client[Browser or payment webhook] --> Gateway[HTTPS Caddy gateway]
  Gateway --> Identity[Identity pool]
  Gateway --> Bookings[Bookings pool]
  Gateway --> Fleet[Fleet pool]
  Gateway --> Payments[Payments pool]
  Gateway --> Admin[Admin pool]
  Gateway --> Core[Core and frontend pool]
  Identity & Bookings & Fleet & Payments & Admin & Core --> DB[(One shared MongoDB replica set)]
```

## Routes

| Pool     | API routes                                                                                                                                               |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity | User login/registration/session/password/email/MFA/security; owner application/verification; admin login/session/MFA/security and owner-access decisions |
| Bookings | Booking creation, availability, user booking history/cancellations/next journey, owner bookings and boarding                                             |
| Fleet    | Public boats/photos, owner boat management and admin fleet review                                                                                        |
| Payments | Provider orders/verification/webhooks, user payment history, admin ledgers, provider failures and refunds                                                |
| Admin    | Remaining admin endpoints, including health and operational monitoring                                                                                   |
| Core     | Readiness/liveness, remaining endpoints and frontend pages/assets                                                                                        |

Routing is not an access-control boundary. Every replica still verifies sessions,
MFA, CSRF/origin rules and owner/admin privileges. Keep backend ports private.

## Native or multi-host deployment (no Docker required)

1. Install Caddy 2.10+ for the gateway's OS/architecture. Use the official binary;
   set `CADDY_BIN` to its executable path if it is not on PATH.
2. Build and configure the same Nautica release on each backend. Run `npm ci` and
   `npm run build`. Complete database initialization/migration once using the
   existing runbook, never by resetting customer data.
3. Run at least two backend processes on different ports/hosts, using the same
   online `MONGODB_URI`, `MONGODB_DB`, `PUBLIC_ORIGIN`, proxy token, MFA encryption
   key, OTP secret, payment credentials, pricing release and schema version. Give
   each replica a distinct non-sensitive `OPS_INSTANCE_ID`.
4. Copy `deploy/gateway.env.example` to the private, ignored `.env.gateway` file.
   Set the public hostname and shared proxy token. The backend's `.env` must contain
   the same `NAUTICA_PROXY_TOKEN`. Generate a token with
   `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
   Keep this value private. Gateway configuration does not need database/provider
   credentials.
5. Replace pool addresses with reachable private `host:port` pairs. Initially every
   pool can use the same two addresses; later allocate more replicas to a busy pool
   without changing public URLs. IPv6 addresses require brackets. Use HTTPS upstreams
   with valid certificates or a trusted private network/VPN for cross-host traffic;
   do not expose plaintext backend ports to the internet or bypass TLS verification.
6. Run `npm run gateway:check`, then `npm run gateway`. The launcher validates
   settings and starts `deploy/Caddyfile.gateway`. Point DNS to the gateway and
   permit ports 80/443 so Caddy can provision HTTPS. Use an OS service/process
   supervisor to restart the gateway and each backend after a crash/reboot.

For example, with one private backend `.env`, run these in separate Bash terminals:

```sh
PORT=3001 HOST=127.0.0.1 OPS_INSTANCE_ID=app-1 npm start
PORT=3002 HOST=127.0.0.1 OPS_INSTANCE_ID=app-2 npm start
npm run gateway
```

In separate PowerShell terminals, set environment variables before `npm start`:

```powershell
$env:PORT = '3001'
$env:HOST = '127.0.0.1'
$env:OPS_INSTANCE_ID = 'app-1'
npm start
```

Use port `3002` and instance `app-2` in the second terminal. On Windows a Caddy
path such as `C:/Caddy/caddy.exe` works in `.env.gateway`. For local development
only, use `NODE_ENV=development` and `NAUTICA_DOMAIN=http://127.0.0.1:8080` in that
file; set the backend `PUBLIC_ORIGIN` to that exact origin. Production rejects a
plain HTTP gateway through the launcher.

Caddy's management API stays on loopback (`127.0.0.1:2019`) or can be disabled with
`NAUTICA_GATEWAY_ADMIN=off`. It exposes privileged configuration: never publish or
forward it. `caddy reload --config deploy/Caddyfile.gateway --adapter caddyfile`
can update pools gracefully when run with the same gateway environment and a
reachable private management API. `npm run gateway:check` validates before reload.
Caddy certificate/config storage must persist on the gateway host; it contains no
customer booking database. A single gateway is still a single failure point: use
a managed redundant ingress or multiple gateways behind your infrastructure's
HA entry point for gateway-host failure tolerance.

## Distribution and failure behavior

The native gateway uses least-connections balancing within each pool. Active checks
request `/api/ready` every 10 seconds, with a three-second timeout and two successive
successes/failures to restore/remove a replica. `/api/ready` and the compatible
`/api/health` check shared database readiness. `/api/live` only checks that the process
can respond and does not query storage. Container/orchestrator probes should access
these backend endpoints directly; an ingress cannot route even liveness requests
to a pool whose members are all unready.

Passive transport failures and upstream 502/504 responses also temporarily remove
unhealthy nodes. An application-level 503 from an optional provider is not by itself
a reason to evict a replica handling unrelated routes. Connect timeout is two seconds,
response-header timeout is 25 seconds, and upstream keepalive is two seconds (below
the Node backend's default idle timeout). The gateway limits request bodies to 9 MB;
the backend retains its smaller per-route validation and upload limits.

GET/HEAD requests may be retried within a three-second selection window. Forwarded
writes are not automatically replayed after an uncertain response. A connection
failure before forwarding may select another node safely. Never add a retry policy
that resends booking, registration, payment verification, refund or webhook bodies.
The frontend/provider must use existing idempotency and recovery workflows after
uncertain outcomes. Gateway tests verify that a forwarded POST is attempted once
and that webhook bytes/signature headers remain unchanged.

All replicas use shared MongoDB sessions, limits, inventory, outbox leases and
idempotency records. No sticky cookies or local database fallback are required.
Loss of database quorum prevents readiness and new confirmed writes. The gateway
replaces incoming proxy-proof and forwarded-client-IP headers, so client-supplied
values cannot impersonate a trusted ingress. If another CDN/load balancer sits in
front, configure Caddy's explicit trusted-proxy policy for that infrastructure;
never trust arbitrary forwarded headers or put untrusted networks in backend
`TRUSTED_PROXY_IPS`. Keep the proof out of browser configuration and access logs.

SIGTERM/SIGINT marks a backend as draining, rejects new API work with 503, closes
idle sockets and waits for in-flight HTTP/workers before closing MongoDB. A 55-second
shutdown deadline fits inside Compose's 60-second stop grace period. Upgrade/drain
one replica at a time, retaining ready capacity in every independently assigned pool.
Changing schema, fares or merchant credentials still requires the existing coordinated
rollout procedure; mixed incompatible releases are not made safe by load balancing.

## Existing Compose deployment

`deploy/Caddyfile` retains Docker DNS discovery and `docker compose up -d --scale app=2`.
It uses the same namespace groups, least-connections policy, proxy-header protection,
body/time limits and read-only retry policy. Optional `NAUTICA_*_SERVICE` variables
select Docker service names; the default for every group remains `app`. If you
assign a different service name, you must define/run that service on the same network.
Dynamic DNS upstreams use passive detection because Caddy does not perform active
checks on dynamically discovered addresses. Use the native/static-pool configuration
or a managed ingress with active readiness discovery when that is required.

## Verification

```sh
npm test
CADDY_BIN=/path/to/caddy npm run test:gateway
```

The gateway integration test starts disposable HTTP replicas and a real Caddy
instance. It checks namespace routing, distribution across two replicas, removal
of an unhealthy node, forged proxy-header replacement, webhook byte preservation,
JSON errors and no replay of forwarded writes. It uses no live database, payment,
SMS or email service. The test accelerates health-check intervals for speed while
retaining production selection, retry and routing policies. Caddy's two configuration
files are adapted/validated by the actual Caddy executable during the test.
