# PG-063 final verification register — COMPLETE WITH RETAINED LIMITATIONS

This is an outcome register for actual work to date. The approved design remains the source of predicates and mapping. No case or evidence status is inferred from a different layer.

- Unique implementable cases: 23 PASS, one PARTIAL and two FAIL. Four contract-deferred cases are separate.
- Primary selections: 25 pass and four fail on latest attempts. The failing request-inbox parent contains two passing PG-063 children and two retained PG-057 status-order failures. T020–T022 are the other three failing selections.
- Scored assertions: 93 VERIFIED, three PARTIAL and two FAIL and five contract-deferred.
- Variant rows: 152 VERIFIED, one PARTIAL and 25 FAIL and seven contract-deferred. The worklist defines 214 distinct runtime iterations.
- 128 coverage mappings, 185 edge rows, 30 hypotheses and ten categories have design mappings; outcome propagation follows their existing assertion and variant references. No unsatisfied grouped mapping earns verified status from a passing parent.

## T001 — Portal admission — PASS

Five retained Chromium selections passed with admitted and denied navigation, anonymous V001 and former-head V004. Evidence: evidence-T001-mock-attempt-1.txt.

Five retained Chromium selections passed with admitted and denied navigation, anonymous V001 and former-head V004. Evidence: evidence-T001-mock-attempt-1.txt.

| Assertion | Current outcome |
| --------- | --------------- |
| A001      | VERIFIED        |
| A002      | VERIFIED        |
| A003      | VERIFIED        |

| Variant | Current outcome |
| ------- | --------------- |
| V001    | VERIFIED        |
| V002    | VERIFIED        |
| V003    | VERIFIED        |
| V004    | VERIFIED        |
| V005    | VERIFIED        |
| V006    | VERIFIED        |
| V007    | VERIFIED        |

## T002 — Independent head authorization — PASS

Evidence: evidence-T002-attempt-1.txt and the shared-parent rerun. Exact responses, current-head access and independent whole-public-schema denial snapshots. Session.lastActiveAt is excluded as permitted activity.

| Assertion | Current outcome |
| --------- | --------------- |
| A004      | VERIFIED        |
| A005      | VERIFIED        |
| A006      | VERIFIED        |

| Variant | Current outcome |
| ------- | --------------- |
| V008    | VERIFIED        |
| V009    | VERIFIED        |
| V010    | VERIFIED        |
| V011    | VERIFIED        |
| V012    | VERIFIED        |
| V013    | VERIFIED        |
| V014    | VERIFIED        |
| V015    | VERIFIED        |
| V016    | VERIFIED        |
| V017    | VERIFIED        |
| V018    | VERIFIED        |
| V019    | VERIFIED        |
| V020    | VERIFIED        |
| V021    | VERIFIED        |
| V022    | VERIFIED        |
| V023    | VERIFIED        |
| V024    | VERIFIED        |
| V025    | VERIFIED        |
| V026    | VERIFIED        |
| V027    | VERIFIED        |
| V028    | VERIFIED        |
| V029    | VERIFIED        |
| V030    | VERIFIED        |
| V031    | VERIFIED        |
| V032    | VERIFIED        |
| V033    | VERIFIED        |
| V034    | VERIFIED        |
| V035    | VERIFIED        |
| V036    | VERIFIED        |
| V037    | VERIFIED        |

## T003 — Scoped roster and projection — PASS

Evidence: `evidence-T003-attempt-1.txt`.

Exact predicate outcomes and independent observations are in the attempt evidence and the implemented test.

| Assertion | Current outcome |
| --------- | --------------- |
| A007      | VERIFIED        |
| A008      | VERIFIED        |
| A009      | VERIFIED        |
| A010      | VERIFIED        |
| A011      | VERIFIED        |

| Variant | Current outcome |
| ------- | --------------- |
| V038    | VERIFIED        |
| V039    | VERIFIED        |
| V040    | VERIFIED        |
| V041    | VERIFIED        |
| V042    | VERIFIED        |

## T004 — UTC Monday validator — PASS

Evidence: `evidence-T004-attempt-2.txt`.

Exact predicate outcomes and independent observations are in the attempt evidence and the implemented test.

