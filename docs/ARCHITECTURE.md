# Architecture

The full picture is in [architecture.svg](architecture.svg) (also [architecture.html](architecture.html)); the basket sequence is in [BASKET_FLOW.md](BASKET_FLOW.md); tables are in [DATA_MODEL.md](DATA_MODEL.md).

Sooner has two halves that never need to be online together.

```mermaid
flowchart LR
  subgraph Store["Store console /store (staff)"]
    R[Receive: GS1 scan or paste] --> S[Stock + FEFO]
    S --> M[Markdown suggestions]
    M --> T[Till: reserve on scan, pay]
    T --> Q[Sign basket: ES256]
  end
  Q -- "QR / link: /b#payload" --> P
  subgraph Shopper["Shopper app / (static, no backend)"]
    P[Verify signature in browser] --> I[(IndexedDB pantry)]
    I --> C[".ics reminders"]
  end
  K[/.well-known/sooner-keys.json/] -. public keys .-> P
```

## Principles

- **The shopper app is static.** It sends no basket data anywhere and makes no third-party request. Its only network call is a same-origin fetch of the public key registry (`/.well-known/sooner-keys.json`, no basket data in it); offline it uses the last copy cached on the device, and with none, baskets open marked unverified. The basket lives in the URL fragment (`#...`), which browsers never send to servers, then in IndexedDB on the device.
- **The store signs, the shopper verifies.** A basket is only trusted when its signature matches a key the store published. Unknown or tampered baskets open as "unverified" and say so.
- **Pure domain code.** Dates, GS1 parsing, FEFO, sellability, markdown ladders and signing are plain functions in `src/lib`, tested without a browser or a database.
- **Dates are calendar days.** Whole-day arithmetic in the store's timezone; no clock times in expiry logic.

## Stock rules (`src/lib`, `src/lib/engine`)

- Allocation is first-expiry-first-out across shelf then rescue; recalled, quarantined and expired batches are never sellable.
- Scanning at the till reserves stock; paying is idempotent on the sale id; stock cannot go negative.
- Markdown ladders are per category with a floor and a maximum, and never go below unit cost unless the manager approves.

## Basket QR payload

`https://<domain>/b#<base64url(envelope)>`

| Bytes | Content                                                                                                                                                                                                                                                                                 |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | version (`1`)                                                                                                                                                                                                                                                                           |
| 1     | key id length `n`                                                                                                                                                                                                                                                                       |
| n     | key id (UTF-8)                                                                                                                                                                                                                                                                          |
| 64    | ES256 signature, raw `r‖s`, over everything after it                                                                                                                                                                                                                                    |
| rest  | DEFLATE of a CBOR body: `s` store code, `t` 8-character transaction code, `d` issue date, `r` region, `p` part (n of m), `i` items as tuples `[name (≤24 chars), qty, expiry as days since 2020, date type 0-2, category code, optional batch]`. No prices, no GTINs, no personal data. |

Large baskets split into parts of at most 25 items and about 900 characters each; the shopper app merges parts by transaction code. The body is validated with Zod after decoding; item names are sanitised.

Limits: payload at most 8000 characters, inflated body at most 32 KiB, 1 to 25 items per code, quantity 1 to 99. Anything else is rejected before use.

## Reminders

`.ics` files use all-day events with a stable UID (`<txn>-<YYYYMMDD>@sooner.app`), an incrementing `SEQUENCE`, RFC 5545 line folding and escaping, and an alarm three hours before (nine for produce and bakery).

## Server (Amplify)

Next.js 16 on AWS Amplify. Server code covers the store console (server actions, Better Auth, team management), receipt signing, `/api/sign` (rate-limited, example receipts only), the public key registry, the public rescue prices at `/api/deals/<store>` and `/deals/<store>`, and, when configured, optional email. The shopper pages at `/shop` and `/b` read nothing about the shopper from a server. The Postgres schema in `migrations/` holds stores, members, products, batches, stock, markdowns, sales, waste and audit with row level security: a user sees and changes only the stores they belong to. The store console is server-authoritative: sign-in is Better Auth (email and password, sign-up closed, HttpOnly session cookie), and every console page loads its `StoreState` from Neon as the signed-in user. Mutations are server actions (`src/server/actions.ts`) that check the request with the pure engine, then persist through the SQL functions (`receive_batch`, `move_stock`, `record_waste`, `sell`, `decide_markdown`, `update_store`, `suggest_markdowns`). The browser holds only the snapshot a server action returns; it refreshes when the tab becomes visible again. Nothing about the store is kept in browser storage.

