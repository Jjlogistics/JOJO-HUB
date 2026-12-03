# JOJO HUB — Agent / Contributor Quick Reference

## Repository layout

```
backend/            Express (Node 22+) MVC API
  src/
    config/         env validation (zod), MongoDB connection, index init
    controllers/    HTTP request handlers (thin; business logic in services)
    middleware/     JWT auth, RBAC, CSRF, error handler, activity log
    models/         MongoDB document schemas/validators + public projections
    repositories/   BaseRepository + collection repositories
    routes/         Express route definitions
    services/       business logic (auth, cart, orders, payments, refunds, etc.)
    utils/          auth tokens, validation, cart lines
  test/             Node --test suite
frontend/           React 19 + Vite SPA
  src/
    pages/          route pages (+ admin/)
    components/     reusable UI
    context/        auth, currency, language, notification providers
    hooks/          useAuth, useAppState, useCurrency, ...
    services/       API clients (apiClient, newAuthService, orderService, ...)
    utils/          validation, formatters, pricing, shipping
    i18n.js         i18next (en + fr)
  .env.example      frontend env template
```

## Key commands

### Backend (`backend/`)
- `npm start` — run server
- `npm run dev` — watch mode
- `npm test` — `node --test test/**/*.test.js`
- `npm run indexes:test` — initialize test indexes

### Frontend (`frontend/`)
- `npm run dev` — dev server
- `npm run lint` — ESLint
- `npm run build` — production Vite build (includes sitemap)
- `npm test` — Vitest suite (serial; ~several minutes)

## Test databases

- Backend test DB: `jojohub_test` (see `docs/TEST_DATABASE.md`).
- Transactions require a MongoDB replica set; standalone MongoDB fails `session.transaction.test.js` with `code 20`.

## Immutable safeguards (must remain disabled)

1. Live payment processing
2. Real money movement
3. Real supplier purchasing
4. Automatic supplier ordering
5. Real shipment bookings
6. File uploads
7. Real customer order submission

These are enforced server-side and cannot be overridden by admin settings, env vars, frontend controls, or alternative routes.

## Authentication

- Customers: MongoDB-backed email/password accounts with JWT access/refresh cookies.
- Admins: separate JWT cookies + RBAC permission system (`requirePermission`, `requireRole`).
- Browser state is restored from Express APIs; admin and customer sessions use separate cookies.

## Business rules (preserved)

- Standard shipping ₦5,000; USA 7–10 business days; international 10–15 business days.
- Special delivery ₦5,000 per qualifying cart line; flowers/pizza/dinner/cakes restricted to USA & Canada; cakes 2–4 days.
- USD default; USD/EUR/NGN display currencies; bank transfer restricted to Nigerian-registered customers.
- Unpaid orders expire after ~48 hours.

## Security notes

- No secrets hardcoded; `.env` files are gitignored (only `.env.example` committed).
- Frontend build must not contain server credentials.
- Production error messages return generic `INTERNAL_ERROR`; details logged server-side only.
- Every admin route requires JWT authentication + RBAC; customers cannot access other customers' records.
