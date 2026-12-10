# Sooner helps grocers sell food before its date

AWS Amplify Your Ideas Competition · Commercial Potential · `#commercial-potential` · `#AWSAmplifyCompetition`

[Try Sooner](https://sooner.amplify.app) · [Browse the MIT-licensed code](https://github.com/sansynx/sooner) · [Watch the 2:35 demo recording](https://github.com/sansynx/sooner/blob/main/video/sooner-launch.mp4)

Two cases of yoghurt can sit on the same shelf with different dates. To a till, they're usually the same product. To the person stocking the shelf, the case that expires tomorrow needs attention first. Then a shopper buys one of those tubs, takes it home, and gets a receipt that tells them what they paid. The date stays on the lid.

I built Sooner for those two moments. A shop can see which batches are due first, mark them down in time, and sell them at the rescue price. The shopper can scan a QR code on the receipt and put the date in the calendar they already use.

## What happens at the shop and at home

When a delivery arrives, staff scan or paste the GS1 label. Sooner records the batch and its date, then shows what needs attention on the Today screen. A manager approves a suggested markdown and staff can put the marked-down item on a rescue shelf. The till applies the rescue price and takes stock from the earliest eligible batch. Expired, recalled and quarantined batches are excluded.

After the sale, Sooner generates a printable receipt with a signed QR code. Scan it and the browser verifies the receipt, shows which items to use first, and offers an `.ics` file for calendar reminders. The pantry stays on the phone in IndexedDB. The shopper can try the whole flow without creating an account.

## The decision that changed the build

The receipt could carry the basket itself. It didn't need to carry a link to a basket stored on the server. The QR puts the signed item names, quantities and dates after the `#` in the URL. Browsers leave that part of the URL out of the request. Sooner serves the shopper page and publishes the verification key, then the browser checks the receipt and reads the dates locally. I could leave shopper accounts and receipt storage out of the build.

At the till, I learned to test the race between two real sales. If two staff members scan the last tub at once, a stock check in the UI can't settle who gets it. Sooner allocates stock inside a Postgres transaction. The database test submits both sales and checks that exactly one succeeds. I'd write that test earlier next time, before spending time on the screens around the till.

## How I used AWS Amplify

I installed the `aws-amplify` skill through the AWS Agent Toolkit. Its guidance led me to Amplify Gen 3 and the Next.js adapter. Amplify builds and hosts the app and keeps deployment secrets out of the repository. Better Auth handles staff sign-in, and Neon Postgres stores stock and sales. Row-level security keeps stores' data separate.

My tip for another builder is to use the preview to try the shortest path a judge will take. On Sooner, that was opening the home page on a phone and tapping through to an example receipt. The shopper page was slow to show up on mobile in the first preview. I fixed the first render before promoting the build. If you're starting with the same stack, the [AWS guide to deploying with an AI coding agent](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-with-ai-agents.html) covers the skill and the preview workflow. The [installation record](https://github.com/sansynx/sooner/blob/main/docs/hackathon/AMPLIFY_SKILL.md) shows how I used it.

## What it costs

My estimate for the hackathon demo is **$0 per month** while it stays within the Amplify Basic and Neon Free allowances. For a small paid rollout, I modelled **about $35 per month** in shared infrastructure. That's $20 for Amplify Pro and about $15 for a lightly used Neon database. The figures come from published prices and usage assumptions. I haven't measured a month of customer traffic yet. [Cost breakdown and assumptions](https://github.com/sansynx/sooner/blob/main/docs/COSTS.md)

I chose Commercial Potential because a grocer can measure whether the app earns its keep. I would start with one shop and track units written off, when markdowns happen, and how much marked-down stock actually sells. I'd also watch staff receive a delivery and ask shoppers to set a reminder on their own phones. Those are the tests I want before charging a store.
