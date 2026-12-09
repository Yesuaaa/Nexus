# PG-040 implementation checkpoint

Two of 18 planned new declarations are present. T001 is inherited and T007 was added in this continuation. The original T005 declaration and its one inherited additive group remain. No retained primary slots are planned. Sixteen new declarations remain. T007 is a mocked-browser declaration; full fixture and assertion reconciliation remains pending.

| Case                  | Status                  |
| --------------------- | ----------------------- |
| PG-040-F001-A001-T001 | Declared, unexecuted    |
| PG-040-F001-A002-T002 | Declaration outstanding |
| PG-040-F001-A003-T003 | Declaration outstanding |
| PG-040-F001-A004-T004 | Declaration outstanding |
| PG-040-F001-A005-T005 | Declared, unexecuted    |
| PG-040-F001-A006-T006 | Declaration outstanding |
| PG-040-F001-A007-T007 | Declared, unexecuted    |
| PG-040-F001-A008-T008 | Declaration outstanding |
| PG-040-F001-A009-T009 | Declaration outstanding |
| PG-040-F001-A010-T010 | Declaration outstanding |
| PG-040-F001-A011-T011 | Declaration outstanding |
| PG-040-F001-A012-T012 | Declaration outstanding |
| PG-040-F001-A013-T013 | Declaration outstanding |
| PG-040-F001-A014-T014 | Declaration outstanding |
| PG-040-F001-A015-T015 | Declaration outstanding |
| PG-040-F001-A016-T016 | Declaration outstanding |
| PG-040-F001-A017-T017 | Declaration outstanding |
| PG-040-F001-A018-T018 | Declaration outstanding |
| PG-040-F001-A019-T019 | Declaration outstanding |
| PG-040-F001-A020-T020 | Deferred C001           |
| PG-040-F001-A021-T021 | Deferred C002           |
| PG-040-F001-A022-T022 | Deferred C003           |
| PG-040-F001-A023-T023 | Deferred C004           |

## Latest continuation

Nine of 18 new declarations now exist: T001, T006, T007 and T009–T014. The T005 additive group remains. Nine declarations remain: T002–T004, T008 and T015–T019. T006 covers conflict reload and retry but not the obsolete response lane. T007 still requires full card/target fixture reconciliation. No original declaration was edited during this continuation.

## Browser implementation update

Thirteen of 18 proposed new declarations are now present. This update added T002, T003, T004 and T008 to the browser spec and expanded T007's readiness card/destination fixtures. T008 still lacks distinct abort and delivered-obsolete-response evidence lanes. T006's obsolete-response lane remains absent. T015–T019 remain undeclared. No original test assertions were edited.

## Final implementation reconciliation

The checkpoint sections above are historical. Actual and planned: 18 new declarations and one additive group. Zero retained primary slots, adapters and restored declarations. Browser uses eight case mappings across nine reported plan slots (eight unique test registrations including the inherited additive registration in the focused selection), 19 case-local lanes and four nested T005 switches. The plan's nine-slot statement does not match the eight unique declarations selected by the focused runner. No extra declaration was added to manufacture a ninth slot. Report reruns separately.

- T001–T004 and T006–T008: apps/web/e2e/payroll-settings.pg040.spec.ts. T005: original apps/web/e2e/payroll-phase2.spec.ts declaration plus its inherited 25-line additive group.
- T009–T014: apps/api/tests/features/payroll/pg040.test.ts.
- T015: apps/web/e2e-integrated/payroll/payroll-settings.pg040.spec.ts with one owned fixture and the scoped Playwright config.
- T016–T019: apps/api/tests/features/payroll/pg040-postgres.integration.ts.
- T020–T023: existing deferred contracts. No declaration was created.

The native snapshot rerun switched to another approved audit subject to isolate it from rows left by the first attempt. Independent insert parameter typing was corrected. Browser corrections addressed actual development-mode effect repetitions, accessible alert and cell scopes, fractional container measurement and deterministic option focus. Failed result history remains in the execution report. Full stable assertion and outcome mappings are in [Final Verification](PG-040_FINAL_VERIFICATION.md#final-phase-22-outcome).
