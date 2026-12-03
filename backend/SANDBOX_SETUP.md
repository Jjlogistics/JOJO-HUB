# JOJO HUB MongoDB/JWT sandbox setup

This guide covers isolated local integration testing. It does not configure or connect to a production database, process payments, submit customer orders, purchase from suppliers, or book shipments.

## Environment configuration

Use ignored local environment files. Copy `backend/.env.example` to `backend/.env` and set:

- `MONGODB_URI` and `MONGODB_DATABASE` to an approved non-production development database.
- The database user in `MONGODB_URI` needs the built-in `readWrite` role on
  `MONGODB_DATABASE`; `dbAdmin` alone cannot read or write application documents.
- `MONGODB_URI_TEST` to a separate test MongoDB target; its database must be `jojohub_test`.
- `MONGODB_DATABASE_TEST=jojohub_test`.
- `MONGODB_TEST_EXPECTED_HOST` to the independently verified test host.
- `JWT_SECRET` and `JWT_REFRESH_SECRET` to independent, randomly generated values of at least 32 characters.
- AliExpress credentials only in the backend environment when supplier API access is explicitly approved. Never expose them through `VITE_*` variables.

Do not reuse the regular MongoDB URI for tests. The test target must use a dedicated database user limited to `jojohub_test`. The sandbox launcher verifies the URI, database, host, authenticated user, and effective database privileges before opening its API listener.

Frontend values belong in `frontend/.env.local`, copied from `frontend/.env.example`. `VITE_*` values are public build-time configuration; keep MongoDB credentials, JWT secrets, and private provider keys exclusively on the backend.

## Running the isolated catalog API

From `backend/`, run:

```powershell
node scripts/start-sandbox-catalog-api.js
```

The launcher binds to `127.0.0.1`, requires `NODE_ENV` not to be `production`, and connects only to the validated `jojohub_test` target. It creates fresh process-local JWT secrets for the sandbox session and closes the shared MongoDB connection when stopped.

The launcher is not a substitute for inspecting the target cluster and user role. If the test database identity or privileges cannot be independently confirmed, do not connect.

## Catalog fixtures

Fixture creation and cleanup scripts require the dedicated test target and privilege checks. Review the intended fixture operation and its confirmation requirements before running any script. Cleanup is separate from startup; starting the API does not delete database data.

## Safeguards

Server-side safeguards remain authoritative and cannot be changed through frontend settings:

- Live payment processing and real money movement are disabled.
- Real customer order submission is disabled.
- Supplier purchasing, automatic supplier ordering, and shipment bookings are disabled.
- File uploads are disabled.

Never commit `.env` files, tokens, database URIs, passwords, private API keys, or generated credentials.
