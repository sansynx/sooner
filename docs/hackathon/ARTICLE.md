# I built Sooner to cut food waste and make groceries more affordable

I built Sooner for the AWS Amplify Your Ideas Competition in the Social Good category (`#social-good`).

[Try the live app](https://sooner.amplify.app) · [Browse the source code](https://github.com/sansynx/sooner) · [Watch the 2:35 demo](https://github.com/sansynx/sooner/blob/main/video/sooner-launch.mp4)

A tub of yoghurt that expires tomorrow can sit next to one with a week left. If the shop spots it in time, someone who plans to eat it tonight could buy it for less. If nobody spots it, the shop might throw it away while the shopper pays full price for the one beside it.

That small window is what I built Sooner around. It helps grocers find food they can still sell, mark it down while shoppers have time to use it, and make those prices easy to find. Once the food goes home, a receipt QR code helps the shopper remember what's in the fridge and when to use it.

## Getting a markdown onto the shelf in time

Staff scan or paste the GS1 label when a delivery arrives. Sooner records the date for each batch, so the shop can tell which case needs attention even when both cases contain the same product. A manager can approve a suggested markdown and move the stock to a rescue shelf. Shoppers can see a store's rescue prices online, and the till applies the markdown at checkout.

The till takes stock from the earliest eligible batch. Expired, recalled and quarantined batches are excluded. I also tested what happens when two tills try to sell the last unit at the same time. The Postgres transaction lets one sale succeed. I'd write that test earlier next time, before building the checkout screens.

## Helping shoppers use what they bought

A markdown saves money at the till. There's still a chance the food gets forgotten at home, especially when several things need using in the next few days. Sooner puts a signed QR code on the receipt. The shopper can scan it, see which items to use first, and add reminders to the calendar they already use. There's no account to create.

The decision that simplified the build was putting the basket inside the QR code. The item names, quantities and dates go after the `#` in the URL. Browsers leave that part out of the request to the server. The shopper's browser verifies the signature and stores the pantry on the device. That gave me a way to offer reminders without collecting a shopper's email address or keeping their basket on the server.

## How I used AWS Amplify

I installed the `aws-amplify` skill through the AWS Agent Toolkit and used its guidance to deploy the Next.js app on Amplify Gen 3. Amplify builds and hosts the app. Better Auth handles staff sign-in, and Neon Postgres stores the shop's stock and sales.

My tip for other builders is to try the path a first-time visitor would take on a phone while the app is still in preview. Mine was opening the home page and tapping through to an example receipt. That exposed a slow first render on mobile, which I fixed before promoting the build. [AWS deployment guide](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-with-ai-agents.html) · [Amplify skill installation record](https://github.com/sansynx/sooner/blob/main/docs/hackathon/AMPLIFY_SKILL.md)

## What it costs and how I'd measure the impact

I estimate the demo costs **$0 per month** within the Amplify Basic and Neon Free allowances. For a small paid rollout, I modelled **about $35 per month** in shared infrastructure. That's $20 for Amplify Pro and about $15 for a lightly used Neon database. These figures are estimates based on published prices. [Cost breakdown](https://github.com/sansynx/sooner/blob/main/docs/COSTS.md)

I'd run a pilot with a neighbourhood grocer that serves shoppers on tight budgets. I'd compare how much short-dated stock the shop throws away before and during the pilot, and track what shoppers save against the regular shelf price. I'd also ask shoppers whether they could find the discounts in time and whether the reminders helped them use the food.

The demo shows how the workflow works. A pilot would tell me if Sooner helps shoppers bring home more affordable food and throw less of it away.
