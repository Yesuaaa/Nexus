# PG-053 implementation manifest

Entry HEAD df81fed7360e22eb6cd37f32c9f84f11d5996f2f. Approved design and ledger are inherited changes. Each implementable case has one primary selection, including retained declarations.

| Case | Selector                                           | Assertion IDs including trace parents                                  | Variant IDs                                                                  |
| ---- | -------------------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| T001 | U / existing workspace-directory-state.test.mjs:44 | A001, A002                                                             | V001                                                                         |
| T002 | U / PG-053-T002                                    | A003, A004, A005, A006, A007                                           | V002, V003, V004, V005, V006, V007                                           |
| T003 | U / existing workspace-directory-state.test.mjs:81 | A008, A009                                                             | V008                                                                         |
| T004 | A / PG-053-T004                                    | A010, A011, A012, A013, A140, A141, A142                               | V009, V010, V011, V012, V013, V014, V015, V016, V017                         |
| T005 | A / PG-053-T005                                    | A014, A015, A016, A017, A018, A143, A144                               | V018, V019, V020, V021, V022, V023                                           |
| T006 | A / PG-053-T006                                    | A019, A020, A021, A022, A023, A145, A146                               | V024, V025, V026, V027, V028, V029                                           |
| T007 | A / PG-053-T007                                    | A024, A025, A026, A027, A028, A147, A148, A149                         | V030, V031, V032, V033, V034, V035                                           |
| T008 | A / PG-053-T008                                    | A029, A030, A031, A032, A033, A150, A151, A152                         | V036, V037, V038, V039, V040, V041, V042                                     |
| T009 | A / PG-053-T009                                    | A034, A035, A036, A037, A038, A039, A040, A153, A154                   | V043, V044, V045, V046, V047, V048, V049, V050, V051, V052, V053, V054, V055 |
| T010 | A / PG-053-T010                                    | A041, A042, A043, A044, A045, A155, A156, A157, A158, A159             | V056, V057, V058, V059, V060, V061, V062, V063, V064, V065, V066             |
| T011 | A / PG-053-T011                                    | A046, A047, A048, A049, A050, A160, A161, A162, A163                   | V067, V068, V069, V070, V071, V072, V073, V074                               |
| T012 | A / PG-053-T012                                    | A051, A052, A053, A054, A055, A164, A165, A166, A167, A168, A169, A170 | V075, V076, V077, V078, V079, V080, V081, V082, V083, V084                   |
| T013 | A / PG-053-T013                                    | A056, A057, A058, A059, A060, A171, A172, A173, A174, A175             | V085, V086, V087, V088, V089, V090                                           |
| T014 | A / PG-053-T014                                    | A061, A062, A063, A064, A065, A176, A177, A178, A179                   | V091, V092, V093, V094, V095, V096, V097                                     |
| T015 | W / PG-053-T015                                    | A066, A067, A068, A069, A180, A181, A182, A183                         | V098, V099, V100, V101, V102, V103                                           |
| T016 | W / project-workspace-directory.spec.ts:51         | A070, A071, A072                                                       | V104                                                                         |
| T017 | W / project-workspace-directory.spec.ts:174        | A073, A074, A075                                                       | V105                                                                         |
| T018 | W / PG-053-T018                                    | A076, A077, A078, A079, A080, A081, A184, A185, A186, A187, A188, A189 | V106, V107, V108, V109, V110, V111, V112, V113                               |
| T019 | W / PG-053-T019                                    | A082, A083, A084, A085, A086, A190, A191, A192                         | V114, V115, V116, V117, V118, V119, V120, V121                               |
| T020 | W / PG-053-T020                                    | A087, A088, A089, A090, A091, A092, A193, A194                         | V122, V123, V124, V125, V126, V127, V128                                     |
| T021 | W / PG-053-T021                                    | A093, A094, A095, A096, A097                                           | V129, V130, V131, V132                                                       |
| T022 | W / PG-053-T022                                    | A098, A099, A100, A101, A102, A195, A196, A197, A198, A199             | V133, V134, V135, V136, V137, V138, V139, V140, V141, V142, V143             |
| T023 | W / PG-053-T023                                    | A103, A104, A105, A106, A107, A200, A201, A202                         | V144, V145, V146, V147, V148, V149                                           |
| T024 | W / PG-053-T024                                    | A108, A109, A110, A111, A112, A113, A203, A204, A205, A206, A207       | V150, V151, V152, V153, V154, V155, V156                                     |
| T025 | X / PG-053-T025                                    | A114, A115, A116, A117, A118, A208, A209, A210, A211                   | V157, V158, V159, V160                                                       |
| T026 | P / PG-053-T026                                    | A119, A120, A121, A122, A123, A212, A213, A214, A215                   | V161, V162                                                                   |
| T027 | P / PG-053-T027                                    | A124, A125, A126, A127, A128, A216, A217, A218, A219                   | V163, V164                                                                   |
| T028 | P / PG-053-T028                                    | A129, A130, A131, A132, A133, A220, A221, A222, A223                   | V165, V166, V167, V168                                                       |
| T029 | D / Deferred                                       | A134, A135                                                             |                                                                              |
| T030 | D / Deferred                                       | A136, A137                                                             |                                                                              |
| T031 | D / Deferred                                       | A138, A139                                                             |                                                                              |

