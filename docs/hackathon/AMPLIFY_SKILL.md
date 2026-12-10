# Amplify skill evidence

Real command output only, recorded as the build progressed. Dates are 2026-12-09 (UTC) unless noted.

## Install

1. AWS CLI v2 installed from the official script (`https://awscli.amazonaws.com/v2/install.sh`, GPG signature verified by the installer):

   ```
   Installing AWS CLI 2.43.5
   GPG signature verified.
   $ aws --version
   aws-cli/2.43.5 Python/3.14.10 Linux/6.18.44-fc-v1422 script-exe/x86_64.ubuntu.24
   ```

2. The new Amplify CLI is part of that AWS CLI (`aws amplifygen3 --help` lists: local, create, deploy, deployment, rollback, app, integration, access-control, var, env, domain, cache, backend, branch, db, migration, network, logs, logs-config, templates, telemetry).

3. Amplify skill installed with the Agent Toolkit command from the Amplify docs page "Deploy with AI coding agents":

   ```
   $ aws agent-toolkit add-skill --skill-name aws-amplify
     Installed aws-amplify (v3) to Claude Code — ~/.claude/skills.
   ```

   The installed `SKILL.md` declares `name: aws-amplify`, `version: 3` and ships 50+ reference files under `references/`.

## How the skill shaped the build

- Gen 3 versus Gen 2 decision (skill rule): no `amplify.jsonc` or `amplify/backend.ts` existed, so the default is Gen 3 (`aws amplifygen3`, `amplify.jsonc`).
- Next.js version rule (`getting-started.md`): the adapter builds Next.js 15.5.15+ and 16.0+; this project uses Next.js 16.
- Backend rules applied to `migrations/`: tables in `public`, every migration grants the table, enables RLS and adds policies using `(select auth.uid())`; never `USING (true)` on private data.
- Production deploys, deletes and `local reset` wait for the owner's explicit yes (skill critical rule 3).

## Known limits in the first build environment (later resolved, see Deployment below)

- `aws sts get-caller-identity` returned `InvalidClientTokenId`: the sandbox's preset credentials are not valid for Amplify. Cloud `create` and `deploy` need the owner to run `aws login` in a browser.
- The Docker daemon is not running in this sandbox, so `aws amplifygen3 local run` could not be exercised here.

Further invocations (create, deploy, preview URL, version output) are appended below as they happen.

## Migration check (no Docker, so not via `local run`)

`migrations/20261209100000_core_schema.sql` was applied in one transaction to a scratch PostgreSQL 16 server with `auth."user"`, `auth.uid()` and the `authenticated` role stubbed. This is **not** the Amplify local stack, so it proves the SQL and the policies, not the platform wiring. Observed results:

- First run found a real defect: the functions run as the caller but the tables had no write grants (`permission denied for table batches`). Fixed with member-scoped insert/update policies and matching grants in the same migration.
- After the fix: first-expiry-first-out sale drained lot L1 (expiring sooner) before L2; repeating the same sale id returned the same total without a second sale; selling more than exists raised an error and left no sale row; a user of another store saw 0 products and 0 stock and was refused by `sell`.
- Still to run on the real stack: `aws amplifygen3 local db lint --level error`, and RLS tests through the Data API.

## Deployment (added 10 Dec 2026)

Facts only; no secret values or account identifiers are recorded here.

- The owner created a scoped IAM user for deployment and granted it an inline policy for the `amplifygen3` actions, after the agent reported that the CLI call was denied. The agent asked first; the owner said yes.
- The app was created in `us-east-1` with `aws amplifygen3 create`, with a `preview` environment and a `production` environment.
- Database URLs, the Better Auth secret, the receipt signing key and the demo logins were set with `aws amplifygen3 var set <NAME> --secret`. `NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_APP_URL` were set per environment.
- Deploy order followed the skill's rules: preview first, tests and Lighthouse against the preview, then production after the owner's explicit yes. Production is https://sooner.amplify.app.
- A first production attempt was held back because `/shop` was slow on mobile; the first paint was reworked and `/deals/<store>` got a canonical tag before the production deploy.
- Local Lighthouse on the deployed build after the fixes: accessibility, best practices and SEO 100; mobile performance 94 to 99; desktop 100.
- Still open: Amplify managed Postgres is not used; the database is Neon (see [ARCHITECTURE.md](../ARCHITECTURE.md), "Database").
