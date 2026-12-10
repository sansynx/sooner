# Deployment

How Sooner is deployed on AWS Amplify Gen 3, and how to repeat it. No secret values and no account identifiers belong in this file.

## Prerequisites

- AWS CLI v2 with the Amplify Gen 3 commands (`aws amplifygen3 --help`) and credentials for a scoped IAM user. Check with `aws sts get-caller-identity` and share only the user name.
- A Neon project with a `main` branch for the demo store, plus optional `staging` and `test` branches.
- The `aws-amplify` agent skill if you deploy with a coding agent: `aws agent-toolkit add-skill --skill-name aws-amplify`.

## Configure

`amplify.jsonc` sets install, build (the Amplify Next.js adapter) and output. Region used: `us-east-1`.

Set values by name with `aws amplifygen3 var set <NAME> --secret`. Names are listed in [`.env.example`](../.env.example). The ones a deployment needs:

| Name                                                         | Kind          | Purpose                                                                         |
| ------------------------------------------------------------ | ------------- | ------------------------------------------------------------------------------- |
| `DATABASE_URL`, `AUTH_DATABASE_URL`, `DATABASE_URL_UNPOOLED` | secret        | Runtime role, auth role and migration connections                               |
| `BETTER_AUTH_SECRET`                                         | secret        | Session signing for Better Auth                                                 |
| `BASKET_SIGNING_PRIVATE_JWK`, `BASKET_KID`                   | secret, plain | ES256 receipt signing key and its public id                                     |
| `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_URL`                | plain         | Public https origin. Set at build time so canonical tags and QR links are right |
| `DEMO_ENABLED`, `DEMO_LOGIN_*`, `DEMO_STAFF_*`               | secret, plain | One-click demo buttons. Leave `DEMO_ENABLED` unset on a real production store   |
| `AUTH_SIGNIN_RATE_MAX`                                       | plain         | Sign-in attempts per IP per minute (default 20)                                 |

## Prepare the database

```bash
node scripts/db.mjs migrate        # applies migrations/ in order (owner connection)
node scripts/db.mjs roles          # creates or rotates app_runtime and sooner_auth
node scripts/db.mjs secrets        # generates local demo values and a signing key
node scripts/db.mjs seed           # demo store data
node scripts/db.mjs seed-login     # demo users from your DEMO_* values
```

Run `migrate` against a database before deploying code that needs a new migration. Migrations are append-only.

## Deploy

1. `aws amplifygen3 deploy` creates or updates the preview.
2. Run `pnpm check:bundle`, `BASE_URL=<preview> pnpm e2e`, and the Neon persona suite against a **test** database (never against the production database, which the persona suite writes to).
3. Check security headers, the sign-in redirect for `/store`, and PageSpeed.
4. Only after an explicit yes from the owner: `aws amplifygen3 deploy -e production`.

## After the hackathon

- Delete the deploy IAM user and its access key, and unset AWS variables in any shell or session that held them.
- Rotate the Neon owner password and the demo passwords, or turn the demo off by unsetting `DEMO_ENABLED`.
- Re-seed the demo store if its example data has been edited (`node scripts/db.mjs seed`).

## Rules

Never print, log or commit secret values. Show names and the last four characters only. Do not open a pull request unless asked.
