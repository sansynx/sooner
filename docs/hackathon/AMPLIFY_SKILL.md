# AWS Amplify skill evidence

I installed the Amplify skill through the AWS Agent Toolkit on December 9, 2026. The output below is an excerpt from the installation.

```text
$ aws agent-toolkit add-skill --skill-name aws-amplify
Installed aws-amplify (v3)
```

The skill guided the choice of Amplify Gen 3 and the Next.js adapter. The [build configuration](../../amplify.jsonc) shows how Amplify installs dependencies, builds the Next.js app, and finds the resulting output.

I used a preview deployment to check the store and shopper flows before promoting the app. The first preview exposed a slow initial render on the shopper page on mobile, which I fixed before production. The [live app](https://sooner.amplify.app) runs on Amplify, with Neon Postgres storing stock and sales.

[AWS guide to deploying with an AI coding agent](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-with-ai-agents.html)
