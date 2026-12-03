# JOJO HUB backend readiness

## Architecture

The frontend communicates with the Express API, which uses MongoDB for application data. Customer and administrator sessions use JWT access and refresh tokens in separate HttpOnly cookies. Mutating requests use CSRF protection, and administrator routes enforce server-side RBAC permissions. Firebase authentication, Firebase client SDKs, and Firebase-backed data flows are not part of the active application.

The backend environment template is `backend/.env.example`; frontend public configuration is documented in `frontend/.env.example`. MongoDB URIs, JWT signing secrets, AliExpress credentials, and other private provider credentials must remain in the backend environment. Values prefixed with `VITE_` are public and must never contain secrets.

## Catalog and AliExpress

- Production catalog data is read from the MongoDB-backed catalog API. API failures are surfaced to the customer rather than silently replaced with sample products.
- Development sample catalog data is labeled as sample content.
- AliExpress search, product details, OAuth callbacks, and draft imports are routed through backend REST endpoints. The frontend displays normalized API results; provider credentials remain server-side.
- AliExpress integration calls can reach the provider's live API host. Sandbox mode is only a configuration label, not a provider-side sandbox. Keep AliExpress credentials unset until live supplier access is explicitly approved.

## Safeguards

The backend remains authoritative for these disabled operations:

- Customer order submission
- Payment processing and real money movement
- Supplier purchasing and automatic supplier ordering
- Shipment bookings
- File uploads

Frontend controls and environment variables cannot override these server-side safeguards. Catalog administration only edits drafts; publishing and verification remain separate protected operations.

## Local checks

From `backend/`, run `npm test`. From `frontend/`, run `npm run lint`, `npm test`, and `npm run build`. Integration tests that connect to MongoDB require a separately configured, non-production test database and a dedicated user restricted to `jojohub_test`; see [SANDBOX_SETUP.md](../backend/SANDBOX_SETUP.md).

Do not use production credentials or data for local tests. Never commit environment files, access tokens, refresh tokens, database URIs, or provider secrets.
