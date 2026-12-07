# Testing Converyn

Run tests from the repository root. API tests use real Express and an isolated PGlite PostgreSQL database. Browser tests use API mocks or isolated Express fixtures, depending on the spec. Hosted storage, credentials, and proxy behavior require a deployment smoke test.

| Command                                                        | Runs                                                  |
| -------------------------------------------------------------- | ----------------------------------------------------- |
| `pnpm test:unit`                                               | API and web unit suites                               |
| `pnpm test:api`                                                | Complete offline API suite                            |
| `pnpm test:web`                                                | Web unit suite                                        |
| `pnpm test`                                                    | API, web unit and Playwright suites                   |
| `pnpm test:e2e -- --workers=2`                                 | Offline API regression and browser suites in parallel |
| `pnpm --filter @nexus/api test tests/request-workflow.test.ts` | One API suite                                         |
| `pnpm --filter @nexus/api test:smoke`                          | Faster API regression smoke test                      |

Install Chromium once with `pnpm --filter @nexus/web exec playwright install chromium`. Use `pnpm test:e2e -- --ui` to inspect browser tests interactively. Extra arguments go to Playwright. The offline API run still executes in full.

Tests belong in `apps/api/tests/`, `apps/web/test/`, and `apps/web/e2e/`. Reuse `apps/api/tests/support/pglite-app.ts` for API fixtures. The [Playwright guide](../apps/web/e2e/README.md) documents browser fixtures and the separate live regression mode.

Before handoff, run `pnpm format`, `pnpm lint`, and `pnpm typecheck`. Run `pnpm build` for runtime or build changes.