| Assertion | Current outcome |
| --------- | --------------- |
| A012      | VERIFIED        |
| A013      | VERIFIED        |

| Variant | Current outcome |
| ------- | --------------- |
| V043    | VERIFIED        |
| V044    | VERIFIED        |
| V045    | VERIFIED        |
| V046    | VERIFIED        |
| V047    | VERIFIED        |
| V048    | VERIFIED        |
| V049    | VERIFIED        |

## T005 — Weekly metric precedence — PASS

Evidence: `evidence-T005-attempt-2.txt`.

Exact predicate outcomes and independent observations are in the attempt evidence and the implemented test.

| Assertion | Current outcome |
| --------- | --------------- |
| A014      | VERIFIED        |
| A015      | VERIFIED        |
| A016      | VERIFIED        |

| Variant | Current outcome |
| ------- | --------------- |
| V050    | VERIFIED        |
| V051    | VERIFIED        |
| V052    | VERIFIED        |
| V053    | VERIFIED        |
| V054    | VERIFIED        |
| V055    | VERIFIED        |
| V056    | VERIFIED        |
| V057    | VERIFIED        |
| V058    | VERIFIED        |
| V059    | VERIFIED        |
| V060    | VERIFIED        |
| V061    | VERIFIED        |

## T006 — Department-wide KPI — PASS

V062–V066 passed in mock attempt 5 with exact card values and captions, meter and filter/pagination predicates. Attempt 3 searchbox locator failure and the targeted correction are preserved.

V062–V066 passed in mock attempt 5 with exact card values and captions, meter and filter/pagination predicates. Attempt 3 searchbox locator failure and the targeted correction are preserved.

| Assertion | Current outcome |
| --------- | --------------- |
| A017      | VERIFIED        |
| A018      | VERIFIED        |
| A019      | VERIFIED        |
| A020      | VERIFIED        |

| Variant | Current outcome |
| ------- | --------------- |
| V062    | VERIFIED        |
| V063    | VERIFIED        |
| V064    | VERIFIED        |
| V065    | VERIFIED        |
| V066    | VERIFIED        |

## T007 — Assignment overlap and picker scope — PASS

Exact roster and picker populations passed, including the Sunday midnight/noon boundary and former-assignee projection. Evidence: evidence-T007-T010-T014-attempt-2.txt.

Exact roster and picker populations passed, including the Sunday midnight/noon boundary and former-assignee projection. Evidence: evidence-T007-T010-T014-attempt-2.txt.

| Assertion | Current outcome |
| --------- | --------------- |
| A021      | VERIFIED        |
| A022      | VERIFIED        |
| A023      | VERIFIED        |

| Variant | Current outcome |
| ------- | --------------- |
| V067    | VERIFIED        |
| V068    | VERIFIED        |
| V069    | VERIFIED        |
| V070    | VERIFIED        |
| V071    | VERIFIED        |
| V072    | VERIFIED        |
| V073    | VERIFIED        |

## T008 — Attendance policy requirements — PASS

Evidence: evidence-T008-T009-attempt-1.txt and evidence-T008-T009-attempt-2.txt. V075 passed after legal scheduled insert and cancellation update. All five variant rows passed on attempt 2.

| Assertion | Current outcome |
| --------- | --------------- |
| A024      | VERIFIED        |
| A025      | VERIFIED        |
| A026      | VERIFIED        |
| A027      | VERIFIED        |

| Variant | Current outcome |
| ------- | --------------- |
| V074    | VERIFIED        |
| V075    | VERIFIED        |
| V076    | VERIFIED        |
| V077    | VERIFIED        |
| V078    | VERIFIED        |

## T009 — Known calendar commitments — PASS

Evidence: evidence-T008-T009-attempt-1.txt and evidence-T008-T009-attempt-2.txt. Exact ordered identities and timestamps, overlap pairs, ordinary staff exclusion and no mapped employee passed, with independent protected population comparisons.

| Assertion | Current outcome |
| --------- | --------------- |
| A028      | VERIFIED        |
| A029      | VERIFIED        |
| A030      | VERIFIED        |
| A031      | VERIFIED        |

| Variant | Current outcome |
| ------- | --------------- |
| V079    | VERIFIED        |
| V080    | VERIFIED        |
| V081    | VERIFIED        |

