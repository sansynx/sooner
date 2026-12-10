# Sooner: sell it sooner, use it sooner

**Category tag: #commercial-potential** &nbsp; **Competition tag: #AWSAmplifyCompetition**

Live app: https://sooner.amplify.app &nbsp;|&nbsp; Code: https://github.com/sansynx/sooner (MIT) &nbsp;|&nbsp; Demo video: `video/sooner-launch.mp4` in the repository

## The problem, from two points of view

Picture the shopper first. On Monday you do a big shop: chicken, yoghurt, bread. By Wednesday you cannot remember what is in the fridge. On Friday night you are opening the bin, not the oven. The receipt in your bag lists prices. It says nothing about when to eat what.

Now picture the shop. Every delivery brings batches with different dates. Stock that is close to its date hides in the backroom. The markdown comes late, or never, and good food is thrown away.

These are the same loss seen from two sides, and almost nothing connects them. Sooner does, with one signed QR code.

## What Sooner does

**For the store**, a console that runs a short loop. Receive a delivery by scanning or pasting GS1 labels, which carry the batch and the date. See what expires first on a Today screen. Approve a suggested markdown (managers and owners only). Move the item to the rescue shelf with a barcode sticker. Sell at the till, where stock is allocated first-expiry-first-out and the rescue price applies automatically. Recalled, quarantined and expired batches can never be sold, and stock can never go negative, even when two tills race for the last unit.

**For the shopper**, a web app with no account. The till prints a QR code on the receipt. The shopper scans it; the phone checks the signature, lists every item with the days left, soonest first, and offers calendar reminders as a standard `.ics` file. The shopper's pantry lives in IndexedDB on the phone. Nothing about the shopper is ever sent to us.

## Why this has commercial potential

The shop gets something it can measure: fewer units written off, a clear view of what sells at which discount, and a receipt that shoppers actually keep. The shopper pays nothing and installs nothing. Because the shopper side needs no account, no app-store listing and no stored personal data, a store can add it to its receipts without a login system or a data protection programme, which matters more to a small grocer than any feature.

The model is a subscription per store. A proposed Starter plan is $29 a store a month, with a Growth plan for up to five stores and a quote for chains. The shared platform costs about $35 a month at launch, which two paying stores cover, and an estimated $0.45 to $3.50 per store a month as stores are added. These are estimates built from published AWS Amplify and Neon prices with stated assumptions. They are not measured bills, and no shop has been asked to pay yet. The workings are in `docs/COSTS.md`.

## How it is built, and where AWS Amplify fits

Sooner is one Next.js 16 app hosted on AWS Amplify Gen 3 in us-east-1, with a preview environment and a production environment.

- **Amplify** hosts the app, builds it with the Next.js adapter, and holds the secrets: database URLs, the Better Auth secret and the receipt signing key are set with `aws amplifygen3 var set <NAME> --secret` and never appear in the repository.
- **Better Auth** signs staff in. Sign-up is closed; the owner adds staff and managers. Passwords are hashed.
- **Neon Postgres** holds each store's data. Server actions call SQL functions as the signed-in user, so row level security keeps one store from reading another's rows. Stock moves are atomic in the database.
- **Signed receipts.** After a sale the server signs a basket with ES256. The QR holds a compact payload (names, quantities and dates, no prices, no identity) in the URL fragment after the `#`, which browsers never send to a server.
- **The shopper side** verifies the signature against the store's published keys using Web Crypto, with no library, and stores the pantry on the device.

The architecture diagram in the repository shows this flow end to end, and the demo video walks through it step by step.

## Building it with the Amplify skill

The build used an AI coding agent with the `aws-amplify` skill installed through the AWS Agent Toolkit. The skill shaped real decisions. It steered the project to Amplify Gen 3 and the Next.js adapter. It set the deployment rules: secrets out of code, a preview before production, and the owner's explicit yes before anything goes to production. When the deploy user was denied access to the Gen 3 commands, the agent stopped and asked before widening the policy. When the first preview was slow on mobile, production waited until the first paint was fixed and measured. The evidence, with the limits hit along the way, is in `docs/hackathon/AMPLIFY_SKILL.md`.

## Trust, tested

Security was treated as part of the product. The suite checks that protected routes bounce to sign-in, that wrong passwords fail, that sign-up is closed, that session cookies are HttpOnly, that one store cannot read or change another, and that injection attempts do nothing. A browser test records every request on the shopper pages and fails on any server write or third-party host. The repository carries 96 unit tests, 25 database tests, 13 public end-to-end tests, and console persona suites that pass in Chromium, Firefox and WebKit. Local Lighthouse runs score 100 for accessibility, best practices and SEO on public pages.

We are also plain about the limits. Sooner is not SOC 2, ISO 27001 or FedRAMP certified, and the privacy page says so. There has been no external penetration test, and account lockout, MFA and password-reset email are still to do.

## Designed for people who read date labels closely

Older shoppers are the people most likely to read a date closely and the ones most often failed by small grey text. Sooner offers text up to 200 percent, bold, looser spacing, a reading font, high contrast and a Reduce transparency switch, keeps every layout inside a 320-pixel screen at the largest settings, and never shows status by colour alone. Automated accessibility checks cover every page. We have not yet tested with real users and do not claim otherwise.

## What comes next

A pilot with one real store and its shoppers comes first, because the numbers that matter (units rescued, markdown depth, receipts scanned) can only come from real use. After that: account lockout and MFA, an offline service worker for the shopper app, an optional stateless email receipt, and a move to Amplify managed Postgres if the customer or the rules require it. The database adapter and migrations are already provider neutral.

Sell it sooner. Use it sooner.
