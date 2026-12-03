# JOJO HUB — Architecture Overview

## Backend (Express MVC + repositories + services)

Layers (request flows controller → service → repository → MongoDB):

- `src/config/` — env validation (Zod), database connection, Firebase Admin SDK, index initialization.
- `src/middleware/` — JWT admin auth, Firebase customer auth, RBAC (`requirePermission`/`requireRole`), CSRF, error handler, activity logging.
- `src/controllers/` — thin HTTP request handlers; business logic lives in services.
- `src/services/` — business logic (auth, cart, checkout, orders, order expiry, payments, refunds, disputes, suppliers, tickets, settings).
- `src/repositories/` — `BaseRepository` plus collection repositories; all direct MongoDB access.
- `src/models/` — document schemas/validators and public projections (e.g. `toPublicProductProjection`).
- `src/routes/` — Express route definitions, each wired to a controller with applicable middleware.

## Frontend (React 19 + Vite SPA)

- `src/pages/` — route pages; `pages/admin/` for admin screens.
- `src/components/` — reusable UI split by domain (account, admin, auth, cart, checkout, common, feedback, forms, home, layout, navigation, product, seo, shop).
- `src/context/` — auth, currency, language, notification, app-state providers.
- `src/hooks/` — `useAuth`, `useAppState`, `useCurrency`, `useSavedAddresses`.
- `src/services/` — API clients (`apiClient`, `authService`, `orderService`, `cartApiService`, etc.).
- `src/utils/` — validation, formatters, pricing, shipping, cart merge.
- `src/i18n.js` — i18next (en + fr).

## API contract

Frontend services and backend controllers agree on request/response formats, field names, status values, permissions, validation rules, and error handling. Responses use a consistent `{ data, error, pagination }` shape; errors return `{ error: { code, message } }`.

## Authentication architecture

- Customers: Firebase email/password + Google, verified via Firebase Admin SDK token verification; MongoDB customer profiles provisioned on login.
- Admins: JWT + RBAC permission system. Every admin route requires JWT authentication + RBAC; customers cannot access other customers' records.

## Admin RBAC

- `requirePermission(permission)` — enforces a named permission on the admin's role.
- `requireRole(...roles)` — enforces one or more admin roles.
- `requireSuperAdmin` — shorthand for the SUPER_ADMIN role.

## Immutable safeguards (server-enforced, cannot be overridden)

1. Live payment processing
2. Real money movement
3. Real supplier purchasing
4. Automatic supplier ordering
5. Real shipment bookings
6. File uploads
7. Real customer order submission

Payment reconciliation does not modify actual payment records. Refund approval does not move money. Firebase authentication is unchanged.

## Business rules (preserved)

- Standard shipping ₦5,000; USA 7–10 business days; international 10–15 business days.
- Special delivery ₦5,000 per qualifying cart line; flowers/pizza/dinner/cakes restricted to USA & Canada; cakes 2–4 days.
- USD default; USD/EUR/NGN display currencies; bank transfer restricted to Nigerian-registered customers.
- Unpaid orders expire after ~48 hours.

## Known limitations

- Backend transaction-dependent tests require a MongoDB replica set; standalone MongoDB fails them with `code 20`. See `docs/TEST_DATABASE.md`.
- The full frontend Vitest suite runs serially and takes several minutes; run focused suites with `npx vitest run <path>` while iterating.
- No secrets are hardcoded; `.env` files are gitignored (only `.env.example` committed).
