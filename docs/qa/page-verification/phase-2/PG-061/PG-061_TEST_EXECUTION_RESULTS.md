# PG-061 Phase 2.2 execution results

The [evidence archive](PG-061_PHASE_2_2_EVIDENCE/) contains command-associated preflights, full output, initial failures, receipts and numeric exits. Raw attempts are preserved independently.

| Attempt            | Result                                                                                                                                                                                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API 01             | `node scripts/run-tests.mjs tests/features/services/pg061-overview.test.ts` from `apps/api`. Exit 0. Five primary selections and 24 nested checks passed.                                                                                               |
| API 02             | Same runner with `--test-name-pattern=T004\|T005`. Exit 0. Two primary selections and nine nested checks passed. The exact private template object and distinct-date array were added.                                                                  |
| Mocked Chromium 01 | Both overview specs, one worker and line/JSON reporters. Exit 1. Ten passed and two failed. T014 read the symbol and accessible label together. T015 V064 stayed on the origin URL within the 5-second assertion window.                                |
| Mocked Chromium 02 | Focused T014–T016. Exit 1. T014 and both first T015 variants passed. T016 V066 reached the test timeout and the later lanes did not finish.                                                                                                             |
| Mocked Chromium 03 | Focused T016. The owned upstream received the held GET. The worker timed out. See the [final register](PG-061_FINAL_VERIFICATION.md) for subsequent targeted evidence.                                                                                  |
| Mocked Chromium 04 | Focused T015–T016, exit 1. V064 hit the cold-route step timeout. V065 passed. V066 recorded upstream close without the Chromium abort observer. V067/V068 observed two mount-time catalog requests. V069 used an outdated accessible account-menu name. |
| Mocked Chromium 05 | Focused T015–T016, exit 0. Warmed the owned routes, armed held revisions after a settled baseline, used a same-document handoff for cancellation and used the source-confirmed menu name. Both T015 widths and all four T016 iterations passed.         |
| Mocked Chromium 06 | Focused T014 and T016, exit 0. The four measured widths recorded filter and table geometry and no measurement-triggered catalog GET. All four T016 iterations passed, including release of A's late request after B's catalog appeared.                 |
| Genuine rewrite 01 | `powershell -NoProfile -File scripts/tests/run-pg061-rewrite.ps1` with owned API/web mirrors and attempt output. Exit 1. The compiler lacked the checked-in certificate asset in the mirror and Express never opened the listener.                      |
| Genuine rewrite 02 | Same wrapper after copying the required certificate. Wrapper and Playwright exit 0. The standalone Express numeric exit was blank in the recorded output.                                                                                               |
| Native 01          | `powershell -NoProfile -File scripts/tests/run-pg061-native.ps1 -Mirror <owned mirror>`. Exit 2. Compiler rejected an inferred PID-array type.                                                                                                          |
| Native 02          | Same wrapper, fresh disposables and corrected PID type. Exit 1. The fixture lacked its synthetic JWT signing key.                                                                                                                                       |
| Native 03          | Same wrapper, fresh disposables and process-local random JWT key. Exit 0. T019 and V077/V078 passed.                                                                                                                                                    |

T018 used the real Chromium → Next.js → Express → embedded PGlite chain. The admitted ADMIN returned ordered IDs `pg061-active`, `pg061-inactive`. The separate USER portal session redirected to `/dashboard`. Direct Express requests returned 403 for USER and 401 for anonymous. Raw receipt bytes record the correlation identifiers, HTTP methods and outcomes. Independent SQL compared 102 scoped tables with zero changes after excluding permitted session activity.

T019 observed the original root and package reads at Read Committed. The production root read completed before the package statement reached its hold point. The independent writer and observer used backend PIDs 1036 and 1037. In V077 the held result was Original / 1750.25 and the fresh result Revised / 1750.25. In V078 the held and fresh results were Original / 1250.50. Both arrays preserved A then B. Independent equality checked the protected population after allowing only the two explicitly owned writer fields and session activity. The raw trace preserves separate driver dispatch and completion ordinals and actual pool identities. No shared snapshot guarantee is inferred.

## Quality gates

| Gate                | Outcome                                                                                                                                                                                                                                  |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm format`       | NOT RUN. The root write scope includes files beyond this assignment's recoverable changes.                                                                                                                                               |
| `pnpm lint`         | Wrapper attempted offline and exited 1 before ESLint dispatch. The pnpm store operation lock returned access denied (Windows error 5). Focused direct ESLint exited 0.                                                                   |
| `pnpm typecheck`    | Root wrapper NOT RUN. It invokes Prisma generation and Next type generation. Direct API test-tree no-emit check exited 0.                                                                                                                |
| `pnpm format:check` | Wrapper attempted offline and exited 1 before Prettier dispatch, with the same store lock denial. Scoped direct Prettier first exited 1 for the new synthetic upstream fixture. The fixture was formatted and the scoped check exited 0. |
| `git diff --check`  | Tracked exit 0. Separate cached exit 0.                                                                                                                                                                                                  |

See [quality evidence](PG-061_PHASE_2_2_EVIDENCE/quality-and-source.txt) for exact scoped command paths. The final archive also records formatting and custody rechecks.

## Targeted browser outcomes

T014 verified compact column treatment at 390 and 639 px and separate columns at 640 and 1440 px. Table widths were 310, 559, 560 and approximately 1087.53 px respectively. The independent viewport measurements equaled the document widths. The accessible flag labels were checked in their exact text spans after the first run had included the decorative glyph in its text scope.

T015 verified both keyboard filters, visible options, Escape focus return, conditional reset and the exact `/services` handoff at 390 and 1440 px. The destination focus attachment and successful Tab traversal are in attempt 05.

T016 independently verified Chromium `net::ERR_ABORTED` and the owned upstream's closed socket, successful delivery and JSON consumption of the obsolete 200, delivered obsolete 503 without a stale alert, and Account A teardown followed by exact Account B rows after release of A's held request. The initial timeout, duplicated mount requests and outdated account-menu locator remain recorded in attempts 02–04.

## Exact wire and final compiler checks

Native attempt 04 ran the same verified disposable PostgreSQL boundary to assert the exact serialized decimal strings emitted by the real held and fresh reads. The runner exited 0 and retained both iterations. The original amount serialized as "1250.5" and the revised amount as "1750.25". Database numeric text and response formatting are retained separately in the raw native evidence.

The scoped web test compilation initially exited 2 because the synthetic department color literals widened to string. A type-only fixture annotation corrected the compilation without changing the emitted JavaScript or fixture values. The original and corrected compiler attempts are archived.
