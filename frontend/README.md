# JOJO HUB frontend

JOJO HUB is a React 19 and Vite application. Customer, admin, catalog, and supplier data flows through the Express API backed by MongoDB. Firebase client functionality has been removed.

## Local development

1. Install dependencies with `npm ci`.
2. Copy `.env.example` to `.env.local` and configure `VITE_API_BASE_URL`.
3. Keep private credentials in the backend environment only. Frontend `VITE_*` values are public build-time configuration; do not put MongoDB credentials, JWT secrets, supplier secrets, or private API keys there.
4. Run `npm run dev`.

The app uses HttpOnly JWT access/refresh cookies for customer and administrator sessions. Mutating API requests use CSRF protection. Administrator endpoints additionally require server-issued RBAC permissions. The frontend does not store bearer or refresh tokens in local storage.

## Catalog and suppliers

- Development uses clearly identified sample catalog data.
- Production catalog data is loaded from the MongoDB-backed public catalog API; API errors are surfaced rather than replaced with sample products.
- The admin catalog reads and edits drafts through protected MongoDB API endpoints. Draft edits require the explicit sandbox environment configuration and product-write permission; they do not publish products or create verification evidence.
- AliExpress search, product details, OAuth callbacks, and draft imports use the backend REST API. Keep AliExpress credentials and private callback secrets in the backend `.env`; configure only the frontend API base URL and public redirect URL in the frontend environment.

## Safeguards

Real customer order submission, payment processing, money movement, supplier purchasing, automatic supplier ordering, shipment bookings, and file uploads remain disabled. Frontend controls cannot override the server-side safeguards.

## Commands

- `npm run lint` — ESLint
- `npm test` — Vitest suite
- `npm run build` — generate the sitemap and create a production Vite build

Set `VITE_SITE_URL` only after the production domain is confirmed. `.env.local` is ignored by Git; do not paste local environment values into logs or reports.
