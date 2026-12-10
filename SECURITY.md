# Security policy

## Reporting a vulnerability

Please report privately through GitHub: **Security, then Report a vulnerability** on this repository. Do not open a public issue. Include steps to reproduce and the affected version. You will get an answer within a few days.

## Scope

In scope: signature checks on basket QR codes, the `/api/sign` endpoint, the public key registry, row level security in `migrations/`, headers and anything that could send shopper data off the device.

Out of scope: findings that need a rooted device, missing rate limits on the in-memory limiter (documented as best effort), and the demo store's example data.

## What is protected and how

See [docs/SECURITY.md](docs/SECURITY.md). Short version: shoppers store nothing on a server, baskets are signed (ES256) and carry no prices or identity, secrets live only in the Amplify secret store and the gitignored `.local/` folder, and every database table has row level security.
