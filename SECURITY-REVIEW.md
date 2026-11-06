# JOJO HUB Staged Security Review

Review scope: staged backend and frontend changes at the `main` baseline review.

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | CRITICAL | backend/src/config/env.js | 9-11 | JWT access and refresh secrets accept publicly known fallback values in every environment, allowing token forgery if production environment variables are omitted. | 10/10 |
| 2 | HIGH | backend/src/services/authService.js | 62-64 | Refresh handling does not verify that the verified JWT has the required refresh-token type claim. | 9/10 |

## Required remediation

- Remove JWT fallback defaults and require secret configuration at startup.
- Apply production strength and absence checks to both access-token and refresh-token secrets.
- Validate the refresh-token `type` claim before accepting or rotating a refresh token.
- Re-run authentication security tests after remediation.

## Confirmed security controls

- Firebase Admin is restricted to the approved sandbox and emulator projects.
- Firebase bearer verification checks revocation status, audience, issuer, UID, email verification, current user status, and email consistency.
- Firebase provisioning is not mounted and is isolated from legacy authentication.
- Database integration tests require `MONGODB_URI_TEST` and enforce the `jojohub_test` database.
- The staged frontend order-expiry handler and payment webhook enforce runtime project isolation.
- Preview order creation and payment initiation remain disabled.
- No exposed private key, credential value, real connection string, or secret value was identified in the staged changes.

## Commit suitability

The staged changes are **not suitable for a commit until the JWT secret configuration issue is remediated**.

This review was read-only with respect to application/database operations. Stated test results from earlier verified runs are not being represented as tests executed during this final review.
