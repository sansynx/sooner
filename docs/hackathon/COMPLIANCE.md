# Hackathon compliance checklist

AWS "Amplify Your Ideas". Category tag `#commercial-potential`, competition tag `#AWSAmplifyCompetition`. Status reflects this repository on 10 Dec 2026. Items only the owner can do are marked **Owner**; the full list is in [SUBMISSION.md](SUBMISSION.md).

| Requirement                            | Status                                                                   | Evidence                                              |
| -------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------- |
| Public repository                      | Public, `main` is protected                                              | https://github.com/sansynx/sooner                     |
| Open source licence                    | MIT                                                                      | [LICENSE](../../LICENSE)                              |
| Judge-oriented README                  | Done                                                                     | [README.md](../../README.md)                          |
| Live public URL                        | Done: https://sooner.amplify.app (demo buttons on)                       | [DEPLOYMENT.md](../DEPLOYMENT.md)                     |
| Demo video under 3 minutes             | Done: 2:35, stored in the repo. **Owner**: upload it where the form asks | [video/](../../video/)                                |
| Article of at least 700 words          | Draft ready. **Owner**: publish it and paste the link                    | [ARTICLE.md](ARTICLE.md)                              |
| Amplify skill evidence                 | Done, real evidence only                                                 | [AMPLIFY_SKILL.md](AMPLIFY_SKILL.md)                  |
| Cost information                       | Published prices, labelled estimates, pricing proposal                   | [COSTS.md](../COSTS.md)                               |
| Shopper app stores nothing server-side | Done, tested                                                             | `tests/e2e/privacy.spec.ts`                           |
| No secrets in git                      | Done: working tree and full history audited                              | `.gitignore`, `scripts/check-bundle.mjs`, CI gitleaks |
| External database allowed              | **Owner**: confirm the rules allow Neon Postgres                         | [ARCHITECTURE.md](../ARCHITECTURE.md), "Database"     |
