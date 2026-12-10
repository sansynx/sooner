# Costs and pricing

Sooner has two kinds of users and two very different cost stories.

| User       | What they pay  | Why                                                                                              |
| ---------- | -------------- | ------------------------------------------------------------------------------------------------ |
| Shopper    | Nothing        | The shopper app has no account and stores nothing on a server. Their phone does the work.        |
| Shop owner | A subscription | The store console, the database, sign-in and receipt signing run on shared cloud infrastructure. |

This file separates three things so nobody mistakes one for another:

1. **Published prices** (quoted from the vendors, with the date and the page).
2. **Estimates** (arithmetic on those prices using stated assumptions; they are not measurements).
3. **A pricing proposal** (a hypothesis for what a shop could be charged; no customer has been asked yet).

Nothing here is a measured bill. The project has had no paying customer and no production traffic worth billing. Measured numbers will replace the estimates once the AWS Billing and Neon usage views have real data.

## 1. Published prices (retrieved 10 Dec 2026)

AWS Amplify Gen 3, one plan for the whole account ([aws.amazon.com/amplify/pricing](https://aws.amazon.com/amplify/pricing/)):

| Plan     | Per month | Compute (including builds) | Memory         | Data transfer | Notes                                                            |
| -------- | --------- | -------------------------- | -------------- | ------------- | ---------------------------------------------------------------- |
| Basic    | $0        | 5 vCPU-hours               | 400 GB-hours   | 100 GB        | A resource pauses when its allowance runs out, so it never bills |
| Pro      | $20       | 100 vCPU-hours             | 1,000 GB-hours | 1 TB          | Custom firewall rules, gradual deployment, 15 custom WAF rules   |
| Pro Plus | $45       | 150 vCPU-hours             | 1,500 GB-hours | 50 TB         | Bot control, advanced DDoS protection                            |

Overage rates (off by default; if enabled the bill never exceeds the plan price plus the cap you set): $0.016 per GB-hour of memory, $0.12 per vCPU-hour of active CPU. There is no per-seat charge.

Neon Postgres ([neon.com/pricing](https://neon.com/pricing)):

| Plan   | Price                                               | Included                                                   |
| ------ | --------------------------------------------------- | ---------------------------------------------------------- |
| Free   | $0                                                  | 100 CU-hours a month per project, 1 GB storage             |
| Launch | Usage based: $0.106 per CU-hour, $0.35 per GB-month | Neon's own typical spend for light load, 1 GB: $15 a month |

Better Auth is open source and runs inside the app, so it has no licence fee.

## 2. What Sooner costs to run (estimate)

Sooner is multi-tenant: every store shares one app and one database, kept apart by row level security. So most cost is a fixed platform fee, and the cost per store falls as stores are added.

**Today (hackathon stage):** Amplify Basic and Neon Free allowances are the intended footing, which is $0 a month. Confirm the plan in each console before relying on this; the AWS budget alerts at 50% and 80% are already set.

**Assumptions for the scenarios** (all are assumptions, not measurements):

- Neon compute runs while stores are open: one compute unit for 16 hours a day at 100 stores, two for 24 hours a day at 500 stores. At 10 stores, use Neon's own typical-spend figure of $15.
- Each store adds about 0.15 GB of data a year (sales lines, batches, audit rows). Storage is counted at that full first-year size for every store, which overstates it.
- Hosting stays inside the Amplify plan allowances. A 1 GB server running all month is 720 GB-hours, inside the Pro allowance of 1,000.
- Excluded: domain, email, support, payment processing, tax, staff time, labels and printers.

| Stores | Amplify plan  | Neon (compute and storage)                                     | Estimated total a month | Per store a month |
| ------ | ------------- | -------------------------------------------------------------- | ----------------------- | ----------------- |
| 10     | Pro, $20      | $15 (Neon's typical spend)                                     | $35.00                  | $3.50             |
| 100    | Pro, $20      | 480 CU-hours x $0.106 = $50.88, plus 15 GB x $0.35 = $5.25     | $76.13                  | $0.76             |
| 500    | Pro Plus, $45 | 1,440 CU-hours x $0.106 = $152.64, plus 75 GB x $0.35 = $26.25 | $223.89                 | $0.45             |

Reading it: the platform costs about $35 a month before the first customer is large enough to matter, and well under a dollar per store at scale. The shopper side adds only static hosting transfer, which the plan allowances cover.

## 3. Pricing proposal for shop owners (hypothesis, untested)

Sooner is a product for shops, so it is priced per store a month, billed monthly or yearly. The shopper app stays free.

| Plan    | Price (USD)         | For                  | Includes                                                                                        |
| ------- | ------------------- | -------------------- | ----------------------------------------------------------------------------------------------- |
| Starter | $29 a store a month | One independent shop | Console, receiving, markdowns, rescue shelf, till, reports, signed receipt QR, up to 5 staff    |
| Growth  | $99 a month         | Up to 5 stores       | Everything in Starter, unlimited staff, owner and manager roles, per-store reports, audit trail |
| Chain   | Quote               | More than 5 stores   | Single sign-on, data export, onboarding, a service agreement                                    |

Yearly billing at ten times the monthly price (two months free) is the first offer to test. Prices in other currencies would follow the store's region (India defaults to INR in the app).

What the arithmetic says, from the estimates above:

- The $35 a month platform fee at launch is covered by two paying Starter stores ($58).
- At 100 stores the estimated infrastructure cost is $0.76 a store, about 3% of the Starter price. At 10 stores it is $3.50, about 12%. Support, sales and onboarding will cost more than hosting.
- A shop earns the subscription back when it rescues enough stock: break-even units a month = price divided by the cost of one rescued unit. As a purely hypothetical example, if a rescued unit costs the shop $2, the $29 plan is recovered by rescuing 15 units a month. The reports page shows each store its own rescued value at cost, so the shop can check this itself.

What would change these numbers: real traffic (Neon compute and Amplify CPU), whether shops want hardware like label printers, and what shops say they would pay. None of that has been tested.

## How to replace estimates with measurements

1. AWS Billing and Cost Management: record the Amplify line items for a full month.
2. Neon console, Usage: record compute hours and storage for the production project.
3. Divide by the number of active stores and update the table in section 2 with the dates.
