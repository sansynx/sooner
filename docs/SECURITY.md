# Security and privacy design

## Privacy promise

The shopper side stores nothing on a server. The signed basket travels in the URL fragment; the pantry lives in IndexedDB. A Playwright test (`tests/e2e/privacy.spec.ts`) records every request while a basket is opened, saved and reloaded, and fails on any non-GET request or any third-party host.

## Signing

- ES256 (ECDSA P-256). The private key is a JWK in the `BASKET_SIGNING_PRIVATE_JWK` environment variable, set through the Amplify secret store; locally it lives in the gitignored `.local/`.
- `/.well-known/sooner-keys.json` publishes public keys only.
- Verification uses WebCrypto `verify`, which does not leak timing through string comparison. A tampered payload is rejected (e2e test) and an unknown key opens as "unverified".
- Payload limits: 8000 characters, 32 KiB inflated, 25 items per code, quantity 1 to 99. Decoded bodies are validated with Zod and item names sanitised.

## Secrets

- `.env*` (except `.env.example`), `.local/`, `*.pem`, `*.key` are gitignored.
- `src/server/env.ts` parses the environment with Zod. Every integration is optional and a missing key switches that feature off.
- `scripts/check-bundle.mjs` fails the build if a server-only variable name or private-key marker appears in `.next/static`.
- gitleaks runs in the pre-commit hook (when installed) and in CI over the full history.

## HTTP

Production CSP (`default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`), `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy: no-referrer`, and `Permissions-Policy` that allows the camera only on `/` and `/b`. `script-src` and `style-src` keep `'unsafe-inline'` because Next.js emits inline bootstrap scripts; removing it needs per-request nonces, which would end static hosting of the shopper app. `/api/sign` is rate limited (in memory, best effort), limited to 64 KB bodies and validated with Zod; it signs only demo-store example receipts. The app sets no cookies today; when staff sign-in is added, cookies must be `HttpOnly`, `Secure` and `SameSite=Lax`.

## Database

Row level security on every table; a user sees and changes only stores they belong to; managers and owners change setup data; staff record day-to-day events. Parameterised SQL only (functions take typed arguments). Tested by `pnpm test:sql`.

## Logs

No basket content or personal data is logged. Server errors are returned as plain messages without internals.

## OWASP Top 10 (2021) review

Status is what the code does today and which test shows it. "Open" means a known gap.

| Risk                            | Control                                                                                                                                                                                                                                                                 | Evidence                                                                                                                      |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| A01 Broken access control, IDOR | Store id comes from the session, never from the client. Every SQL function re-checks membership or role; row-level security scopes every table; manager-only actions (`decide_markdown`, `update_store`, date override) and owner-only team changes are enforced in SQL | `tests/db/store.test.ts` (store isolation, team, override), `tests/neon/ravi.spec.ts` 8 and 10, `tests/neon/team.spec.ts`     |
| A02 Cryptographic failures      | TLS in transit; encryption at rest by Neon and AWS; passwords hashed by Better Auth (scrypt); one-time team passwords shown once; ES256 signing key in server secrets only                                                                                              | `tests/neon/team.spec.ts` (hash is stored, not the password), `pnpm check:bundle` (no secret names or values in client files) |
| A03 Injection                   | Bound parameters everywhere; the only interpolated SQL is a fixed date-format helper; Zod validates every action input                                                                                                                                                  | `tests/db/store.test.ts` (hostile text stays data)                                                                            |
| A04 Insecure design             | Least-privilege roles (`app_runtime`, `sooner_auth`, owner only for migrations); shopper data never reaches a server; money, dates and stock rules are pure and tested                                                                                                  | unit and DB suites                                                                                                            |
| A05 Security misconfiguration   | CSP, HSTS, `Referrer-Policy: no-referrer`, camera allowed only on `/shop` and `/b`, no `X-Powered-By`; demo buttons are off unless `DEMO_ENABLED=1`                                                                                                                     | `tests/e2e/security.spec.ts`, `tests/neon/team.spec.ts`                                                                       |
| A06 Vulnerable components       | `pnpm audit --prod` reports none; lockfile committed; pnpm pinned                                                                                                                                                                                                       | CI                                                                                                                            |
| A07 Authentication failures     | Closed sign-up, 12-character minimum, per-IP sign-in rate limit, 12-hour sessions, HttpOnly SameSite cookies, other sessions revoked on password change and on removal                                                                                                  | `tests/neon/ravi.spec.ts` 1 and 11, `tests/neon/team.spec.ts`                                                                 |
| A08 Software and data integrity | Signed receipts verified in the browser; migrations are append-only and checksummed; pre-commit secret scan                                                                                                                                                             | `tests/e2e`, `tests/db`                                                                                                       |
| A09 Logging and monitoring      | Audit trail for sales, markdowns, waste, overrides and team changes; no secrets or basket contents in logs                                                                                                                                                              | `tests/db/store.test.ts`                                                                                                      |
| A10 SSRF                        | The server makes no requests to user-supplied URLs                                                                                                                                                                                                                      | review                                                                                                                        |

Open items: the CSP keeps `'unsafe-inline'` for scripts (Next.js bootstrap); the sign-in rate limit is per instance, not shared; there is no account lockout, multi-factor sign-in or password reset email yet (an owner re-creates the person); no external penetration test; no SOC 2, ISO 27001 or FedRAMP certification (the privacy and terms pages say so).

## Known limits

The in-memory rate limiter is per instance. Console sign-in is Better Auth with sign-up closed; sessions are HttpOnly cookies (secure on https). Store isolation is enforced by row-level security under the `app_runtime` role, and `tests/neon/ravi.spec.ts` checks that store B cannot read or change store A. The runtime role cannot read the `auth` schema. Demo credentials live only in environment variables and the seeded demo database; rotate or remove them before a real launch. No external penetration test has been done.