## T010 — Approved leave context — PASS

Approved minutes, approval-state exclusions, foreign and zero-minute exclusions, Manila boundary and protected state passed. Evidence: evidence-T007-T010-T014-attempt-2.txt.

Approved minutes, approval-state exclusions, foreign and zero-minute exclusions, Manila boundary and protected state passed. Evidence: evidence-T007-T010-T014-attempt-2.txt.

| Assertion | Current outcome |
| --------- | --------------- |
| A032      | VERIFIED        |
| A033      | VERIFIED        |
| A034      | VERIFIED        |

| Variant | Current outcome |
| ------- | --------------- |
| V082    | VERIFIED        |
| V083    | VERIFIED        |
| V084    | VERIFIED        |
| V085    | VERIFIED        |
| V086    | VERIFIED        |

## T011 — Capacity write and replay — PASS

The retained API-system parent and all additive capacity/status/replay lanes passed. Evidence: evidence-T011-attempt-2.txt.

The retained API-system parent and all additive capacity/status/replay lanes passed. Evidence: evidence-T011-attempt-2.txt.

| Assertion | Current outcome |
| --------- | --------------- |
| A035      | VERIFIED        |
| A036      | VERIFIED        |
| A037      | VERIFIED        |
| A038      | VERIFIED        |
| A039      | VERIFIED        |

| Variant | Current outcome |
| ------- | --------------- |
| V087    | VERIFIED        |
| V088    | VERIFIED        |
| V089    | VERIFIED        |
| V090    | VERIFIED        |
| V091    | VERIFIED        |
| V092    | VERIFIED        |

## T012 — Capacity input boundary — PASS

Evidence: `evidence-T012-attempt-2.txt`.

Exact predicate outcomes and independent observations are in the attempt evidence and the implemented test.

| Assertion | Current outcome |
| --------- | --------------- |
| A040      | VERIFIED        |
| A041      | VERIFIED        |
| A042      | VERIFIED        |

| Variant | Current outcome |
| ------- | --------------- |
| V093    | VERIFIED        |
| V094    | VERIFIED        |
| V095    | VERIFIED        |
| V096    | VERIFIED        |
| V097    | VERIFIED        |
| V098    | VERIFIED        |
| V099    | VERIFIED        |
| V100    | VERIFIED        |
| V101    | VERIFIED        |
| V102    | VERIFIED        |

## T013 — Assignment eligibility and ownership — PASS

All assignment eligibility and ownership lanes passed within the retained workload child. The request-inbox parent exit 1 includes two unrelated retained PG-057 status-order failures. Evidence: evidence-T013-T015-attempt-1.txt.

All assignment eligibility and ownership lanes passed within the retained workload child. The request-inbox parent exit 1 includes two unrelated retained PG-057 status-order failures. Evidence: evidence-T013-T015-attempt-1.txt.

| Assertion | Current outcome |
| --------- | --------------- |
| A043      | VERIFIED        |
| A044      | VERIFIED        |
| A045      | VERIFIED        |
| A046      | VERIFIED        |

| Variant | Current outcome |
| ------- | --------------- |
| V103    | VERIFIED        |
| V104    | VERIFIED        |
| V105    | VERIFIED        |
| V106    | VERIFIED        |
| V107    | VERIFIED        |
| V108    | VERIFIED        |
| V109    | VERIFIED        |
| V110    | VERIFIED        |

## T014 — Allocation duration and allowed overcapacity — PASS

Exact stored wall times and hours, allowed overcapacity and preserved state on invalid input passed. Evidence: evidence-T007-T010-T014-attempt-2.txt.

Exact stored wall times and hours, allowed overcapacity and preserved state on invalid input passed. Evidence: evidence-T007-T010-T014-attempt-2.txt.

| Assertion | Current outcome |
| --------- | --------------- |
| A047      | VERIFIED        |
| A048      | VERIFIED        |
| A049      | VERIFIED        |
| A050      | VERIFIED        |

