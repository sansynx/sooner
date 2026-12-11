<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Sooner: guide for coding agents

Sooner helps a food store mark stock down before its date and helps the shopper use what they bought. It is a Next.js app with two surfaces and one rule: the shopper side stores nothing on a server.

## What this project is (for agents and reviewers)

- **Purpose:** sell short-dated food at a fair price before it is wasted, then give the shopper a reminder in their own calendar. One signed receipt QR joins both sides.
- **Entry points:** landing `/`, shopper `/shop` and `/b`, store console `/store`, public rescue prices `/deals/<store>`, key registry `/.well-known/sooner-keys.json`.
- **Live deployment:** https://sooner.amplify.app (AWS Amplify Gen 3, us-east-1). The demo login buttons exist only when `DEMO_ENABLED=1`.
- **Hackathon:** AWS "Amplify Your Ideas" in Social Good (`#social-good`). Submission files are in `docs/hackathon/`. The demo video is in `video/`, and its public description must begin with `#AWSAmplifyCompetition`.

## Tech stack

| Layer    | Choice                                                                                                           |
| -------- | ---------------------------------------------------------------------------------------------------------------- |
| Hosting  | AWS Amplify Gen 3 (`aws amplifygen3` CLI, `amplify.jsonc`, Next.js adapter), secrets in the Amplify secret store |
| App      | Next.js 16 (App Router, server actions), React 19, TypeScript strict, Tailwind CSS v4                            |
| Database | PostgreSQL on Neon through one adapter (`src/server/db.ts`), row level security, SQL functions for stock         |
| Auth     | Better Auth (email and password, closed sign-up, scrypt hashes) with a custom Kysely Neon dialect                |
| Crypto   | Web Crypto ES256 for signed receipts, CBOR and DEFLATE for the QR payload                                        |
| Shopper  | IndexedDB (`idb`) pantry, `.ics` calendar export, no cookies or analytics                                        |
| Quality  | Vitest, Playwright (Chromium, Firefox, WebKit), axe, Lighthouse CI, Biome, gitleaks in CI                        |
| Tooling  | AWS Agent Toolkit with the `aws-amplify` skill, pnpm 10, Node 22                                                 |

## Commands

```bash
pnpm install
pnpm dev                 # http://localhost:3000
pnpm typecheck && pnpm lint && pnpm test
pnpm contrast            # text/background contrast over src/styles/tokens.css
pnpm e2e                 # Playwright; Chromium locally (set CHROMIUM_PATH, BASE_URL), Firefox and WebKit with ALL_BROWSERS=1
pnpm db:migrate / db:seed / db:status   # Neon tooling over HTTPS (scripts/db.mjs; secrets only in .env.local)
pnpm test:db             # DB suite against the Neon test branch (needs TEST_* vars)
node scripts/db.mjs seed-login   # demo console login from DEMO_* env (never in git)
node scripts/start-test-app.mjs 3400   # then: playwright test -c playwright.neon.config.ts (ALL_BROWSERS=1 for Firefox and WebKit)
pnpm test:sql            # migrations, RLS and atomic stock on a scratch PostgreSQL
pnpm check:bundle        # after a build: no server-only names in .next/static
pnpm exec biome check --write --unsafe .   # format and fix lint
```

Node 22, pnpm 10. Pre-commit runs Biome on staged files and gitleaks if installed.

## Layout

