# PG-041 Phase 2.2 test implementation

The accepted design has 29 unique cases, 25 implementable cases, 181 assertion IDs, 76 coverage rows, 13 boundary rows and 29 hypotheses. Four contracts remain deferred. The implementation adds 16 selected case declarations and an additive assertion group. The Express fixture registers a separate lifecycle declaration that is not a case runner slot.

| Source                                                               | Assigned cases and change                                                                                                                     |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| apps/api/tests/features/people-hr-logs/logs.test.ts                  | Retains the original combined registration. T004 keeps the nine original status assertions and checks exact error JSON on the same responses. |
| apps/api/tests/features/people-hr-logs/pg041.test.ts                 | T010–T014 real HTTP against disposable PGlite, plus T015 direct projection.                                                                   |
| apps/web/e2e/people-hr-logs.pg041.spec.ts                            | T016–T023, intercepted list only in the mock verification. Late completion and actual fetch abort use separate assertions.                    |
| apps/web/playwright.pg041.config.ts                                  | One Chromium project, one worker, zero retries, mode-specific files, loopback-only app target and inert mock proxy.                           |
| apps/api/tests/support/pg041-browser-server.ts                       | Owned PGlite and Express lifecycle, real session bootstrap, receipt capture and independent stored-state channel for T024.                    |
| apps/web/e2e-integrated/people-hr-logs.pg041.spec.ts                 | T024 real Chromium to owned Next rewrite to Express and embedded persistence, with separate fixture control traffic outside that boundary.    |
| apps/api/tests/features/people-hr-logs/pg041-postgres.integration.ts | T025 real native Express reader, test-only Prisma adapter observation, independent writer acquisition, and independent pg observer.           |

The retained unit selection is the original People & HR route-policy iteration. The original browser declaration still runs at 1440 and 390. The inherited design reports are preserved, with an execution addendum appended to the adversarial report.

Implementation limitations are recorded at case and assertion level in Final Verification. A passing declaration is narrower than the full approved case if a nested assertion is absent or inaccessible. The expanded native runner uses a backend-stamped three-effect employee-create baseline and a fresh commit adds one eligible profile effect to the first operation and a second three-effect producer operation. T024 independently exercises the actual HTTP employee producer. The projection, query and transaction code are unmodified.

## Audited declaration and preservation counts

The source contains 16 new case declarations: six in pg041.test.ts (T010–T015), eight in the mocked browser spec (T016–T023), one actual rewrite spec (T024), and one native spec (T025). Each contributes one case slot. The PG041 owned browser fixture declaration is infrastructure and excluded. The one T004 additive envelope group extends the original validation loop in logs.test.ts while retaining all nine original status assertions in that declaration. The three retained source declarations contribute four selected slots: one original route-policy People & HR iteration, one original API declaration, and two iterations (1440px and 390px) of the original browser declaration. The audit changed none of those sources, selectors, assertions, cases or slots.