| Variant | Current outcome |
| ------- | --------------- |
| V111    | VERIFIED        |
| V112    | VERIFIED        |
| V113    | VERIFIED        |
| V114    | VERIFIED        |
| V115    | VERIFIED        |
| V116    | VERIFIED        |
| V117    | VERIFIED        |
| V118    | VERIFIED        |
| V119    | VERIFIED        |
| V120    | VERIFIED        |

## T015 — Staffing effects and allowed replacements — PASS

Compound-key replacement, exact events and recipients, attribution, project access and remove/repeat passed within the workload child. The request-inbox parent exit 1 contains the two unrelated retained status-order failures. Evidence: evidence-T013-T015-attempt-1.txt.

Compound-key replacement, exact events and recipients, attribution, project access and remove/repeat passed within the workload child. The request-inbox parent exit 1 contains the two unrelated retained status-order failures. Evidence: evidence-T013-T015-attempt-1.txt.

| Assertion | Current outcome |
| --------- | --------------- |
| A051      | VERIFIED        |
| A052      | VERIFIED        |
| A053      | VERIFIED        |
| A054      | VERIFIED        |
| A055      | VERIFIED        |
| A056      | VERIFIED        |

| Variant | Current outcome |
| ------- | --------------- |
| V121    | VERIFIED        |
| V122    | VERIFIED        |
| V123    | VERIFIED        |
| V124    | VERIFIED        |
| V125    | VERIFIED        |
| V126    | VERIFIED        |

## T016 — Initial load failure recovery — PASS

Mock attempt 3 retained P16-WEB-001 passed the failure, retry and recovered-row assertions.

Mock attempt 3 retained P16-WEB-001 passed the failure, retry and recovered-row assertions.

| Assertion | Current outcome |
| --------- | --------------- |
| A057      | VERIFIED        |
| A058      | VERIFIED        |

| Variant | Current outcome |
| ------- | --------------- |
| V127    | VERIFIED        |

## T017 — Capacity failure recovery — PASS

Mock attempt 3 retained P16-WEB-002 passed payload, draft, failure and retry assertions.

Mock attempt 3 retained P16-WEB-002 passed payload, draft, failure and retry assertions.

| Assertion | Current outcome |
| --------- | --------------- |
| A059      | VERIFIED        |
| A060      | VERIFIED        |

| Variant | Current outcome |
| ------- | --------------- |
| V128    | VERIFIED        |

## T018 — Local search, pagination and filters — PASS

Mock attempt 3 passed both retained selections, including original name, position, specialty, clear/page-one and team/availability intersections.

Mock attempt 3 passed both retained selections, including original name, position, specialty, clear/page-one and team/availability intersections.

| Assertion | Current outcome |
| --------- | --------------- |
| A061      | VERIFIED        |

| Variant | Current outcome |
| ------- | --------------- |
| V129    | VERIFIED        |
| V130    | VERIFIED        |

## T019 — Original head workflow and former allocation UI — PASS

Mock attempt 6 passed both original selections with additive A063. Source labels, request fallback and absence of administrative filters were independently asserted, alongside original screenshots and viewport predicates.

Mock attempt 6 passed both original selections with additive A063. Source labels, request fallback and absence of administrative filters were independently asserted, alongside original screenshots and viewport predicates.

| Assertion | Current outcome |
| --------- | --------------- |
| A062      | VERIFIED        |
| A063      | VERIFIED        |

| Variant | Current outcome |
| ------- | --------------- |
| V131    | VERIFIED        |
| V132    | VERIFIED        |

## T020 — Keyboard and responsive geometry — FAIL

Isolated attempt 4 verified V133 and document geometry across all six widths. V134–V156 failed at keyboard activation or the expected destination dialog. Independent setup verified keyboard focus containment, Escape and Cancel restoration for all three dialogs across six widths (36 checks). The removal supporting run reached all six DELETE responses and subsequent Bea menus. The Alice row trigger survived the fixture removal, so the exact disappeared-opener variant remains partial. The original 23 keyboard activation and destination failures remain.

| Assertion | Current outcome |
| --------- | --------------- |
| A064      | VERIFIED        |
| A065      | VERIFIED        |
| A066      | FAIL            |
| A067      | PARTIAL         |
| A068      | VERIFIED        |
| A069      | VERIFIED        |
| A070      | PARTIAL         |

