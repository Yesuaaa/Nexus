# Employee execution results

[EMP-12 final handoff](EMPLOYEE_MANAGEMENT_FINAL_HANDOFF.md) replaces prior status, decision and verifier instructions. Use evidence/emp12/verify.cjs.txt for the current manifest.

**28 December 2026 · EMP-12** on `440-testsec-security-penetration-performance-and-reliability-phases` at `c241c9f7bef35b588a11efafa52f2d3df0936fb2`. HEAD and application sources match the prior verification. The only working tree entry on arrival was this untracked report directory. The owner approved decisions 01–10 in the EMP-12 assignment. They change the verification contract only. No implementation or governance changes were made.

**82 passed, seven failed, three partial and two blocked.** Six cases newly failed against approved requirements. One prior failure remains. The eight distinct findings below include two independently actionable defects in EMP-076. Neither retries nor measurements add defects. EMP-046, 068, 077 and 083 retain their prior passes.

| Unit                  | Stage  | PASS | FAIL | PARTIAL | BLOCKED | NOT RUN | DEFERRED | Total |
| --------------------- | ------ | ---: | ---: | ------: | ------: | ------: | -------: | ----: |
| Cases                 | Before |   79 |    1 |       5 |       2 |       0 |        7 |    94 |
| Cases                 | Final  |   82 |    7 |       3 |       2 |       0 |        0 |    94 |
| Assertion definitions | Before |  155 |    1 |       5 |       2 |       0 |        7 |   170 |
| Assertion definitions | Final  |  158 |    7 |       3 |       2 |       0 |        0 |   170 |
| Required variants     | Before |  343 |    1 |      11 |       6 |       0 |       10 |   371 |
| Required variants     | Final  |  351 |   10 |       4 |       6 |       0 |        0 |   371 |
| Assertion × variant   | Before |  788 |    1 |      11 |       6 |       0 |       10 |   816 |
| Assertion × variant   | Final  |  796 |   10 |       4 |       6 |       0 |        0 |   816 |

## Approved decisions and outstanding case reconciliation

All ten numbered decisions below are owner-approved for verification. The four rows without a decision retain the original manual or platform gates. Paths are relative to [EMP-12 evidence](evidence/emp12/) unless specified. The original ten categories and Q1–Q6 continue. The [case comparison](evidence/emp12/cases.json) records all 94 identities and individual assertion verdicts. Every untouched result carries forward at the same revision.

