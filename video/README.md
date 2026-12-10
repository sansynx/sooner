# Sooner launch video

Length 2:35, 1080p, 30 fps, H.264 with AAC audio. File: `sooner-launch.mp4`.

How it was made: scenes are HTML animated with the Web Animations API and rendered frame by frame with Playwright; app footage was recorded from the live site (read-only parts) and from a local copy running against a test database; narration is a synthetic neural voice (Piper); transitions, a soft music bed and loudness normalisation were assembled with ffmpeg. Nothing in the video is fabricated: the terminal scene shows real commands only, and no cost or savings figures are quoted.

## Transcript

### Intro

Hey everyone, so, this is Sooner. One idea, said two ways. Sell it sooner, if you run a food store. Use it sooner, if you bought the food.

### The shopper

Let's start with you, the shopper. Monday: a big shop. Chicken, yoghurt, bread. By Wednesday, you can't remember what's in the fridge. Friday night, you're opening the bin, not the oven.

### The shop

Now picture the shop. Every batch has a different date. The markdown comes late, or never. So good food gets thrown away.

### One QR code

We joined both sides with one QR code. The store sells risky stock first, at a fair price. The shopper gets a reminder in their own calendar, before it's too late.

### Live app

This is the live app, running on AWS Amplify. On the store side, jump in as the demo owner. Today shows exactly what expires first.

### Store demo

A delivery comes in. Scan the labels: every batch gets its own date. Sooner suggests markdowns. A manager approves them. At the till, the oldest stock sells first, and the rescue price applies. Then: a signed receipt QR.

### Shopper demo

Now the shopper. No account, no sign-up. They scan the code. The phone checks the signature. Items land in the pantry, with reminders in their own calendar. Nothing about the shopper is ever sent to us.

### Architecture

How does it fit together? One Next.js app on AWS Amplify. The console calls server actions, which sign staff in with Better Auth. They query Neon Postgres as that person, so row-level security keeps stores apart. After a sale, the server signs the receipt with a key that never leaves it. The basket travels after the # in the link. Browsers never send that to a server. The phone verifies it alone and keeps the pantry on the device.

### Security

Sign-up is closed, passwords are hashed, every query is parameterised. We tested cross-store access and injection. And we're honest: not SOC 2 or FedRAMP certified yet. Our privacy page says so.

### AWS Amplify

We shipped it with the Amplify Gen 3 CLI and its agent skill. Secrets out of the code. Preview first. A yes before production.

### Outro

That's Sooner. Sell it sooner. Use it sooner. Live on AWS Amplify. Open source. Thanks so much for watching!
