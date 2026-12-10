# Submission pack

Everything needed for the AWS "Amplify Your Ideas" submission form, in one place. Copy the values below; nothing here is secret.

## Fields

| Field                | Value                                                                                                                                                      |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Project name         | Sooner                                                                                                                                                     |
| Tagline              | Sell it sooner. Use it sooner.                                                                                                                             |
| Category tag         | `#commercial-potential`                                                                                                                                    |
| Competition tag      | `#AWSAmplifyCompetition`                                                                                                                                   |
| Live URL             | https://sooner.amplify.app                                                                                                                                 |
| Repository           | https://github.com/sansynx/sooner (public, MIT)                                                                                                            |
| Demo video           | [video/sooner-launch.mp4](../../video/sooner-launch.mp4), 2:35, 1080p. Upload to the platform the form asks for (for example YouTube, unlisted or public). |
| Article              | [ARTICLE.md](ARTICLE.md), about 1,100 words. Publish it (for example on dev.to or Medium) with both tags and paste the link.                               |
| Amplify skill proof  | [AMPLIFY_SKILL.md](AMPLIFY_SKILL.md)                                                                                                                       |
| Architecture diagram | [docs/architecture.svg](../architecture.svg)                                                                                                               |
| Costs                | [docs/COSTS.md](../COSTS.md)                                                                                                                               |

## One-paragraph description

Sooner helps a food store sell short-dated stock at a fair price before it is wasted, and helps the shopper use what they bought. The store receives GS1-labelled deliveries, sees what expires first, approves markdowns, puts items on a rescue shelf and sells the oldest stock first. Each sale produces a signed receipt QR. The shopper scans it with no account; their phone verifies the signature, keeps a pantry on the device and offers calendar reminders. The app runs on AWS Amplify Gen 3 with Neon Postgres and Better Auth, and shopper data never reaches a server.

## Video description (first line exactly)

```
#AWSAmplifyCompetition
Sooner: sell it sooner, use it sooner. Live app: https://sooner.amplify.app  Code: https://github.com/sansynx/sooner
```

## Before you submit

1. Open the live URL in a private window, choose **I run a store**, then **Try the demo as the owner**, and confirm Today loads.
2. Confirm the repository opens without signing in to GitHub.
3. Confirm the hackathon rules allow an external database (Neon). If they do not, see "Database" in [ARCHITECTURE.md](../ARCHITECTURE.md).
4. Publish the article and the video, then paste their links into the form.