| Path                                                                                                           | What lives there                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/page.tsx` (landing: pick shopper or store), `shop/`, `b/`, `comfort/`, `deals/`, `privacy/`, `terms/` | Shopper app (`/shop`, no runtime backend)                                                                                                         |
| `src/app/store/(console)/`                                                                                     | Store console: Today, Receiving, Stock, Rescue, Till, Reports, Settings                                                                           |
| `src/app/api/`                                                                                                 | `sign` (example receipts), the public key registry, `auth` (Better Auth) and `deals/<store>` (public rescue prices)                               |
| `src/lib/engine/`                                                                                              | Pure store logic: receiving, FEFO stock moves, markdowns, till, reports. Functions take a `StoreState` and return a new one                       |
| `src/lib/`                                                                                                     | Shared domain code: basket signing and encoding, GS1 parsing, dates, money, locale, calendar (`ics.ts`), prefs                                    |
| `src/components/ui/`                                                                                           | Design primitives: `Card`, `Stat`, `Hero`, `Sparkline`, `GlassButton`, `IconButton`, `Sheet`, `Toast`, `Skeleton`, `Empty`, controls              |
| `src/components/store/`, `shopper/`, `charts/`                                                                 | Screen-level components                                                                                                                           |
| `src/styles/`                                                                                                  | `tokens.css` (single source of colour), `glass.css`, `globals.css`                                                                                |
| `migrations/`                                                                                                  | Postgres schema with row-level security and the stock functions. Applied to Neon; the console reads and writes through it (`src/server/`)         |
| `src/server/`                                                                                                  | Server only: `db.ts` adapter, `auth.ts`, `session.ts`, `store-data.ts` (loads `StoreState`), `actions.ts` (server actions over the SQL functions) |
| `tests/unit/`, `tests/e2e/`, `tests/neon/`, `tests/db/`                                                        | Vitest, Playwright (public pages), Playwright personas against the Neon test branch, DB suite                                                     |
| `docs/`                                                                                                        | `ARCHITECTURE.md`, `DATA_MODEL.md`, `BASKET_FLOW.md`, `SECURITY.md`, `DESIGN.md`, `COSTS.md`, `hackathon/`                                        |
| `video/`                                                                                                       | The demo video (under 3 minutes) and its transcript                                                                                               |

## Invariants: do not break these

1. **Shopper data never reaches a server.** The signed basket lives in the URL fragment (`/b#...`); pantry data is in IndexedDB. No analytics, cookies or third-party requests on shopper screens.
2. **No secrets in git.** Keys live in gitignored `.local/`; `.env.example` lists names only. Never print or commit a private key.
3. **No invented numbers.** Quote only measured figures or published vendor prices with their source. `docs/COSTS.md` is the one place for estimates, and each is labelled with its assumptions.
4. **Money is stored in minor units** (paise, pence, cents) and formatted only through `formatMoney`. India (INR) is the default; `detectLocale()` reads the time zone.
5. **Dates are `YYYY-MM-DD` strings in the store's time zone.** Use `src/lib/dates.ts`, not `Date` arithmetic.
6. **Stock never goes negative** and sales follow FEFO. The engine returns a result object, it does not throw for expected refusals.

## Design system (Obsidian, dark only)

- All colour comes from `src/styles/tokens.css`. No raw hex elsewhere (a unit test enforces it; icons, metadata, QR and print are the allowed exceptions).
- Separate sections with hairlines (`border-t border-line`) on the console. Shopper screens and the landing page use rounded grouped lists and persona cards (`InsetList`, `rounded-[1.5rem]`), because phones read better with soft, rounded groups. Do not nest cards in cards.
- Glass (`.glass`) is for floating layers only: rail, header capsule, palette, sheets, tooltips, toasts. Never on rows or cards. There is no ambient background glow.
- Text is never below 0.8125rem. Charts need patterns or labels as well as colour.
- `cn()` does **not** merge conflicting Tailwind classes. Use the `variant` and `size` props on `GlassButton` instead of overriding `min-h` or `px` via `className`.
- A `group` class on a high-level wrapper makes every `group-hover:` inside it fire at once. Name nested groups or keep `group` on the element itself.
- Use a different visual for different data. Do not repeat the same sparkline across tiles.
- Keep copy short. One sentence per hint.
- Loading uses `Skeleton`/`RowsSkeleton`; empty states use `Empty` (centred, one line, optional action). Notifications go through `useToast()`.

## Testing notes

- Unit tests cover the engine, basket codec, dates, ICS, prefs, contrast tokens and the raw-hex lint. Prefer asserting on data derived from the fixture over hard-coded money.
- `tests/e2e/judge-path.spec.ts` is the happy path a judge follows. `quality.spec.ts` runs axe (default and high contrast), a 320px overflow check at 200% text, and the reduce-transparency check, all with a filled store (the console suites in `tests/neon/` run signed in).
- A new store starts empty. Tests and demos load example stock through the "example stock" button.

## Conventions

- TypeScript strict, Biome formatting, Conventional Commits, small commits.
- Prefer pure functions in `src/lib`; keep components thin.
- Update `docs/DESIGN.md` when you change tokens or rules, and keep `docs/architecture.svg` in step with the real data flow. The repo holds no screenshots; keep them in `.local/`. The only binary asset is the demo video in `video/`.
