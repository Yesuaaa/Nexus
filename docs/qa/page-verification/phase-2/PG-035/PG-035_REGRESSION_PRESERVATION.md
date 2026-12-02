# PG-035 Regression preservation

Checkout `C:/Users/ADMIN/Documents/Thesis/Nexus`, `293-test-full-system-audit-for-verifying-recent-changes` / `ce25bb6a4f44de0811bbfd3b92aeaa0185d381bf`, parent `05a92901eeb5b4ce79d0c07e944e2d7f8d53c9b2`. Entry ledger tracked modification, eight untracked discovery reports, no staged paths, no Compose override. No revision delta between approved design and execution entry. PG-034 and PG-033 artifacts already committed at this baseline. Capture and restore only recognized task-induced generated changes.

## Entry bytes

| Path                                                                                                                             | SHA-256                                                            |
| -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `C:\Users\ADMIN\Documents\Thesis\Nexus\docs\qa\page-verification\phase-2\PG-035\PG-035_ADVERSARIAL_AND_ABUSE_CASE_ASSESSMENT.md` | `04F92EBAF27BA0CDDFBF5854BECF87CAE1EB914107A386D1703866A489FD35BE` |
| `C:\Users\ADMIN\Documents\Thesis\Nexus\docs\qa\page-verification\phase-2\PG-035\PG-035_ATOMIC_FEATURE_INVENTORY.md`              | `03CD9C4B0BB733783D91A139D9541E00AD57839D70EF56F660A69391831D63AC` |
| `C:\Users\ADMIN\Documents\Thesis\Nexus\docs\qa\page-verification\phase-2\PG-035\PG-035_EDGE_CASE_MATRIX.md`                      | `2E62CB479F862C4AEAC58D16E39EBE0F2C70BADBE8ACCECDCBBEC5D7D2AB2B4D` |
| `C:\Users\ADMIN\Documents\Thesis\Nexus\docs\qa\page-verification\phase-2\PG-035\PG-035_EXISTING_TEST_BASELINE.md`                | `E1C10503C43991600FF9E2544875FAA1F55FD35804361A8445E34690FCE178F6` |
| `C:\Users\ADMIN\Documents\Thesis\Nexus\docs\qa\page-verification\phase-2\PG-035\PG-035_FUNCTIONAL_DISCOVERY.md`                  | `158C90A3E23AE966F860E6F1C22E5CAC307D5767EA81CA4393A8F9424EBFF16C` |
| `C:\Users\ADMIN\Documents\Thesis\Nexus\docs\qa\page-verification\phase-2\PG-035\PG-035_GAPS_AND_DEPENDENCIES.md`                 | `F23E971A4514AFCB1760100B555801D9D70A7880868A4DB33902C95C1963E3D5` |
| `C:\Users\ADMIN\Documents\Thesis\Nexus\docs\qa\page-verification\phase-2\PG-035\PG-035_TEST_CASE_SPECIFICATION.md`               | `EE286C458F6B4D32C3D34D76DDBFD42DAC298D07CFBB49EA40BEE603886340B9` |
| `C:\Users\ADMIN\Documents\Thesis\Nexus\docs\qa\page-verification\phase-2\PG-035\PG-035_UNIT_API_E2E_PLAN.md`                     | `8B48358C998CE24CF3A0661A6B3D20EB871CC35522CB922FDC7338DBCE8EA35E` |
| `C:\Users\ADMIN\Documents\Thesis\Nexus\apps\web\next-env.d.ts`                                                                   | `0F70629890B72A0A82E91972CC032C04B658B26C265373CB711CF576BFBF8FCC` |
| `C:\Users\ADMIN\Documents\Thesis\Nexus\apps\web\.next\types\validator.ts`                                                        | `BDEB35F81EDFDDDBF9C28DFBC325FF12B49B9255080AA7532501B0CE4D0F2B37` |
| `C:\Users\ADMIN\Documents\Thesis\Nexus\apps\web\.next\dev\types\validator.ts`                                                    | `0E1D0B35EB23C82CC33968C9A4A2F928389061E706D5693670744F4C333B5AF9` |
| `C:\Users\ADMIN\Documents\Thesis\Nexus\apps\api\tests\features\payroll\phase5.test.ts`                                           | `94BF18BA94152A939B29D405587BE3CB8C50AFB9C36928AAD14335D6FC20D87F` |
| `C:\Users\ADMIN\Documents\Thesis\Nexus\apps\web\e2e\payroll-phase5.spec.ts`                                                      | `A6ED0D5A116F8D65913BA8E668919FBD8F0794766A3711479DAFBB00902DB754` |
| `C:\Users\ADMIN\Documents\Thesis\Nexus\docs\qa\page-verification\PHASE_2_PROGRESS_LEDGER.md`                                     | `D96A626D4288D28C216C965676947157627D20A90C728F895B0E9AAE676E6898` |

## Original checks and authorized deltas

- API `apps/api/tests/features/payroll/phase5.test.ts` retains the full title, original hook, in-memory provider, all original publication/reconciliation/readiness and payout checks and original simulator restoration. One imported test-only function after the last original assertion invokes five independent additive groups. It seeds separate synthetic records after old counts and tests. `reconciliation.test.ts` and `postgres-concurrency.integration.ts` remain unchanged.
- Browser `apps/web/e2e/payroll-phase5.spec.ts` preserves the existing role loop, controls/named assertions, route conditions, initial page/fixture shapes, viewport and virtual-clock checks. Added body/call counters are observational, sorting is enabled after original checks, picker/retry uses fresh task context, and variant mocks use the original declaration. Both unchanged existing-sufficient read tests retain all original assertions.
- New tests and safe helpers are `apps/api/tests/features/payroll/pg035.test.ts`, `apps/api/tests/features/payroll/pg035-postgres.integration.ts`, `apps/api/tests/support/pg035-disbursements.ts`, `apps/api/tests/support/pg035-retained.ts`, `apps/api/tests/support/pg035-browser-server.ts`, `apps/web/e2e/payroll-disbursements.pg035.spec.ts`, `apps/web/e2e-integrated/payroll/payroll-disbursements.pg035.spec.ts`, and `apps/web/playwright.pg035-integration.config.ts`. Project gates and separate exact actual execution remain independently accounted.
- Documentation is limited to four execution reports, append-only adversarial evidence, and the scoped PG-035 ledger. The seven other discovery files, earlier case ledgers and tests remain untouched.
- Preserve PG-034 26/26 and four contract deferrals, PG-033 T003/T010/T021 and its exact limit, both PG-032 branches, prior PG-031 partials, PG-030–PG-020 results/deferrals including PG-028 open incident, prior failure IDs/intermittencies and native gaps, and the Attendance Stage 3 counts and pending separate PG-001–018 backfill. No carry-forward result is reclassified. Exact baseline and source trace are in the discovery baseline and ledger.

## Closing scope check

The final worktree remains on the same branch and full HEAD with an empty index. Its 23 visible paths are the 16 authorized test/report paths plus seven unchanged inherited design files. Tracked modifications are the two retained test files and scoped ledger. Neither retained test file removed original lines. An exact audit verified 38 unchanged inherited hashes and the original assessment prefix, checked all 194 mapped rows and 38 hypotheses, and compared pre-PG-035 ledger content with HEAD. There is no compose override. The captured Next environment bytes and both validators match. All task-owned runtime resources were removed and user resources stayed in their original scope.