### Roles and data flow

| Role           | Can do                                                               | Used by                               |
| -------------- | -------------------------------------------------------------------- | ------------------------------------- |
| `sooner_owner` | Everything (DDL, seed)                                               | Migrations and test ground truth only |
| `app_runtime`  | Table access under row-level security; cannot read the `auth` schema | Console data (`db.asUser`)            |
| `sooner_auth`  | Schema `auth` only (user, session, account, verification)            | Better Auth through a Kysely dialect  |

`db.asUser(userId, statements)` is one HTTP transaction that starts with `select set_config('app.uid', $1, true)`, so `auth.uid()` and every policy see the signed-in user. Store membership (`store_members`, roles owner, manager, staff) decides what a user sees; `decide_markdown` and `update_store` require a manager or owner. `src/server/session.ts` resolves the user and their store for each request, and `/store/*` redirects to `/store/sign-in` without a session. Shopper-facing deals come from `/api/deals/<store>`, which calls the security-definer `published_deals(code)` and exposes only the public rescue prices.

People: an owner adds staff and managers in Settings (`src/server/team.ts`). The server creates the sign-in with a random one-time password (hashed by Better Auth, shown once), then `team_add` grants the role; `team_set_role` and `team_remove` change it, owners cannot be demoted or removed, and removal ends the person's sessions. Every team change is audited.

The till cart lives in the browser until Pay; Pay sends one `sell` per sale with an idempotent sale id, so a retry cannot double-sell, and two tills racing for the last unit give exactly one sale. Receipts are signed on the server with the ES256 key from the environment (`getSigner`) and the QR carries `${NEXT_PUBLIC_APP_URL}/b#...`.

## Security headers

Production CSP, `Referrer-Policy: no-referrer`, HSTS, and `Permissions-Policy` that allows the camera only on `/` and `/b`.

## Decisions and trade-offs

| Decision                                           | Why                                                                       | Cost                                                                                   |
| -------------------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Basket in the URL fragment, signed, no server copy | Zero retention by construction; works from a printed QR                   | A lost phone is a lost basket; nothing to recover from                                 |
| Signed (ES256) instead of encrypted                | The goal is trust, not secrecy; baskets hold no prices or identity        | Anyone holding the link can read item names and dates                                  |
| Static shopper app                                 | Cheap, fast, testable for privacy                                         | Reminders need the user to import an `.ics`; no push                                   |
| Console on Neon through server actions             | Row-level security and atomic stock apply to every console write          | Needs a database and sign-in; staff need an account (demo login seeded in env)         |
| Postgres functions for stock                       | Row locks and conditional updates give atomic FEFO and non-negative stock | Logic exists twice (TypeScript engine and SQL); both are tested against the same rules |
| In-memory rate limit                               | No extra infrastructure                                                   | Per instance only, documented as best effort                                           |
| CSP keeps `'unsafe-inline'` for scripts            | Next.js inline bootstrap; nonces would require dynamic rendering          | A weaker CSP than ideal                                                                |

## Database: Neon now, Amplify PostgreSQL later

Decision: the store-side data lives in a PostgreSQL database reached through one adapter (`src/server/db.ts`, interface `Db`) and two variables: `DATABASE_URL` (pooled, runtime role `app_runtime`, no superuser, no BYPASSRLS, so row-level security applies), `AUTH_DATABASE_URL` (role `sooner_auth`, schema `auth` only) and `DATABASE_URL_UNPOOLED` (migrations). Neon is the development and test database because its branches give an ephemeral `test` copy that is reset before each end-to-end run. Neon branches are `main` (demo seed only), `staging` and `test`.

Each request that acts for a user sets `app.uid` in the same transaction; `auth.uid()` reads it, so the same policies work on any Postgres.

Swap to Amplify serverless PostgreSQL:

1. Create the Amplify backend (`aws amplifygen3 local init --type fullstack`, then `aws amplifygen3 deploy`).
2. Set `DB_PROVIDER` to the Amplify value and the two URLs to the Amplify database. `db/neon-shim.sql` (the `auth` schema and role stubs) is applied only when `DB_PROVIDER=neon`; Amplify supplies its own `auth.uid()`.
3. Run `node scripts/db.mjs migrate`, `roles`, `secrets`, `seed`, `seed-login` against it. Migrations in `migrations/` are provider-neutral.
4. Re-run `pnpm test:db` and the Neon e2e suite with the new URLs.

Hackathon note: the database is an external Neon Postgres. Confirm the rules allow it; if they do not, do the swap above before the submission deadline.