## Continuation registration

The 24 new declarations now exist. T002 is the Unit declaration. T004–T014 use the API spec. T015 and T018–T024 use the scoped Chromium spec. T025 uses the integrated Chromium spec and separate keyed Express support fixture. T026–T028 use the native spec. Four original declarations are retained. The Chromium config with selector PG-053-T|P14-001|P14-003 picks ten primary selections and excludes two adjacent declarations. Several new declarations exercise only part of their approved case and the remaining mandatory coverage is open.

### Evidence closure supplement

T028 was selected by itself with --test-name-pattern PG-053-T028 in the existing native runner. The cancellation holder acquired the real group lock and the independent pg_blocking_pids observer saw the second cancellation wait. Responses were 200 and 409 with one attributed success audit. The setup holder completed the production guarded project update before release and the competing update waited on that connection. Responses were 201 and 409 with one linked workspace and one attributed setup event verified independently. Separate SQL dispatch and completion ordinals are archived in native-setup-contention.log. Selected persisted effects and the six previously observed protected tables were checked within their applicable lanes. Full affected-table comparisons and separate rollback contention lanes for setup and cancellation remain open. Both new labeled resources inventories returned zero containers and volumes.

The T004 targeted PGlite command passed after verifying that disabled accounts, deleted accounts and expired sessions each receive 401 on the direct Staff list and directory. The selection retains partial status because other session predicates remain open. The approved runner denominator and earlier Chromium failures are preserved.

### Systematic batch follow-up

T022 was selected alone in the owned Chromium mirror. Independent widths continued after each failed menu-visibility assertion and the selection failed. All eight viewport document widths matched 390, 560, 561, 767, 768, 1200, 1201 and 1440px. Edit project was absent after keyboard activation at each width. Escape and exact opener restoration remained dependent on the failed menu prerequisite. Container-width variants were not measured. The browser log and snapshot remain archived and the owned mirror and listener were removed. T017 retains its original failed baseline. The native setup and cancellation rollback and waiter observations close the corresponding interleave evidence without establishing the complete protected population. Production and retained source declarations were preserved.

### Targeted actor and state evidence

The original declarations and failing predicates are preserved. T004–T009 gained direct synthetic authorization, mixed identity, literal search and loaded-cohort ranking evidence. T015 added portal actor lanes, T025 retained separate Head and ADMIN rewrite receipts, and T026–T027 compared additional protected tables. Current exact credited identifiers and open predicates are in the final register. Historical findings, deferred contracts and PG-028 OPEN are retained.

## Targeted mutation, empty-state and progress evidence

Extended three existing test files without adding declarations. T013 and T014 compare independent Prisma snapshots around permitted mutations and denials. T019 covers global, archive and filtered empty copy. T027 seeds saved work-plan progress and verifies ordered held and fresh projections around independent commit and rollback.

## Individual case completion evidence

The approved 24 new declarations and four retained declarations still own the 28 primary selections. The closure work extended those existing PG-053 selections in the synthetic Express/PGlite suite, the mocked Chromium suite, the genuine rewrite fixture and its spec, and the native runner. No selection was added. Both original failing Chromium oracles were kept.

The case changes cover independent actor and session scope, exact API projections and sorting, complete rename, cancellation and setup fixture variants, Staff cohort metrics, Head empty states and query resets, typed navigation, asynchronous request and account changes, dialog recovery, setup-panel preloads and validation, exact rewrite projection, and native snapshot and mutation effects. The native and API observers read persisted rows independently. Native SQL dispatch and completion remain separate fields in the diagnostic traces.

The transport shim applies only to recent-sort reads in the positive obsolete-delivery lane. It omits the fetch signal for that fixture and records actual JSON consumption. The production client’s request-generation guard still executes. The ordinary Chromium abort lane uses unmodified transport.
