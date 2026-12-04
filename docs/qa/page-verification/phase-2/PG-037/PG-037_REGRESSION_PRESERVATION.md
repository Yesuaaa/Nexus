# PG-037 Regression preservation

## Checkout and prior findings

Entry `293-test-full-system-audit-for-verifying-recent-changes` and full HEAD `f5b46740a3b425e53e48673261d0917c54f973c9`. The index was empty. Entry contained eight untracked design reports, an inherited unstaged cumulative ledger and an inherited unstaged Next environment declaration. No compose override was present. The Phase 2.1 merge from `40ab494f2325ee606e881a4fa54bac7b6981ced0` changed the shared ADMIN assistant launcher default, the public service slug schema, and dotenv startup ordering. It did not change the reconciliation source paths used here. The actual test servers avoid the API entrypoint and the Next fixture has no repository dotenv files. The prior scanner exclusion was retained and scanner effects were not verified.

The seven non-adversarial design reports were preserved. The adversarial report received an execution addendum. The cumulative ledger retained its Phase 2.1 and earlier records. PG-036 remains 34 PASS and six contracts, with separate staff ownership/publication evidence, generation-only lost-reply recovery and bounded prior interleaves. PG-035 retains both failures and six contracts, including extra field names in an authorized synthetic fixture. PG-028 remains OPEN, with no remote investigation or current clearance. PG-001 through PG-018 backfill and Attendance Stage 3 evidence remain historical.

## Assertion and selection custody

| Original site                                                         | Change and scope                                                                                                                                                                                                                                                                   |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/e2e/payroll-reconciliation.spec.ts`                         | T003 block appended to the original Admin reviews a recorded exception declaration. Both original Browser templates ran. Original click, body, refreshed-display and evidence assertions were retained.                                                                            |
| `apps/api/tests/features/payroll/phase5.test.ts`                      | Imports the test-only additive verifier and invokes it at the end after the prior helpers. Original assertions, provider switching, shared hooks and original cases remain. The six groups run independently inside the existing parent and preserve failures via aggregate error. |
| `apps/api/tests/features/payroll/postgres-concurrency.integration.ts` | T020 different-key block appended after same-key result/body/decision-count and lifecycle checks in the exact PAY-API-007 child. Optional first-waiter notification used only by the new operation. This parent remained unexecuted in this phase.                                 |
| `apps/api/tests/features/payroll/reconciliation.test.ts`              | Three original evaluator declarations ran unchanged.                                                                                                                                                                                                                               |

## Generated-file custody

Entry SHA-256 values, hexadecimal:

- `apps/web/next-env.d.ts`: `0F70629890B72A0A82E91972CC032C04B658B26C265373CB711CF576BFBF8FCC`.
- `apps/web/.next/types/validator.ts`: `3E67CA1B2C580ED3EA7C2A296EFA83C4DAB1BD9E2D4751F497992EEF804787AA`.
- `apps/web/.next/dev/types/validator.ts`: `A11161D5A15D30C86FC91367F9A5CECB14D2628573472F6F191E17B12E486DCF`.
- `.gitleaksignore`: `CCF74D95697530059C9C3AF8D8CB4FD541F0291CEC1E2C89AE77F7F39AEB291F`.

Typecheck temporarily generated a validator and Next env import while checking with the validators in place. The two outputs changed by the tracked typecheck were restored to the bytes captured immediately before each gate. The inherited next-env and stable validator matched Phase 2.2 entry. The ignored development validator later differed before the closing gate (SHA-256 B3044F1CED7452303D02C2847970F4850985FCCA93779502B0D6A6435C07764F); the cause was not attributed and that later file was preserved. No conditional isolation was used. A complete Phase 2.2 entry hash list for other ignored Next generation outputs was unavailable. No claim is made about their byte identity. See [execution](PG-037_TEST_EXECUTION_RESULTS.md) and [final verification](PG-037_FINAL_VERIFICATION.md) for gates and remaining coverage.

## Final edit scope

- Original declaration sites: `apps/api/tests/features/payroll/phase5.test.ts`, `apps/api/tests/features/payroll/postgres-concurrency.integration.ts`, `apps/web/e2e/payroll-reconciliation.spec.ts`.
- New API and Unit declarations: `apps/api/tests/features/payroll/pg037.test.ts`, `apps/api/tests/features/payroll/pg037-unit.test.ts`, `apps/api/tests/features/payroll/pg037-postgres.integration.ts`.
- New support: `apps/api/tests/support/pg037-retained.ts`, `apps/api/tests/support/pg037-browser-server.ts`, `apps/web/playwright.pg037.config.ts`.
- New Browser and Integration declarations: `apps/web/e2e/payroll-reconciliation.pg037.spec.ts`, `apps/web/e2e-integrated/payroll/payroll-reconciliation.pg037.spec.ts`.
- Documentation: four PG-037 execution reports, the PG-037 adversarial execution addendum, and PG-037 scope in `docs/qa/page-verification/PHASE_2_PROGRESS_LEDGER.md`.

The branch and HEAD remained as captured at Phase 2.2 entry. The index remained empty. The inherited next-env diff was preserved. Entry and final Compose override checks were absent. The audit found no remaining PG-037 mirror, API runner build directory or listener. Other pre-existing API test-build directories were left in place. Repository-wide formatter comparison showed changes confined to PG-037 scope.
