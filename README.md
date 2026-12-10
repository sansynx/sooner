<div align="center">

# Sooner

**Sell it sooner. Use it sooner.**

Batch-level expiry tracking and a rescue shelf for food stores, with a signed receipt QR that fills the shopper's own calendar. No shopper account. No shopper data on any server.

[Live app](https://sooner.amplify.app) &nbsp;|&nbsp; [Demo video](video/sooner-launch.mp4) &nbsp;|&nbsp; [Architecture](docs/ARCHITECTURE.md) &nbsp;|&nbsp; [Costs and pricing](docs/COSTS.md) &nbsp;|&nbsp; [Submission pack](docs/hackathon/SUBMISSION.md)

![License: MIT](https://img.shields.io/badge/license-MIT-ddc594?style=flat-square&labelColor=131315)
![Hosted on AWS Amplify Gen 3](https://img.shields.io/badge/hosted%20on-AWS%20Amplify%20Gen%203-ddc594?style=flat-square&labelColor=131315)
![Next.js 16](https://img.shields.io/badge/Next.js-16-ddc594?style=flat-square&labelColor=131315)
![Neon Postgres](https://img.shields.io/badge/Postgres-Neon-ddc594?style=flat-square&labelColor=131315)

`#commercial-potential` &nbsp; `#AWSAmplifyCompetition`

</div>

---

## The problem

Food is wasted in two places, and almost nobody connects them.

- **In the shop,** stock near its date hides in the backroom. Every batch has a different date, the markdown comes late or never, and good food is thrown away.
- **At home,** the receipt lists prices, not days left. By Wednesday nobody remembers what is in the fridge, and by Friday it is in the bin.

## The idea

One signed QR code joins both sides.

| Side    | What happens                                                                                                                                           |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Store   | Scan a delivery, see every batch by date, approve a suggested markdown, put the item on the rescue shelf, and sell the oldest stock first at the till. |
| Shopper | Scan the receipt QR. The phone checks the signature, lists what to use first and offers calendar reminders. No account, nothing sent to us.            |

## Try it in two minutes

1. Open **https://sooner.amplify.app**.
2. Choose **I run a store**, then **Try the demo as the owner**. You land on Today for Marlow Road Market, a seeded demo store with example data only.
3. Open **Receiving**, **Stock**, **Rescue** and **Till** to run the loop: receive a label, approve a markdown, sell with the rescue price, and get a signed receipt QR.
4. Open the receipt link, or choose **I bought food** on the landing page and **Try an example receipt**, to see the shopper side.

The demo buttons are on for the hackathon deployment only (`DEMO_ENABLED=1`). The demo store is public and its data is editable, so treat it as a sandbox. A [2:35 demo video](video/sooner-launch.mp4) walks through the same path.

## How it works

1. **Receive.** Scan or paste a GS1 label. Sooner parses it, flags short or estimated dates and ignores duplicates.
2. **Mark down.** A per-category ladder suggests price cuts by days left. One click approves one or all. Only managers and owners can approve.
3. **Rescue shelf.** Marked-down items get a sticker with a barcode. The till reserves stock on scan.
4. **Sell oldest first (FEFO).** Stock never goes below zero. Recalled, quarantined and expired batches never sell. Two tills racing for the last unit give exactly one sale.
5. **Sign.** The server signs the sale as an ES256 basket: names, quantities and dates only. No prices, no identity.
6. **Shopper app.** The QR opens `/b#payload`. The browser verifies the signature against the store's published keys, saves items in IndexedDB, groups them by urgency and offers an `.ics` file with reminders.

Money defaults to Indian rupees and switches to other currencies from the device time zone.

## Architecture

![Architecture diagram](docs/architecture.svg)

One Next.js app on AWS Amplify serves both surfaces. Staff sign in with Better Auth; server actions call Neon Postgres as that signed-in user, so row level security keeps stores apart. After a sale the server signs the receipt with a key held in the Amplify secret store. The basket then travels after the `#` in the QR link, which browsers never send to a server, and the shopper's phone verifies and stores it alone.

Details, decisions and trade-offs: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Basket sequence: [docs/BASKET_FLOW.md](docs/BASKET_FLOW.md). Tables: [docs/DATA_MODEL.md](docs/DATA_MODEL.md).

## How AWS Amplify is used

Amplify Gen 3 is the deployment platform and the source of the build and secrets workflow.

- **Hosting.** `amplify.jsonc` builds with the Amplify Next.js adapter; the app runs in `us-east-1` with a preview environment and a production environment.
- **Secrets.** Database URLs, the Better Auth secret and the receipt signing key are set with `aws amplifygen3 var set <NAME> --secret` and never appear in the repository.
- **Deploy flow.** `aws amplifygen3 deploy` creates the preview; `aws amplifygen3 deploy -e production` follows only after the preview passes the test suites and the owner says yes.
- **Agent skill.** The build used the `aws-amplify` agent skill from the AWS Agent Toolkit. Its rules shaped the decisions: Gen 3 by default, secrets out of code, preview before production, an explicit yes before production. Evidence is in [docs/hackathon/AMPLIFY_SKILL.md](docs/hackathon/AMPLIFY_SKILL.md).
- **Cost control.** AWS budget alerts at 50% and 80% of the monthly budget. See [docs/COSTS.md](docs/COSTS.md).

## Tech stack

| Layer      | Choice                                                                                      |
| ---------- | ------------------------------------------------------------------------------------------- |
| Hosting    | AWS Amplify Gen 3, `amplify.jsonc`, Next.js adapter                                         |
| App        | Next.js 16 (App Router, server actions), React 19, TypeScript strict, Tailwind CSS v4       |
| Database   | PostgreSQL on Neon with row level security and SQL functions for atomic stock               |
| Auth       | Better Auth: email and password, closed sign-up, scrypt hashes, HttpOnly session cookie     |
| Crypto     | Web Crypto ES256, CBOR and DEFLATE for a compact signed QR payload                          |
| Shopper    | IndexedDB pantry, `.ics` calendar export, no cookies, no analytics, no third-party requests |
| Quality    | Vitest, Playwright (Chromium, Firefox, WebKit), axe, Lighthouse CI, Biome, gitleaks         |
| Built with | Claude Code and the AWS `aws-amplify` agent skill                                           |

## Security and privacy

- **Shopper data never reaches a server.** The basket lives in the URL fragment and then in IndexedDB. A test records every request on the shopper pages and fails on any server write or third-party host.
- **Signed receipts.** ES256; tampered baskets are rejected and unknown keys open as unverified.
- **Isolation.** Row level security on every table, tested with two stores. The runtime database role cannot read the auth schema.
- **Accounts.** Sign-up is closed. The owner adds staff and managers. Passwords are hashed. Sign-in attempts are rate limited.
- **Injection and IDOR.** Every query is parameterised. Cross-store access and injection attempts are covered by tests.
- **Secrets.** Only in environment variables and the Amplify secret store. `.local/` and `.env*` are gitignored, a build check fails if a server-only name reaches the client bundle, and gitleaks scans history in CI.
- **Headers.** Production CSP, HSTS, `nosniff`, `no-referrer`, and a camera permission only where scanning happens.

Honest limits: Sooner is **not** SOC 2, ISO 27001 or FedRAMP certified, and no external penetration test has been done. There is no account lockout, MFA or password-reset email yet, and the CSP still allows inline scripts for the Next.js bootstrap. The OWASP Top 10 mapping and every known limit are in [docs/SECURITY.md](docs/SECURITY.md); report issues through [SECURITY.md](SECURITY.md).

## Quality

| Check                    | Result                                                                                              |
| ------------------------ | --------------------------------------------------------------------------------------------------- |
| Unit tests (Vitest)      | 96 passing                                                                                          |
| Database suite           | 25 passing against a Neon test branch                                                               |
| Public Playwright suite  | 13 passing, including axe in default and high contrast and a 320 px overflow check                  |
| Console persona suites   | Chromium 26, Firefox 25 and WebKit 25 passing (the camera test is Chromium only)                    |
| SQL checks               | Migrations, RLS and atomic stock on a scratch PostgreSQL                                            |
| Lighthouse (local build) | Accessibility, best practices and SEO 100 on public pages; mobile performance 94 to 99; desktop 100 |
| Dependency audit         | `pnpm audit --prod` reports no known vulnerabilities                                                |

## Run it locally

Node 22 and pnpm 10.

```bash
git clone https://github.com/sansynx/sooner && cd sooner
pnpm install
cp .env.example .env.local     # names only; fill in your own values
pnpm dev                       # http://localhost:3000
pnpm lint && pnpm typecheck && pnpm test
pnpm e2e                       # Playwright, public pages
pnpm db:migrate && pnpm db:seed          # Neon over HTTPS
node scripts/db.mjs seed-login           # demo logins from your own DEMO_* values
pnpm test:db                             # DB suite against a Neon test branch
```

The shopper side works with no database at all. The store console needs a Postgres database and the variables listed in [.env.example](.env.example). Never commit `.env.local` or key material.

## Project structure

```
src/app/            landing, /shop, /b, /deals, legal pages, the store console (/store), API routes
src/server/         server only: db adapter, auth, sessions, server actions, team, receipt signing
src/lib/            pure domain code: basket, GS1, dates, money, locale, ICS, pantry
src/lib/engine/     store logic: receiving, stock, markdowns, till, reports
src/components/     ui primitives, store and shopper screens, charts
src/styles/         tokens.css (all colour), glass.css, globals.css
migrations/         PostgreSQL schema, row level security, stock functions
tests/              unit, e2e, db, neon (console personas), sql
docs/               architecture, data model, security, design, deployment, costs, hackathon
video/              the demo video and its transcript
```

## Cost

Shoppers pay nothing. Shops pay a subscription: a proposed Starter plan at $29 a store a month. Infrastructure is a shared platform fee of about $35 a month at launch and an estimated $0.45 to $3.50 per store a month as stores are added. These are estimates from published vendor prices with stated assumptions, not measured bills. Full workings in [docs/COSTS.md](docs/COSTS.md).

## Roadmap

- Account lockout, MFA and a password-reset email.
- An offline service worker for the shopper app.
- An optional stateless "email me this" receipt.
- Move to Amplify managed Postgres if the hackathon rules or the customer require it (the adapter and migrations are provider neutral).
- A first pilot with a real store and real shoppers.

## For contributors and agents

Start with [AGENTS.md](AGENTS.md): layout, commands, design rules and the invariants that must not break. See also [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/DESIGN.md](docs/DESIGN.md).

## Licence

MIT. See [LICENSE](LICENSE).
