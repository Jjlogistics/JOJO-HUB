# MongoDB catalog API

## Current boundary

The Express API reads customer-visible catalog projections from MongoDB. Public projections omit supplier credentials, private evidence, audit identities, revisions, option SKUs, and inventory quantities. Invalid records fail validation instead of being silently represented as customer data.

Customer sessions use MongoDB-backed email/password accounts and signed JWT access/refresh tokens in HttpOnly cookies. Refresh rotation is server-side. Administrator sessions use distinct cookies and require RBAC permissions. Mutating requests are protected by CSRF tokens and Origin/Referer validation. Helmet is enabled in the Express application.

The frontend loads production catalog records through the API and surfaces API failures without substituting sample products. Development-only sample catalog data remains separate. Admin catalog operations use protected API endpoints and can edit basic draft fields only in an explicitly configured sandbox; publication and evidence attestation are separate server-side operations.

## AliExpress integration

AliExpress search, details, OAuth callback, and draft import are exposed through the authenticated admin REST API. API base URLs, credentials, and OAuth secrets belong in the backend `.env` file. Frontend configuration contains only the API base URL and public redirect URL. Imported products remain drafts for review; no supplier purchasing is performed.

## Controlled verification

1. Use an isolated MongoDB test or sandbox database. Do not point tests at production data.
2. Configure required MongoDB and JWT values through the backend environment file; never expose server credentials through `VITE_*`.
3. Configure `VITE_API_BASE_URL` for the frontend and use the provided `.env.example` templates.
4. Verify public catalog projection, product/category lookup, pagination, empty data, invalid records, and safe API error handling.
5. Verify customer registration/login, access-token expiry, refresh rotation/reuse rejection, logout, CSRF, admin/customer cookie isolation, and RBAC denial for unauthorized roles.
6. Verify AliExpress response normalization and draft imports using mocked responses; do not make real supplier purchases.

## Disabled operations

Real order submission, payment processing, money movement, supplier purchasing, automatic supplier ordering, shipment bookings, and uploads remain disabled. No environment variable or frontend control can enable those operations.

## Validation commands

- Backend: `npm test`
- Frontend: `npm run lint`, `npm test`, and `npm run build`
