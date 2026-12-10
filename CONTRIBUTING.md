# Contributing

Thanks for helping. Start with [AGENTS.md](AGENTS.md); it is the short guide to the layout, the design rules and the invariants (shopper data never reaches a server, no secrets in git, money in minor units, dates as `YYYY-MM-DD`).

```bash
pnpm install
pnpm dev                                   # http://localhost:3000
pnpm lint && pnpm typecheck && pnpm test   # must be clean
pnpm e2e                                   # Playwright (CHROMIUM_PATH if needed)
pnpm test:sql                              # migrations, RLS and stock atomicity on a scratch Postgres
```

- Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`), small and focused.
- No new dependency unless it removes more code than it adds.
- Colours come from `src/styles/tokens.css` only; a test enforces it.
- Migrations are append-only: add a new file, never edit an applied one.
- Never commit anything from `.local/`, any `.env*` except `.env.example`, or any key material.
