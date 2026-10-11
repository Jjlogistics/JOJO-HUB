# JOJO HUB backend readiness

## Current state

The React/Vite frontend provides browsing, development sample catalog data, a local cart and wishlist, Firebase Authentication, owner-scoped profile/address services, profile and address editing, and address-first checkout display. The verified production catalog is empty. `VITE_CATALOG_MODE=development` is the default and its USD prices are explicitly sample values; production mode selects only verified NGN catalog records. Checkout currently does not create an order, reserve stock, start a payment, or confirm a purchase. Account order and review pages correctly show unavailable states.

Firebase web configuration (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`) is public client configuration, not a server secret. `VITE_SITE_URL` must remain unset until the production domain is confirmed. `.env.local` is ignored by Git; never place service account credentials, private API keys, or payment secrets in `VITE_*` variables or browser code. Values are not printed in this audit.

## Firestore access policy

`firestore.rules` allows authenticated owners to read their own profile and address subcollection. Profile creation binds the document UID and email to the authenticated token; profile updates preserve UID, email, and creation time and restrict changes to editable fields. Address writes are owner-scoped, field allow-listed, and bounded in length. All other paths are denied by the absence of a grant, with explicit denials for future order and review collections. The bundled catalog is not a Firestore collection and is not public through Firestore rules.

The client attempts to maintain one default address with batched updates. This is a convenience invariant, not an authorization boundary: Firestore rules cannot generally enumerate an arbitrary address subcollection to enforce a global single-default constraint. Address ownership is enforced by the path UID and authenticated UID, independent of the default flag. Never use a default flag to grant access or infer identity.

Rules in this repository are not evidence of deployment. Before production, inspect the target Firebase project and deploy only after a reviewed change plan; this audit did not deploy rules or change Firebase settings. Rule changes that add profile email/token consistency may require an authenticated user to refresh their token after changing their Firebase Auth email.

## Intended trusted order model

Create orders only through an authenticated callable/HTTPS Cloud Function or equivalent trusted server endpoint. The server must re-read the authoritative verified catalog, validate every product/variant and quantity, check current supplier/inventory eligibility, validate required personalization (including sender name and the 30-word flower note limit), calculate NGN prices, shipping and totals, and snapshot the accepted address. It must reject unverified products and unsupported destinations. Never accept browser-supplied price, discount, subtotal, fee, total, stock, ownership, payment state, or verified-purchase claims as authoritative.

Suggested `orders/{orderId}` server-owned document:

```text
orderId: string (document ID)
customerId: authenticated UID
items: [{ productId, variantSelections, quantity, personalization,
          trustedUnitPriceMinor, lineTotalMinor, catalogCurrency: "NGN" }]
currency: { catalog: "NGN", payment: "NGN" | "USD" | "EUR" | null }
shippingAddress: immutable validated snapshot
shippingFeeMinor: integer (NGN 500000 kobo; fee policy must define minor units)
subtotalMinor: integer (NGN minor units)
totalMinor: integer (in payment currency, after a verified conversion policy)
delivery: { method, category, estimateMin, estimateMax, estimateUnit,
            estimateIsGuarantee: false }
status: "pending_payment" | "paid" | "processing" | "shipped" | "delivered" | "cancelled"
payment: { status, method, provider, providerReference,
           verifiedAt, verificationEventId }
createdAt: timestamp
updatedAt: timestamp
```

Use integer minor units and define currency-specific precision explicitly. The illustrative NGN fee above is ₦5,000 expressed in kobo; do not infer a non-NGN conversion. Persist the original catalog amount/currency and payment amount/currency separately. If no verified conversion source and freshness policy exists, reject a non-NGN payment amount rather than inventing a rate. Keep provider secrets in server-side secret storage. Client rules should allow a customer to read only their own order, and never create or update orders, payment facts, totals, status, references, or verification timestamps. Admin/service-account access bypasses Firestore rules and must be protected independently.

Payment initiation and provider callbacks/webhooks run on the trusted backend. Verify signatures and provider status server-to-server, make webhook processing idempotent, and only then update payment/order status and inventory. For reviews, backend eligibility must derive from a delivered, genuinely paid order line; clients must never set `verifiedPurchase`. Review submission/moderation and public review projection need separate policies.

## Business and checkout constraints

- Standard delivery estimates: 7–10 working days to USA addresses, 10–15 working days outside the USA.
- Fresh flowers, pizza and drink, and dinner boxes: same-day/next-day estimates only in the USA and Canada. Cakes: 2–4 days only in the USA and Canada. All estimates are not guarantees and require live serviceability confirmation before sale.
- Flat shipping fee: ₦5,000, shown after the delivery address is entered. It is currently frontend display behavior only.
- Flowers require sender name and allow an optional note of at most 30 words. Cakes require sender name. Personalization must be retained in the eventual trusted order snapshot.
- Bank transfer is intended only for Nigeria-registered customers. Intended methods are cards, eligible bank transfer, USDT, BTC, and ETH; none is represented as integrated or verified.
- NGN is the base catalog currency. NGN/USD/EUR can be display preferences; no exchange rate is configured, and no rate may be invented.
- Sample catalog products/prices remain development-only. A visible unverified product is not purchasable. Verified production records and supplier/inventory sources must remain separate from sample data.

## Validation and remaining launch blockers

`firebase.json` points at `firestore.rules` and configures local Auth, Functions, and Firestore emulators. Rules and callable integration suites are configured under `functions/test/`; they are not enforcement evidence until run successfully. Static tests that inspect source text do not prove that Firestore enforces a policy. Browser layout, keyboard and assistive-technology checks at 320, 375, 768 and 1440 px remain manual if browser tooling is unavailable.

Before real customer orders: establish a verified NGN catalog and inventory source; implement and audit the trusted order endpoint, address/personalization validation, shipping/serviceability, and customer-scoped order reads; select and integrate payment provider(s) with server-side verification and idempotency; define exchange rates and payment currency policy; enforce review eligibility; deploy reviewed rules; decide retention/privacy/refund/support/legal policies; confirm production domain and canonical URL; test the full flow in provider and Firebase staging environments; and run dependency/security review. Build success alone is not launch readiness.

## Product catalog administration status

The product schema is implemented client-side in `src/data/productSchema.js`. NGN prices use integer kobo (`priceKobo`), publication validation requires a verified price and availability timestamp, complete image alt text, a valid category/slug, and valid variant identifiers. Variant price overrides require their own verified status and timestamp. Tracked quantities are non-negative integers; unknown quantities remain null/untracked rather than being invented. Draft defaults contain no price or stock claims.

`/admin/catalog` checks the Firebase ID token's `catalogAdmin` custom claim and reads records through an authenticated callable that also checks the current Firebase Auth user record. The separate operator CLI uses Firebase Admin SDK `setCustomUserClaims`, after an operator is authorized by Google Cloud IAM. It validates a target Firebase Auth UID by loading the user, supports grant/revoke, and merges the `catalogAdmin` key while preserving other current claims. It does not accept emails or expose an HTTP claim-management endpoint. No real administrator has been provisioned. Product callable operations independently validate allow-listed fields, require separate explicit price and availability source-review attestations, and create server-derived audit identity/timestamps and revisions. The write callables are not linked from the UI. Direct client product writes remain explicitly denied in the current rules, so customers and claimed admins cannot bypass callable validation through the Firestore SDK.

Firebase Admin SDK operations bypass Firestore Security Rules. The callables use Admin SDK Auth to check that the caller is signed in, the ID token has `catalogAdmin: true`, and the current Auth user record still has that claim. Catalog reads and writes use Admin SDK Firestore, so each callable also validates operation-specific payloads, rejects client-supplied trusted fields, derives audit identity and timestamps from the authenticated UID and server clock, and enforces slug uniqueness and optimistic revision/status checks inside Firestore transactions. Unknown exceptions return a generic internal error while logs include only an error code. The Functions runtime identity therefore needs Firestore product/index read/write access and Firebase Authentication user-get permission. Claim provisioning uses separate human operator ADC credentials with Firebase Authentication user get/update IAM permissions; no Admin SDK credential or private key is in the frontend.

Price and inventory source URLs/IDs are references, not independently fetched proof. The server now requires an explicit `priceEvidenceReviewed: true`, `availabilityEvidenceReviewed: true`, or variant price review flag from an authorized catalog admin before it records an `admin-attestation-v1`. The callable records who attested and when. This is an operator attestation, not external source verification; operators must inspect authoritative source data before making the attestation. No evidence or product data is fabricated by the backend.

### Manual administrator bootstrap

1. An authorized project owner grants a dedicated operator identity only `firebaseauth.users.get` and `firebaseauth.users.update` on the intended Google Cloud project (prefer a custom IAM role over broad project Owner/Admin grants). Google lists these as Firebase Authentication IAM permissions.
2. The operator installs `frontend/functions` dependencies, selects the intended project using `GOOGLE_CLOUD_PROJECT`, and runs `gcloud auth application-default login` as that IAM-authorized Google identity.
3. From `frontend/functions`, run `npm run provision:catalog-admin -- <firebase-auth-uid> grant --confirm`. The script looks up the target user by UID, merges `catalogAdmin: true` into existing custom claims, and logs the UID only. To revoke, use `revoke` in place of `grant`. Run one claim change at a time and route all claim updates through this operator workflow: Firebase's `setCustomUserClaims` replaces the whole map and has no compare-and-swap, so a concurrent independent claim writer could overwrite a claim changed after this script reads it.
4. The target user refreshes their Firebase ID token or signs in again to receive updated claims. The callable checks current Auth state as well as token state, so a revoked claim in a stale token cannot keep using server operations. Direct Firestore reads of private drafts are not allowed; the admin list is callable-backed.

This is a manual operator workflow, not a first-admin automation. Do not run it until the project and target UID have been reviewed by the project owner. No admin claim or production configuration was changed as part of this work.

Firebase Storage is not configured. Product imagery supports existing local public asset paths and HTTPS URLs as references only; there is no upload action or upload-success state. `verifiedProducts.js` remains the only production storefront source and is empty; Firestore admin records are not yet connected to shop browsing. Admin UI write controls remain unavailable until callable/rule integration passes the emulator suite. The existing development sample catalog stays in its separate Vite alias and is never a production fallback.

Backend pure-domain/claims tests run with Node's built-in test runner. The Firestore rules suite uses `@firebase/rules-unit-testing`; `functions/test/functions.emulator.test.js` exercises authenticated/unauthenticated callables, explicit evidence attestations, publication/archive, current-claim revocation, and claim merging against local emulators. Run `npm install` in `functions/`, then `npm run test:emulators` there. Dependencies were unavailable during this audit because npm registry access returned `EACCES`; Firebase CLI and Functions dependencies were absent, so neither emulator suite was executed. Do not treat these configured but unrun suites as passed. `npm run test:rules` remains available for a Firestore-only run.