| Variant | Current outcome |
| ------- | --------------- |
| V133    | VERIFIED        |
| V134    | FAIL            |
| V135    | FAIL            |
| V136    | FAIL            |
| V137    | FAIL            |
| V138    | FAIL            |
| V139    | FAIL            |
| V140    | FAIL            |
| V141    | FAIL            |
| V142    | FAIL            |
| V143    | FAIL            |
| V144    | FAIL            |
| V145    | FAIL            |
| V146    | FAIL            |
| V147    | FAIL            |
| V148    | FAIL            |
| V149    | FAIL            |
| V150    | FAIL            |
| V151    | FAIL            |
| V152    | FAIL            |
| V153    | FAIL            |
| V154    | FAIL            |
| V155    | FAIL            |
| V156    | FAIL            |

## T021 — Week lifecycle and obsolete delivery — PARTIAL

Attempt 2 verified actual Chromium transport abort (V157), positive obsolete 200 and 503 delivery, rejection of both, and replacement account rows. V159 and V160 independently failed to open the initial details panel via keyboard. Independent support attempt 2 verified Escape and exact opener restoration on a separately opened panel, then verified that an open Alice panel and Alice row disappeared after the replacement account loaded its own workload. The original V159 keyboard/details sequence remains partial.

| Assertion | Current outcome |
| --------- | --------------- |
| A071      | PARTIAL         |
| A072      | VERIFIED        |
| A073      | VERIFIED        |
| A074      | VERIFIED        |
| A075      | VERIFIED        |

| Variant | Current outcome |
| ------- | --------------- |
| V157    | VERIFIED        |
| V158    | VERIFIED        |
| V159    | PARTIAL         |
| V160    | VERIFIED        |

## T022 — Capacity and assignment validation focus — FAIL

Isolated attempt 4 verified V161. V165 reached the submit and failed the exact visible Staff trigger focus predicate. V162–V164 and V166–V168 stopped at the earlier keyboard dialog/field prerequisite. Independent dialog setup subsequently verified V162, V163 and V168, including exact focus, request suppression, inline feedback and the exact retry payload. See evidence-T022-support-attempt-2.txt and evidence-T022-support-attempt-3.txt. Original keyboard activation outcomes are retained. Independent assignment setup verified V166 and V167 and reached V164. V164 suppressed the write but failed exact focus on the visible Project combobox. V165 retains the original visible Staff focus failure.

| Assertion | Current outcome |
| --------- | --------------- |
| A076      | FAIL            |
| A077      | VERIFIED        |
| A078      | VERIFIED        |
| A079      | VERIFIED        |
| A080      | VERIFIED        |

| Variant | Current outcome |
| ------- | --------------- |
| V161    | VERIFIED        |
| V162    | VERIFIED        |
| V163    | VERIFIED        |
| V164    | FAIL            |
| V165    | FAIL            |
| V166    | VERIFIED        |
| V167    | VERIFIED        |
| V168    | VERIFIED        |

## T023 — Operational rewrite boundary — PASS

Rewrite attempt 4 passed the genuine browser-to-Next-to-Express path. Three browser receipts and two direct denials matched independently logged Express records. The owned SQL fixture observed the exact saved capacity and audit, with 102 tables compared and only approved tables changing. See the durable rewrite receipt JSON.

Rewrite attempt 4 passed the genuine browser-to-Next-to-Express path. Three browser receipts and two direct denials matched independently logged Express records. The owned SQL fixture observed the exact saved capacity and audit, with 102 tables compared and only approved tables changing. See the durable rewrite receipt JSON.

| Assertion | Current outcome |
| --------- | --------------- |
| A081      | VERIFIED        |
| A082      | VERIFIED        |
| A083      | VERIFIED        |
| A084      | VERIFIED        |
| A085      | VERIFIED        |

| Variant | Current outcome |
| ------- | --------------- |
| V169    | VERIFIED        |
| V170    | VERIFIED        |

## T024 — Repeatable Read roster and planning snapshot — PASS

Both held/fresh response lanes passed at measured Repeatable Read. The production transaction and snapshot remained stable through independent commits and rollbacks and protected-state comparison. Evidence: evidence-native-Read-attempt-4.txt.