| Case    | Before   | Final   | Approved requirement                                                                                                              | Evidence                                        | Finding or limitation                                                                                                                                               |
| ------- | -------- | ------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| EMP-024 | PARTIAL  | PARTIAL | 01 · Purpose-limited actor and nested fields, financial authority for pay, no secrets or protected data on denial                 | privacy.txt                                     | All 18 response and state checks passed. Exact field necessity is unresolved below.                                                                                 |
| EMP-049 | PARTIAL  | PASS    | 02 · Dismiss before opening another menu, one active, Escape restores focus and interaction remains usable                        | layout.txt, confirm.txt                         | At 390 and 1440 keyboard and pointer sequences completed. Direct switching in PG-023 T012 is superseded. Historical outside hits remain in ../closure/pointer2.txt. |
| EMP-050 | PARTIAL  | PARTIAL | Compact cards with equivalent spoken context                                                                                      | layout.txt, provenance.txt                      | Keyboard and accessibility tree inspected. Human listening remains open.                                                                                            |
| EMP-054 | PARTIAL  | PASS    | 03 · One column below 1280, two from 1280, Share from 480, readable and operable without overflow                                 | layout.txt                                      | Eleven widths passed including the five registered variants. Supersedes the earlier PG-024 T018 expectation for Employee Overview only.                             |
| EMP-071 | BLOCKED  | BLOCKED | Admitted employee load with stop limits and telemetry                                                                             | ../stack.txt, provenance.txt                    | Only health is admitted for k6.                                                                                                                                     |
| EMP-072 | BLOCKED  | BLOCKED | Independent assessment admission for each tool                                                                                    | ../retry.txt, ../controls.txt, provenance.txt   | Five application assessments remain restricted.                                                                                                                     |
| EMP-075 | PARTIAL  | PARTIAL | Offline Community GUI, edition, temporary session and cleanup                                                                     | ../controls.txt, provenance.txt                 | Build artifact and runtime evidence retained. Operator acceptance and UI checks outstanding.                                                                        |
| EMP-076 | DEFERRED | FAIL    | 04 · Validate successful payloads, separate errors from empty data, allow recovery and prevent false success or unintended writes | responses.txt, draft.txt, confirm.txt           | A1 list and detail failed. Supplementary invalid acknowledgement reproduced at both widths.                                                                         |
| EMP-078 | DEFERRED | PASS    | 05 · Correct and measured directory through 1,000 synthetic records, no approved timing ceiling                                   | volume.txt                                      | All twelve real browser samples passed. Comparison budgets below are proposals only.                                                                                |
| EMP-079 | DEFERRED | FAIL    | 06 · Preserve valid sections, mark unavailable values, distinguish genuine zeros, recover on retry                                | responses.txt                                   | A1 count variant fabricated zeros. Department variant preserved counts but failed recovery through Try again after simultaneous outage. Reload recovered.           |
| EMP-080 | DEFERRED | FAIL    | 07 · Common logical snapshot through status and department changes, accurate refresh                                              | snapshot.txt, transfer.txt                      | Two inconsistent status totals. Transfers and refresh reconciled.                                                                                                   |
| EMP-081 | DEFERRED | FAIL    | 08 · Authorized aggregate counts and necessary grouping fields only, accurate totals, shares and empty state                      | snapshot.txt, responses.txt, transfer.txt       | Full profiles returned solely to count.                                                                                                                             |
| EMP-091 | DEFERRED | FAIL    | 09 · Only SUPERADMIN resets another account, self-service separate, target and audit protections intact                           | policy.txt, ../projection.txt, ../admission.txt | Compiled permission checks plus controller and service review contradict the rule. No delegated credential mutation performed.                                      |
| EMP-094 | DEFERRED | FAIL    | 10 · Clear drafts and obsolete protected UI on confirmed loss, recover focus and navigation, retain drafts on transient errors    | draft.txt, responses.txt                        | Both withdrawal and revocation left draft text visible. Denials preserved state. Transport failure retained the draft as required.                                  |

---

## Archived pre-EMP-12 report

All sections below describe the previous verification and preserve its original decisions and counts.

## Current verification

Current outcomes follow. Original evidence remains applicable to unchanged assertions.

[Verification closure](EMPLOYEE_MANAGEMENT_VERIFICATION_CLOSURE.md) | [Case comparison](EMPLOYEE_OUTSTANDING_CASE_RECONCILIATION.md) | [Decisions](EMPLOYEE_PRODUCT_DECISION_REGISTER.md)

| Unit                  | Stage  | PASS | FAIL | PARTIAL | BLOCKED | NOT RUN | DEFERRED | Total |
| --------------------- | ------ | ---: | ---: | ------: | ------: | ------: | -------: | ----: |
| Cases                 | Before |   75 |    1 |       6 |       2 |       2 |        8 |    94 |
| Cases                 | After  |   79 |    1 |       5 |       2 |       0 |        7 |    94 |
| Assertion definitions | Before |  151 |    1 |       6 |       2 |       2 |        8 |   170 |
| Assertion definitions | After  |  155 |    1 |       5 |       2 |       0 |        7 |   170 |
| Required variants     | Before |  336 |    1 |      12 |       6 |       5 |       11 |   371 |
| Required variants     | After  |  343 |    1 |      11 |       6 |       0 |       10 |   371 |
| Assertion × variant   | Before |  781 |    1 |      12 |       6 |       5 |       11 |   816 |
| Assertion × variant   | After  |  788 |    1 |      11 |       6 |       0 |       10 |   816 |

## Original run record

The material below preserves the baseline. Earlier totals, outstanding work and verifier instructions apply only to that snapshot.

| Unit                  | PASS | FAIL | PARTIAL | BLOCKED | NOT RUN | DEFERRED | Total |
| --------------------- | ---- | ---- | ------- | ------- | ------- | -------- | ----- |
| Cases                 | 75   | 1    | 6       | 2       | 2       | 8        | 94    |
| Required variants     | 336  | 1    | 12      | 6       | 5       | 11       | 371   |
| Assertion definitions | 151  | 1    | 6       | 2       | 2       | 8        | 170   |
| Assertion × variant   | 781  | 1    | 12      | 6       | 5       | 11       | 816   |

