# JOJO HUB — Staging Deployment Preparation

Status: PREPARED — NOT DEPLOYED. This document prepares a controlled staging
deployment. It does not authorize deployment, purchases, DNS changes, or
activation of live business operations. See also
`JOJO_HUB_CONTROLLED_DEPLOYMENT_RUNBOOK.md`, `docs/TEST_DATABASE.md`, and
`docs/ARCHITECTURE.md`.

## 1. Recommended infrastructure architecture

| Layer | Recommendation | Notes |
|---|---|---|
| Frontend | Vercel (keep existing) | Static SPA; existing `vercel.json` provides SPA rewrite. |
| Backend | Persistent Node host (Render / Railway / Fly.io) | Long-running Express process; not serverless, so the MongoDB connection pool and replica-set sessions stay warm. |
| Database | MongoDB Atlas, replica set (3 nodes) | Transactions require a replica set. Use a dedicated project/cluster for staging, separate from production. |
| Auth | MongoDB + JWT | Customer email/password accounts require email verification; access/refresh JWT sessions and admin RBAC remain server-managed. |
| Secrets | Host env vars / secret manager | Never in Vite; never committed. |

A persistent backend is required because transaction-backed checkout/cart flows
and the connection pool rely on a stable process. Managed MongoDB Atlas is the
simplest way to satisfy the replica-set requirement without self-hosting.

## 2. Frontend hosting (Vercel)

- Keep Vercel. `frontend/vercel.json` rewrites all routes to `/index.html` so
  direct navigation and refresh on nested React routes work.
- Build command: `npm run build` (runs sitemap then `vite build`).
- Set `VITE_SITE_URL` to the staging origin so the sitemap is emitted.
- Set `VITE_API_BASE_URL` to the staging backend API origin (HTTPS). Production
  builds require this URL and reject loopback targets.
- `VITE_API_BASE_URL` is embedded during the Vite build. After changing it in
  Vercel's environment settings, trigger a new frontend deployment.
- All `VITE_*` values are public; never place server secrets here.

## 3. Backend hosting

- Start command: `npm start` (`node src/index.js`).
- Port: honours `PORT` (host-injected).
- The Express app trusts exactly one proxy hop for Render's forwarded client IP;
  do not replace this with unrestricted `trust proxy: true`. This keeps
  `express-rate-limit` keyed to the client IP without trusting arbitrary hops.
- Health: `GET /api/health/live` (liveness, always 200 if process is up) and
  `GET /api/health` (readiness, 503 when the database is down). The host should
  use the readiness probe so traffic is not routed while the DB is unavailable.
- Set `CORS_ORIGIN` in the backend host's environment to the exact frontend
  origin(s). Render does not automatically load the local `backend/.env`; redeploy
  the backend after changing the setting.
- Graceful shutdown: SIGINT/SIGTERM close the HTTP server then the DB client.
- HTTP timeouts are bounded (keepAlive 61s, headers 65s, request 120s).

## 4. MongoDB Atlas replica-set setup

1. Create a dedicated staging project/cluster (M0+ tier is a replica set).
   Keep it separate from any production project/cluster.
2. Create a dedicated staging database named `jojohub_staging` (never reuse
   `jojohub_test` or the production database).
3. Create a database user scoped to `jojohub_staging` only, with the built-in
   `readWrite` role on that database (do not grant `dbAdmin`/`root`/cluster-wide
   roles). The API performs collection reads and writes; `dbAdmin` alone cannot
   authorize these operations. Use a strong, unique password.
4. Network access: in Atlas, add only the backend host's egress IPs (or the
   hosting platform's documented ranges). Avoid `0.0.0.0/0` unless explicitly
   approved; never open unrestricted access silently.
5. Connection string (placeholder — never commit the real value):
   `mongodb+srv://<staging-user>:<password>@<staging-cluster>/jojohub_staging?retryWrites=true&w=majority`
   TLS is enforced by Atlas (`mongodb+srv` defaults to TLS).
6. Point the backend at staging via environment variables (no code change
   needed — the backend is env-driven):
   `MONGODB_URI=<staging connection string>` and
   `MONGODB_DATABASE=jojohub_staging`.