Both held/fresh response lanes passed at measured Repeatable Read. The production transaction and snapshot remained stable through independent commits and rollbacks and protected-state comparison. Evidence: evidence-native-Read-attempt-4.txt.

| Assertion | Current outcome |
| --------- | --------------- |
| A086      | VERIFIED        |
| A087      | VERIFIED        |
| A088      | VERIFIED        |
| A089      | VERIFIED        |
| A090      | VERIFIED        |

| Variant | Current outcome |
| ------- | --------------- |
| V171    | VERIFIED        |
| V172    | VERIFIED        |

## T025 — Capacity write contention and rollback — PASS

Both Employee lock lanes and NATIVE audit failure rollback passed. The incident written after rollback was independently compared with the same correlation ID. Evidence: evidence-native-T024-T025-attempt-2.txt.

Both Employee lock lanes and NATIVE audit failure rollback passed. The incident written after rollback was independently compared with the same correlation ID. Evidence: evidence-native-T024-T025-attempt-2.txt.

| Assertion | Current outcome |
| --------- | --------------- |
| A091      | VERIFIED        |
| A092      | VERIFIED        |
| A093      | VERIFIED        |
| A094      | VERIFIED        |

| Variant | Current outcome |
| ------- | --------------- |
| V173    | VERIFIED        |
| V174    | VERIFIED        |
| V175    | VERIFIED        |

## T026 — Assignment, removal, scope transition — PASS

Actual Project lock, ordered Employee guard, transaction rollback after notification injection, in-flight/fresh scope separation and scoped removal passed. Evidence: evidence-native-Assignment-attempt-4.txt.

Actual Project lock, ordered Employee guard, transaction rollback after notification injection, in-flight/fresh scope separation and scoped removal passed. Evidence: evidence-native-Assignment-attempt-4.txt.

| Assertion | Current outcome |
| --------- | --------------- |
| A095      | VERIFIED        |
| A096      | VERIFIED        |
| A097      | VERIFIED        |
| A098      | VERIFIED        |

| Variant | Current outcome |
| ------- | --------------- |
| V176    | VERIFIED        |
| V177    | VERIFIED        |
| V178    | VERIFIED        |

## T027 — Acknowledgement and concurrent attribution — CONTRACT-DEFERRED

Preserve the approved product decision and scope.

| Assertion | Current outcome   |
| --------- | ----------------- |
| A099      | CONTRACT-DEFERRED |

| Variant | Current outcome   |
| ------- | ----------------- |
| V179    | CONTRACT-DEFERRED |
| V180    | CONTRACT-DEFERRED |

## T028 — Scope freshness and cross-department projection — CONTRACT-DEFERRED

Preserve the approved product decision and scope.

| Assertion | Current outcome   |
| --------- | ----------------- |
| A100      | CONTRACT-DEFERRED |

| Variant | Current outcome   |
| ------- | ----------------- |
| V181    | CONTRACT-DEFERRED |
| V182    | CONTRACT-DEFERRED |

## T029 — Confirmed slots and manual time-off policy — CONTRACT-DEFERRED

Preserve the approved product decision and scope.

| Assertion | Current outcome   |
| --------- | ----------------- |
| A101      | CONTRACT-DEFERRED |

| Variant | Current outcome   |
| ------- | ----------------- |
| V183    | CONTRACT-DEFERRED |
| V184    | CONTRACT-DEFERRED |

## T030 — Malformed success recovery — CONTRACT-DEFERRED

Preserve the approved product decision and scope.

| Assertion | Current outcome   |
| --------- | ----------------- |
| A102      | CONTRACT-DEFERRED |
| A103      | CONTRACT-DEFERRED |

| Variant | Current outcome   |
| ------- | ----------------- |
| V185    | CONTRACT-DEFERRED |

## Final iteration and custody accounting

214 concrete iterations: 182 verified, 25 failed and seven partial. These are separate from the 178 required runtime rows. All five deferred assertions and seven deferred rows remain separate. Scoped formatting, ESLint and tracked/cached whitespace passed. Root wrappers remain NOT RUN. All 210 artifact hashes verified, and the owned mirror was removed after 51 source/archive comparisons. No production changes or Phase 3 work occurred.