The [register](EMPLOYEE_TEST_CASE_REGISTER.md) is the counting authority. Assertions and variants are a normalized review inventory. Nested subtests, retries, diagnostic rows and individual viewport samples are not additional cases.

## Reproduction and evidence

All paths below are in [evidence](evidence/). Files ending .ts.txt or .cjs.txt are inert test sources. Execute only on a fresh isolated fixture with the corresponding provenance checks.

- unit.txt ran node --test apps/web/test/employee-validation.test.mjs with 9/9. api.txt ran node apps/api/scripts/run-tests.mjs with tests/features/employees/*.test.ts, tests/employee-integration.test.ts and tests/features/{auth/employee-permissions,attendance/transfer-attribution,payroll/inactive-employees,departments/leadership,departments/read-integrity}.test.ts. All 87 runner records passed, including setup dependencies and deliberately injected errors.
- Supplemental test sources ran under apps/api/tests with the same runner. admission.txt has 14/14 including leave. linked.txt contains valid T003 workload roster results plus a discarded admission attempt that added /api twice. The corrected base was used for every credited check. continuity.txt supplied contact only on Employee while the linked identity uses User. synced.txt repeated all searches with synchronized contact. eligibility.txt adds Head assignment decisions. history.txt covers a project message Restrict FK. projection.txt contains seeded pay markers and SUPERADMIN password-reset checks.
- native.cjs.txt records fresh cluster gating, migrations and exact teardown. Native attachment keeps the original conflict assertion after the independent DB checks. writes.txt initially assumed one workforce event regardless of subject. paired.txt verifies exact event kinds, distinct subjects and one operation instead. No product failure inferred from that initial assumption.
- Browser configs browser.cjs.txt and second.cjs.txt used one worker with no automatic retries. The initial selection had 31 passes and 12 failures across 43 runner entries. The Next standalone warning is retained. Positive same-origin receipts and state witnesses establish actual rewrite execution. Browser fixture commands used no live mode.

## Browser triage

| Original observation                                                                | Follow-up                                                                                                                                 | Disposition                                                              |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Real T033 and mocked Alex search exact text failed because role text joins the name | Cell-based selector passed real read and unchanged DB checks. Searchbox name avoided a disposable copy encoding error.                    | Obsolete selector, journey.txt and search.txt                            |
| T001 expected /login                                                                | /internal/login allowed the complete role loop to pass                                                                                    | Outdated destination                                                     |
| T036 posted zero times                                                              | January 2026 was in the past. January 2099 exercised double click, pending guards and 409 draft retention                                 | Fixture failure                                                          |
| Two menu switches timed out                                                         | Both widths reported pointer-events none on body and alternate trigger while menu open. Escape restored focus and allowed the next menu   | Modal behavior investigation, menu.txt. Direct switch remains unresolved |
| T011 expected columnheader at 390                                                   | Compact sort row uses a cell. Real measurements found zero visible headers at 390 and eight at 1440                                       | Verify accessible equivalents with assistive technology                  |
| PG-024 T008, T011, T012 and T016 used old region headings                           | Workforce availability and Headcount by department restored all four                                                                      | Outdated labels                                                          |
| PG-024 T018 used old heading and expected two panels from 1024                      | Heading corrected. Share visibility checks passed. 1024 and 1025 failed the two-column assertion. Real measurements confirmed xl behavior | Product breakpoint decision                                              |

journey.txt had 9/10 including revised expectations, cycle.txt had one invalid response wait and one geometry pass. visible.txt supersedes both for linked lifecycle and geometry. Real recovery.txt passed all three conflict and session tests. menu.txt passed both explicit Escape checks, search.txt superseded its stale placeholder. sort.txt passed four keys in both directions across pages of ten and two rows. Browser diagnostic copies preserve original files in the repository.

Geometry arrays in visible.txt report document overflow in pixels, first table width, first cell parent height, Share header widths, visible column header count and department grid tracks. They are not employee row heights. No document overflow appeared at the 20 widths per page. T010 separately verifies the employee row height by container width.

[Concurrency and metrics](EMPLOYEE_COVERAGE_AND_LIMITATIONS.md) · [Defect](EMPLOYEE_DEFECTS_REGISTER.md) · [Linked journeys](EMPLOYEE_END_TO_END_VERIFICATION.md)