7. Verify replica set + transactions without mongosh/Atlas CLI using the bundled
   Node script (uses the installed driver, prints no secrets):
   ```powershell
   $env:MONGODB_URI_STAGING = "<staging connection string>"
   $env:MONGODB_DATABASE_STAGING = "jojohub_staging"
   node backend/scripts/verifyStagingMongo.js
   ```
   It checks connectivity, replica-set primary, commit, rollback, session
   cleanup, and database isolation.
8. Alternatively run the transaction suite against staging by setting the test
   variables to the staging cluster (see `docs/TEST_DATABASE.md`); the five
   `session.transaction.test.js` cases pass only on a replica set.
9. Keep staging and production on separate clusters/users/databases.

### Render `MongoServerSelectionError`

This error means the driver could not find a reachable MongoDB server before
the selection timeout; it is not enough on its own to identify the cause. Check
the following without sharing the connection string in logs or support chats:

- Set `MONGODB_URI` and `MONGODB_DATABASE` in the Render service environment;
  Render does not automatically load the local `backend/.env`.
- Prefer the Atlas-generated `mongodb+srv://` URI and confirm it targets the
  intended cluster/database. URL-encode any reserved characters in credentials.
- Allow the Render service's current outbound IP range in Atlas Network Access.
  If the range changes, use the host's static outbound IP feature; avoid
  unrestricted `0.0.0.0/0` access in production.
- Confirm the Atlas database user has `readWrite` on the database named by
  `MONGODB_DATABASE`. A role granted on a different database will not work.
- The backend now logs topology type and safe server error codes without
  logging hosts, credentials, or the URI. `ETIMEDOUT`/`ECONNREFUSED` points to
  network reachability; DNS and authentication codes indicate different fixes.

### Atlas CLI / tooling note
This environment currently has **no Atlas CLI, no `mongosh`, and no Atlas API
credentials configured**, so cluster creation and network/user setup must be done
manually in the Atlas web UI (or by installing and authenticating the Atlas CLI
with your own credentials). The verification script above removes the `mongosh`
requirement for replica-set/transaction checks.

## 5. Environment variable reference

Backend (see `backend/.env.example`): `MONGODB_URI`, `MONGODB_DATABASE`,
`PORT`, `CORS_ORIGIN` (comma-separated), `JWT_SECRET`, `JWT_REFRESH_SECRET`
(>=32 chars, different), email settings (`EMAIL_HOST`, `EMAIL_PORT`,
`EMAIL_USER`, `EMAIL_PASS`), `CLIENT_URL` or `FRONTEND_BASE_URL`, and Mongo
pool/timeout tuning. Email delivery must be configured before customer
registration is enabled; verification links expire after 24 hours. Never expose
email credentials or JWT secrets to the frontend.
Test-only: `MONGODB_URI_TEST`, `MONGODB_DATABASE_TEST=jojohub_test`,
`MONGODB_TEST_EXPECTED_HOST` (enforced by `mongoTestConfig.js`).

Frontend (see `frontend/.env.example`): public `VITE_API_BASE_URL`,
`VITE_SITE_URL`, `VITE_CATALOG_MODE`, and any client-side maps/provider keys.
Do not place server-side credentials in `VITE_*` variables.

`VITE_API_BASE_URL` is the backend URL used by the browser. `CORS_ORIGIN` is a
comma-separated list of frontend browser origins allowed by the backend; set it
only in the backend environment, never from a frontend variable.

## 6. Email verification

- Configure and verify email delivery before enabling customer registration.
- In production, set `NODE_ENV=production`, `EMAIL_HOST`, `EMAIL_PORT`,
  `EMAIL_USER`, `EMAIL_PASS`, and `FRONTEND_BASE_URL` (or `CLIENT_URL`) in the
  backend host environment. Production startup now fails with a named
  configuration error if required SMTP credentials or an HTTPS frontend origin
  are missing or invalid. `CORS_ORIGIN` must include that exact frontend origin.
- Set `CLIENT_URL` or `FRONTEND_BASE_URL` to the canonical HTTPS frontend
  origin so emailed links return to `/verify-email`.
- Test new registration, unverified login rejection, link expiry, successful
  verification, and resend behavior with a dedicated staging account.
- Customers cannot obtain a login session until their email is verified.
- Signup reports success only after SMTP reports the requested recipient as
  accepted. This confirms SMTP handoff, not inbox placement; use the mail
  provider's delivery/bounce logs and check spam folders when mail is missing.
