# JOJO HUB

JOJO HUB is a React 19 and Vite marketplace frontend. It uses React Router, Lucide icons, Firebase Authentication, Cloud Firestore, and `react-helmet-async`. Page routes are lazy-loaded and global cart, wishlist, authentication, and currency state are provided through React context.

## Local development

1. Install dependencies with `npm ci`.
2. Copy `.env.example` to `.env.local` and fill in the Firebase web-app configuration values.
3. Set `VITE_SITE_URL` only after the production domain is confirmed. Without it, absolute canonical, Open Graph, and organization URLs are omitted.
4. Run `npm run dev`.

`.env.local` and other local environment files are excluded by `.gitignore`. Never commit them.

## Current implementation

- The frontend includes the homepage, product/category browsing, URL-driven shop filters, product details, local cart and wishlist persistence, authentication screens, profile and saved-address flows, and an address-first checkout form.
- Currency selection supports NGN, USD, and EUR. `exchangeRateService.js` currently returns an empty rate table, so conversion is unavailable and prices fall back to each catalog entry's stored currency.
- Shipping is configured as a flat NGN 5,000 and appears in checkout only after address entry. Delivery estimates and special-delivery eligibility are frontend evaluations; they are not live carrier/serviceability checks.
- `VITE_CATALOG_MODE=development` selects `src/data/developmentProducts.js`; its USD values are stored as `samplePrice`, separate from NGN pricing fields, and the shared notice says no order/payment can be submitted. `VITE_CATALOG_MODE=production` selects only records in `src/data/verifiedProducts.js` that are published and have verified NGN pricing plus a verified inventory state and timestamp. That production list is currently empty, so it cannot display sample records by accident.
- The product schema has NGN base and variant prices, supplier identifiers, pricing status/timestamp, source-backed inventory status, images, personalization, and delivery classification. Development records have null/unverified NGN and inventory values; they are not connected to suppliers. A verified NGN catalog and inventory source is required before live sales.
- The checkout currently collects delivery details and calculates a display summary. There is no payment initiation, trusted payment verification, order persistence, order history, or real purchase confirmation. Do not treat cart or checkout as a completed purchase flow.
- Firebase client services cover authentication, profiles, and saved addresses. Firestore rules scope profiles and addresses to their owner, expose only published catalog products with verified NGN price and availability evidence, and deny direct catalog writes, orders, and reviews. Trusted catalog callables live in the separate `functions/` package. These rules have not been confirmed deployed against the live project.
- Reviews are not persisted or available from a verified-purchase system. The UI does not show review counts or testimonials.
- `/about`, `/how-it-works`, `/contact`, `/terms`, and `/special-delivery` explain the current marketplace scope and limits. Contact submission is not available because no verified destination or message service is configured. Account orders and reviews show honest unavailable states; settings provides the existing NGN/USD/EUR preference without fabricated conversions.

## Business inputs still required

- A source of current NGN product and variant prices, product images, supplier availability, and inventory.
- A trusted exchange-rate source and freshness policy for display-only USD/EUR conversion.
- Confirmed production domain, legal terms, support contact details, and approved operational claims.
- Payment-provider, settlement-currency, and country-support decisions for cards, eligible Nigeria bank transfer, USDT, BTC, and ETH.
- Backend design for trusted order pricing, payment/webhook verification, stock changes, review eligibility, file uploads, retention, and unpaid-order expiry.
- A verified support destination and protected contact-message submission service. Secure order storage, user-scoped order reads, payment verification, and verified-purchase review storage/moderation are also required before those account services can show real activity.

## Quality commands

Run the scripts defined in `package.json`:

- `npm test`
- `npm run lint`
- `npm run build`
- `npm audit`
- `cd functions; npm install; npm test` for backend domain and claim logic tests.

## Firestore rules emulator

The `functions/` package declares `@firebase/rules-unit-testing`, `firebase-tools`, and a callable integration suite; `firebase.json` configures local Auth, Functions, and Firestore emulators. Install backend dependencies with `cd functions; npm install`, then run `npm run test:emulators` from that folder. It uses only a `demo-` project ID and local emulators. Dependencies are not installed in this workspace because npm registry access was rejected. The older `src/services/firestoreRules.test.js` test checks source text only and is not enforcement evidence. See [BACKEND_READINESS.md](./BACKEND_READINESS.md) for claim provisioning, catalog validation, and remaining blockers.

## Environment variables

See `.env.example` for variable names and descriptions. The Firebase web-app values are public client configuration. `VITE_SITE_URL` should only be set after the production domain is confirmed. Never add service-account, payment-provider, or other private server credentials to frontend variables. `.env.local` is ignored by Git; do not paste its values into logs or reports.

## Product catalog administration

The development build continues to use the sample catalog. The production storefront still reads only the bundled `verifiedProducts.js` list, which is empty; it does not fall back to samples. The `/admin/catalog` screen reads Firestore records through an authenticated callable for a user carrying the server-issued Firebase custom claim `catalogAdmin: true`. Claim grant/revoke is a local operator CLI using Application Default Credentials and project IAM; there is no public claim-setting endpoint. The screen is unavailable to ordinary accounts.

Firestore permits public direct reads only for records with `status: "published"`, verified NGN price (`priceKobo`, integer kobo), and admin-attested price and availability evidence. The backend requires an explicit source-review attestation from the authorized catalog operator; references are not independently fetched or verified. Admin reads of drafts and archived records use a callable that checks both the token claim and the current Auth user record; direct client reads do not bypass public rules. Admin SDK callables for create/update/publish/archive independently validate inputs and derive audit identity, timestamps, and revisions. These callables are not connected to the UI yet, and `firestore.rules` continues to deny all direct product writes. The browser cannot grant claims. Firebase Storage is not initialized; image entries can refer to local public assets or HTTPS URLs, but uploads are not available.

Frontend schema validation and money parsing live in `src/data/productSchema.js`. Backend validation and operations live in `functions/src/catalogDomain.js`; run backend unit tests with `cd functions; npm install; npm test`. The local operator bootstrap is `npm run provision:catalog-admin -- <firebase-auth-uid> <grant|revoke> --confirm` from `functions/`. It requires `gcloud auth application-default login` and `GOOGLE_CLOUD_PROJECT` set to the intended project by a trusted operator with Firebase Authentication user read/update IAM permissions. No account is provisioned by this project. Before connecting admin write controls, run emulator rule tests, install Functions dependencies, verify Functions integration in the emulator, and complete a security review. The production storefront remains the empty verified bundle until that work is complete. Do not add products with invented price, supplier, or stock information.