- SMTP connection, greeting, and idle socket waits are bounded to 10s, 10s, and
  15s; the frontend allows up to 60s for registration so it can return a clear
  delivery error instead of abandoning the request early.
- Render Free web services block outbound ports 465 and 587, and Render blocks
  port 25 on all plans. A `ETIMEDOUT` connection error on a blocked port cannot
  be fixed by retrying or changing credentials. Use a provider-supported SMTP
  submission port that Render permits (commonly 2525, with STARTTLS required),
  upgrade the Render service plan, or use an email provider's HTTPS API.
- Gmail's `smtp.gmail.com` setup uses ports 465 or 587 for authenticated TLS;
  both are blocked from Render Free services. Do not change Gmail to port 2525
  unless Google explicitly supports it for the account and service being used.
- For Gmail on a paid Render service, use port 465 for implicit TLS. Set the
  full account address as `EMAIL_USER` and a Google app password as `EMAIL_PASS`
  (with 2-Step Verification enabled). Keep the replacement app password only
  in Render's environment settings; do not commit it or put it in frontend
  variables.
- Registration logs contain only sanitized SMTP diagnostics such as the error
  code, SMTP response code, and command. Never log SMTP credentials, recipient
  addresses, message bodies, or full SMTP responses.
- Use those diagnostics to narrow delivery failures: `EAUTH`/535 usually means
  invalid SMTP credentials or provider authentication policy; connection and
  timeout codes point to host, port, TLS, or outbound-network settings; 550/553
  responses commonly indicate sender or recipient policy rejection. Port 465
  uses implicit TLS; port 587 uses STARTTLS negotiation.

## 7. Domain and DNS (future, not executed)

- Frontend: `staging.jojohub.<domain>` (Vercel) — CNAME to Vercel target.
- Backend: `api-staging.jojohub.<domain>` — A/ALIAS to host.
- SSL: auto-provisioned by Vercel and the backend host; enforce HTTPS.
- Set `CORS_ORIGIN` to the frontend origin; cookies use `secure` in production.

## 8. CI / test workflow

`.github/workflows/ci.yml` runs on push/PR:
- Frontend: `npm ci`, ESLint, `npm test`, `npm run build`.
- Backend: provisions an ephemeral single-node MongoDB replica set (throwaway
  local credentials), then `npm test`.
CI never deploys, never uses production credentials, never touches production
data, and never enables real transactions.

## 9. Health-check documentation

- Liveness: `GET /api/health/live` → `{status:"ok", api:"available"}`.
- Readiness: `GET /api/health` → 200 `{status:"ok", database:"connected"}` or
  503 `{status:"degraded", database:"disconnected"|"unreachable"}`. No internal
  details or secrets are returned.

## 10. Backup and recovery

- Enable Atlas continuous backup / PITR on the staging cluster.
- Documented restore: restore to a new cluster, repoint `MONGODB_URI`, redeploy.
- Log retention: ship host stdout to the platform log sink; set a retention
  window (e.g. 7–30 days for staging).
- Monitoring: alert on readiness failures, 5xx rate, and DB connection errors.
- Incident response: rotate secrets, redeploy, restore from backup if data loss.

## 11. Staging deployment checklist

Customer: registration, email verification, unverified login rejection, resend,
browse, cart, checkout restrictions
(no real submission), account settings, order history, support tickets.
Admin: login, RBAC, dashboard, products, orders, suppliers, refunds, disputes,
payment reconciliation, settings, audit history.
Infra: DB connected, replica set PRIMARY, transaction tests pass, API health 200,
frontend build, SSL, CORS, error handling. Use test accounts and simulated data
only — perform no real transactions.

## 12. Production deployment prerequisites

Production Mongo cluster (replica set), production SMTP provider, production
secrets, domain + SSL, approved owner gates A-01..A-04. Immutable
safeguards remain disabled until separately authorized.

## 13. Known limitations

- 5 backend transaction tests require a replica set; on standalone MongoDB they
  fail with code 20 (environment-dependent, not app defects).
- Backend must run on a persistent host (not edge/serverless) for pooled
  connections and transactions.
- No live payments/fulfillment/uploads/order submission (by design).