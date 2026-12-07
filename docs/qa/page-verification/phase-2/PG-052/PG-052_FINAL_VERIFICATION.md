# PG-052 final verification

The 28 primary runner selections reconcile to 26 implementable unique cases. T002 accounts for two extra selections. Latest result per registered selection is 27 passing and one failing (T020). Unique outcomes are **16 PASS, 9 PARTIAL, 1 FAIL, 0 INTERMITTENT, 0 BLOCKED**. The three deferred product cases are outside the implementable total. Earlier harness failures are recorded separately in the execution report.

The scored assertion register contains 228 verified, 12 partial, 1 failed, 29 unexecuted, 6 contract-deferred. The 70 trace aliases do not enter scored totals. Of 276 assertions, 266 are mandatory primary, three mandatory supporting (A228–A230), one supplemental (A216) and six contract-deferred (A341–A346). Required variants total 146 (108 verified, 17 unexecuted, 16 partial, 5 failed).

## Unique case reconciliation

| Case | Final    | Evidence / selector                          | Reconciliation                                                                                                                                                                                                                                   |
| ---- | -------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| T001 | PASS     | api-attempt-06.log / retained API            | Original checked route, role lanes, complete DTO and duplicate predicates executed.                                                                                                                                                              |
| T002 | PASS     | mock-playwright-attempt-03.log / P23-WEB-001 | All three retained viewport registrations passed with original viewport and screenshot semantics.                                                                                                                                                |
| T003 | PASS     | mock-playwright-attempt-03.log / P23-WEB-006 | Original metadata and file gates passed.                                                                                                                                                                                                         |
| T004 | PASS     | mock-playwright-attempt-03.log / P23-WEB-002 | Original unsupported preview and download path passed.                                                                                                                                                                                           |
| T005 | PASS     | mock-playwright-attempt-03.log / P23-WEB-003 | Original trimmed Unicode and 2,000-unit keyboard guards passed.                                                                                                                                                                                  |
| T006 | PASS     | mock-playwright-attempt-03.log / P23-WEB-004 | Original failed-download recovery passed.                                                                                                                                                                                                        |
| T007 | PASS     | mock-playwright-attempt-03.log / P23-WEB-005 | Original keyboard approval and persisted-status response simulation passed.                                                                                                                                                                      |
| T008 | PASS     | api-attempt-06.log / T008                    | Independent endpoints, inactive/deleted users, expired JWT/session, revoked and mismatched session, current role and permitted touch.                                                                                                            |
| T009 | PASS     | api-attempt-07.log / T009                    | Both mismatched child routes, separate foreign parent, and manipulated query/body identity values.                                                                                                                                               |
| T010 | PARTIAL  | api-attempt-07.log / T010                    | Owner order, latest own review, exclusion of foreign note, alternate STAFF projection and removed/former authority verified. No distinct unrelated-department actor and incomplete broad DTO exclusion inventory.                                |
| T011 | PARTIAL  | api-attempt-07.log / T011                    | Linked lifecycle matrix and standalone planned admission, hidden/missing/unshared child denials and cancellation verified. Metadata projection was not separately captured for every denied child condition.                                     |
| T012 | PASS     | api-attempt-08.log / T012                    | Exact parser, legal and illegal ID boundaries and independent validation/persistence checks.                                                                                                                                                     |
| T013 | PASS     | api-attempt-07.log / T013                    | Five harmless MIME types, binary bytes, exact length and header comparisons, filename encoding and independent protected-state checks.                                                                                                           |
| T014 | PARTIAL  | api-attempt-06.log / T014                    | F1/F2 stored review, actor, exact submitted note, timestamp and attributed audits verified. Full response review DTO and assignment/request/sent-actor preservation comparisons remain incomplete.                                               |
| T015 | PASS     | api-attempt-06.log / T015                    | Same/conflicting replay, invalid note, hidden and cancelled lanes compare exact independent snapshots.                                                                                                                                           |
| T016 | PASS     | api-attempt-06.log / T016                    | Real late insert, 500 incident, review and success history rollback, exact state snapshots, then one successful retry.                                                                                                                           |
| T017 | PASS     | mock-playwright-attempt-05.log / T017        | Real portal entry by role, valid/absent/malformed child and denied business request suppression checked.                                                                                                                                         |
| T018 | PARTIAL  | mock-playwright-attempt-02.log / T018        | Nine dimensions and document overflow, actual sequential Back/download keyboard actions. Date, review presentation, modal footprint and computed grid expectations are incomplete.                                                               |
| T019 | PARTIAL  | mock-playwright-attempt-04.log / T019        | Five independent widths, exact idle focus and failed-submission retry. Live busy Escape/suppression, focus trap and post-dismissal toolbar action remain unverified.                                                                             |
| T020 | FAIL     | mock-playwright-attempt-05.log / T020        | Exact opener focus failed at all five tested widths. Independent held busy, failure, value preservation and keyboard retry lanes continued. Focus-trap and post-dismissal toolbar coverage incomplete.                                           |
| T021 | PASS     | mock-playwright-attempt-06.log / T021        | Metadata failure and exact fallback route, preview failure, actual reload requests, bounded absence and no writes.                                                                                                                               |
| T022 | PARTIAL  | mock-playwright-attempt-04.log / T022        | Actual abort and positive obsolete preview delivery/URL revocation on parent-list navigation. Same/different parent B, unrelated exit, same-resource reload and account teardown remain incomplete.                                              |
| T023 | PARTIAL  | mock-playwright-attempt-06.log / T023        | Five real mocked MIME payload downloads, filename checks, preview eligibility and observed download URL revocation. Failure re-enable executed under retained T006, which is a separate case; this selection did not repeat the recovery oracle. |
| T024 | PASS     | integration-playwright-attempt-05.log / T024 | Hard exact preview Blob/download/persisted byte checks, hash, attributed review, paired receipts and actual separate ADMIN and foreign/linked STAFF denials.                                                                                     |
| T025 | PARTIAL  | native-tests-attempt-03.log / T025           | Actual order, isolation, identity, contention, commit and rollback verified. The broader protected-state invariant lacks a full equivalent assurance for other assignment/request/history populations.                                           |
| T026 | PARTIAL  | native-tests-attempt-03.log / T026           | Same-transaction Repeatable Read, independently seeded exact ordered held/fresh results and F1/F2 bytes and association verified. Production trace records completion order; a separate dispatch ordinal is absent.                              |
| T027 | DEFERRED | PG-052-C001                                  | Cross-request file provenance.                                                                                                                                                                                                                   |
| T028 | DEFERRED | PG-052-C002                                  | Cross-request version pinning.                                                                                                                                                                                                                   |
| T029 | DEFERRED | PG-052-C003                                  | Latest-review tie and post-commit acknowledgement.                                                                                                                                                                                               |

## Scored assertion and trace register

VERIFIED means the exact check ran, within the reported scope. PARTIAL means a narrower observation ran. FAILED means the actual oracle was contradicted. UNEXECUTED means there is no independent matching check. References point to selection logs in the ignored archive and the case detail above. Original mandatory and supporting classifications follow the approved inventory.

| ID   | Case | Approved observation                                                                                                   | Final evidence class | Reference                                    |
| ---- | ---- | ---------------------------------------------------------------------------------------------------------------------- | -------------------- | -------------------------------------------- |
| A001 | T001 | 401 anonymous                                                                                                          | VERIFIED             | api-attempt-06.log / retained API            |
| A002 | T001 | 404 authenticated nonowners                                                                                            | VERIFIED             | api-attempt-06.log / retained API            |
| A003 | T001 | exact body bytes                                                                                                       | VERIFIED             | api-attempt-06.log / retained API            |
| A004 | T001 | nosniff                                                                                                                | VERIFIED             | api-attempt-06.log / retained API            |
| A005 | T001 | trimmed 🙂x accepted                                                                                                   | TRACE ALIAS          | Approved parent-child crosswalk              |
| A006 | T001 | returned file ID                                                                                                       | VERIFIED             | api-attempt-06.log / retained API            |
| A007 | T001 | persisted note                                                                                                         | VERIFIED             | api-attempt-06.log / retained API            |
| A008 | T001 | 409 duplicate                                                                                                          | VERIFIED             | api-attempt-06.log / retained API            |
| A009 | T001 | review count one                                                                                                       | VERIFIED             | api-attempt-06.log / retained API            |
| A010 | T002 | exact heading, project, file, extension, type and description                                                          | TRACE ALIAS          | Approved parent-child crosswalk              |
| A011 | T002 | iframe title                                                                                                           | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-001 |
| A012 | T002 | pending pill and review actions                                                                                        | TRACE ALIAS          | Approved parent-child crosswalk              |
| A013 | T002 | one file GET                                                                                                           | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-001 |
| A014 | T002 | zero mutations                                                                                                         | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-001 |
| A015 | T002 | back URL includes deliverables tab                                                                                     | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-001 |
| A016 | T002 | no document overflow                                                                                                   | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-001 |
| A017 | T003 | loading before project delivery                                                                                        | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-006 |
| A018 | T003 | loading until file delivery                                                                                            | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-006 |
| A019 | T003 | exact request sequence                                                                                                 | TRACE ALIAS          | Approved parent-child crosswalk              |
| A020 | T003 | heading after both                                                                                                     | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-006 |
| A021 | T004 | unavailable copy                                                                                                       | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-002 |
| A022 | T004 | no iframe                                                                                                              | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-002 |
| A023 | T004 | one download GET                                                                                                       | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-002 |
| A024 | T004 | filename exact                                                                                                         | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-002 |
| A025 | T004 | zero writes                                                                                                            | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-002 |
| A026 | T005 | blank and emoji disabled                                                                                               | TRACE ALIAS          | Approved parent-child crosswalk              |
| A027 | T005 | emoji+x enabled                                                                                                        | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-003 |
| A028 | T005 | counter 2000/2,000                                                                                                     | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-003 |
| A029 | T005 | extra character confined                                                                                               | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-003 |
| A030 | T005 | exact POST note                                                                                                        | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-003 |
| A031 | T005 | dialog closes                                                                                                          | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-003 |
| A032 | T005 | Revision requested                                                                                                     | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-003 |
| A033 | T006 | error toast                                                                                                            | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-004 |
| A034 | T006 | button enabled again                                                                                                   | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-004 |
| A035 | T006 | one file GET                                                                                                           | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-004 |
| A036 | T006 | zero writes                                                                                                            | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-004 |
| A037 | T007 | actual confirm submission                                                                                              | TRACE ALIAS          | Approved parent-child crosswalk              |
| A038 | T007 | exact approval POST                                                                                                    | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-005 |
| A039 | T008 | 401 each invalid session                                                                                               | VERIFIED             | api-attempt-06.log / T008                    |
| A040 | T008 | no domain change                                                                                                       | VERIFIED             | api-attempt-06.log / T008                    |
| A041 | T008 | session activity evaluated separately                                                                                  | VERIFIED             | api-attempt-06.log / T008                    |
| A042 | T009 | 404 without foreign sentinel or bytes                                                                                  | TRACE ALIAS          | Approved parent-child crosswalk              |
| A043 | T009 | all scoped rows unchanged                                                                                              | VERIFIED             | api-attempt-07.log / T009                    |
| A044 | T010 | owner sees exact ordered eligible IDs and own latest review                                                            | TRACE ALIAS          | Approved parent-child crosswalk              |
| A045 | T010 | staff alternate project admission or bounded denial according to scope                                                 | PARTIAL              | api-attempt-07.log / T010                    |
| A046 | T010 | staff admitted nested projection empty                                                                                 | VERIFIED             | api-attempt-07.log / T010                    |
| A047 | T010 | all nonowners receive nested 404                                                                                       | VERIFIED             | api-attempt-07.log / T010                    |
| A048 | T010 | no raw/workflow/employee secret fields                                                                                 | TRACE ALIAS          | Approved parent-child crosswalk              |
| A049 | T011 | project scope exact                                                                                                    | PARTIAL              | api-attempt-07.log / T011                    |
| A050 | T011 | only SENT_TO_CLIENT plus visible linked file readable                                                                  | VERIFIED             | api-attempt-07.log / T011                    |
| A051 | T011 | cancelled visible file retained but review 409                                                                         | TRACE ALIAS          | Approved parent-child crosswalk              |
| A052 | T011 | eligible started/active noncancelled states accept review                                                              | VERIFIED             | api-attempt-07.log / T011                    |
| A053 | T011 | rejections do not mutate                                                                                               | VERIFIED             | api-attempt-07.log / T011                    |
| A054 | T012 | 400 controller-invalid where route matches                                                                             | VERIFIED             | api-attempt-08.log / T012                    |
| A055 | T012 | 404 unmatched or missing legal identity                                                                                | TRACE ALIAS          | Approved parent-child crosswalk              |
| A056 | T012 | 400 invalid decisions/revision notes                                                                                   | TRACE ALIAS          | Approved parent-child crosswalk              |
| A057 | T012 | approval optional note normalized                                                                                      | VERIFIED             | api-attempt-08.log / T012                    |
| A058 | T012 | 2000 accepted and 2001 denied                                                                                          | TRACE ALIAS          | Approved parent-child crosswalk              |
| A059 | T012 | session-actor identity ignores body IDs                                                                                | VERIFIED             | api-attempt-08.log / T012                    |
| A060 | T013 | exact bytes and digest                                                                                                 | TRACE ALIAS          | Approved parent-child crosswalk              |
| A061 | T013 | MIME incl Express text charset                                                                                         | VERIFIED             | api-attempt-07.log / T013                    |
| A062 | T013 | stored length and observed payload length                                                                              | TRACE ALIAS          | Approved parent-child crosswalk              |
| A063 | T013 | exact disposition incl encoded UTF-8                                                                                   | TRACE ALIAS          | Approved parent-child crosswalk              |
| A064 | T013 | nosniff                                                                                                                | VERIFIED             | api-attempt-07.log / T013                    |
| A065 | T013 | exact HTTP CSP                                                                                                         | VERIFIED             | api-attempt-07.log / T013                    |
| A066 | T013 | no storage or DB mutation                                                                                              | TRACE ALIAS          | Approved parent-child crosswalk              |
| A067 | T014 | 200 response current file/review IDs                                                                                   | TRACE ALIAS          | Approved parent-child crosswalk              |
| A068 | T014 | review actor owner                                                                                                     | VERIFIED             | api-attempt-06.log / T014                    |
| A069 | T014 | submitted trim                                                                                                         | VERIFIED             | api-attempt-06.log / T014                    |
| A070 | T014 | one audit per success and project timestamp changes                                                                    | TRACE ALIAS          | Approved parent-child crosswalk              |
| A071 | T014 | no file/lifecycle/assignment writes                                                                                    | TRACE ALIAS          | Approved parent-child crosswalk              |
| A072 | T014 | second review permissible for F2                                                                                       | VERIFIED             | api-attempt-06.log / T014                    |
| A073 | T014 | no raw note in audit                                                                                                   | VERIFIED             | api-attempt-06.log / T014                    |
| A074 | T015 | 409 duplicates and cancelled                                                                                           | TRACE ALIAS          | Approved parent-child crosswalk              |
| A075 | T015 | 400 invalid note                                                                                                       | VERIFIED             | api-attempt-06.log / T015                    |
| A076 | T015 | 404 hidden                                                                                                             | VERIFIED             | api-attempt-06.log / T015                    |
| A077 | T015 | prior review unchanged                                                                                                 | VERIFIED             | api-attempt-06.log / T015                    |
| A078 | T015 | zero new audits                                                                                                        | VERIFIED             | api-attempt-06.log / T015                    |
| A079 | T015 | protected table equality                                                                                               | VERIFIED             | api-attempt-06.log / T015                    |
| A080 | T016 | failure response                                                                                                       | VERIFIED             | api-attempt-06.log / T016                    |
| A081 | T016 | zero persisted first review and success audit                                                                          | TRACE ALIAS          | Approved parent-child crosswalk              |
| A082 | T016 | unchanged timestamp and file bytes                                                                                     | TRACE ALIAS          | Approved parent-child crosswalk              |
| A083 | T016 | retry commits once                                                                                                     | VERIFIED             | api-attempt-06.log / T016                    |
| A084 | T016 | incident accounting separate                                                                                           | VERIFIED             | api-attempt-06.log / T016                    |
| A085 | T017 | canonical admission/redirect                                                                                           | TRACE ALIAS          | Approved parent-child crosswalk              |
| A086 | T017 | bounded absent deliverable copy                                                                                        | VERIFIED             | mock-playwright-attempt-05.log / T017        |
| A087 | T017 | zero file/review requests when absent                                                                                  | TRACE ALIAS          | Approved parent-child crosswalk              |
| A088 | T017 | back path correct                                                                                                      | VERIFIED             | mock-playwright-attempt-05.log / T017        |
| A089 | T017 | STAFF alternate projection yields absence rather than bytes                                                            | VERIFIED             | mock-playwright-attempt-05.log / T017        |
| A090 | T018 | correct status and conditional actions                                                                                 | TRACE ALIAS          | Approved parent-child crosswalk              |
| A091 | T018 | date preference and fallback                                                                                           | TRACE ALIAS          | Approved parent-child crosswalk              |
| A092 | T018 | review note and type visible                                                                                           | TRACE ALIAS          | Approved parent-child crosswalk              |
| A093 | T018 | keyboard reaches visible Back/download                                                                                 | TRACE ALIAS          | Approved parent-child crosswalk              |
| A094 | T018 | measured viewport/no horizontal overflow                                                                               | TRACE ALIAS          | Approved parent-child crosswalk              |
| A095 | T018 | one download per activation                                                                                            | VERIFIED             | mock-playwright-attempt-02.log / T018        |
| A096 | T018 | both controls share pending state                                                                                      | PARTIAL              | mock-playwright-attempt-02.log / T018        |
| A097 | T019 | modal name and focus trap                                                                                              | TRACE ALIAS          | Approved parent-child crosswalk              |
| A098 | T019 | exact opener restored                                                                                                  | VERIFIED             | mock-playwright-attempt-04.log / T019        |
| A099 | T019 | pending duplicate prevented                                                                                            | PARTIAL              | mock-playwright-attempt-04.log / T019        |
| A100 | T019 | error visible                                                                                                          | VERIFIED             | mock-playwright-attempt-04.log / T019        |
| A101 | T019 | retry exact body                                                                                                       | VERIFIED             | mock-playwright-attempt-04.log / T019        |
| A102 | T019 | approved status and focus outcome observed                                                                             | TRACE ALIAS          | Approved parent-child crosswalk              |
| A103 | T020 | label and focus trap                                                                                                   | TRACE ALIAS          | Approved parent-child crosswalk              |
| A104 | T020 | opener restore                                                                                                         | FAILED               | mock-playwright-attempt-05.log / T020        |
| A105 | T020 | length/trim gates                                                                                                      | PARTIAL              | mock-playwright-attempt-05.log / T020        |
| A106 | T020 | busy dismissal and duplicate guard                                                                                     | TRACE ALIAS          | Approved parent-child crosswalk              |
| A107 | T020 | note survives failure                                                                                                  | VERIFIED             | mock-playwright-attempt-05.log / T020        |
| A108 | T020 | exact trimmed POST                                                                                                     | VERIFIED             | mock-playwright-attempt-05.log / T020        |
| A109 | T020 | success status                                                                                                         | VERIFIED             | mock-playwright-attempt-05.log / T020        |
| A110 | T020 | old action removal                                                                                                     | VERIFIED             | mock-playwright-attempt-05.log / T020        |
| A111 | T021 | no file on metadata failure                                                                                            | VERIFIED             | mock-playwright-attempt-06.log / T021        |
| A112 | T021 | no review controls during preview failure                                                                              | VERIFIED             | mock-playwright-attempt-06.log / T021        |
| A113 | T021 | bounded error and fallback link                                                                                        | TRACE ALIAS          | Approved parent-child crosswalk              |
| A114 | T021 | reload obtains metadata and bytes                                                                                      | TRACE ALIAS          | Approved parent-child crosswalk              |
| A115 | T021 | no mutation                                                                                                            | VERIFIED             | mock-playwright-attempt-06.log / T021        |
| A116 | T022 | metadata transport cancellation recorded by requestfailed                                                              | VERIFIED             | mock-playwright-attempt-04.log / T022        |
| A117 | T022 | positive held preview delivery established independently                                                               | VERIFIED             | mock-playwright-attempt-04.log / T022        |
| A118 | T022 | stale A URL revoked without render into B                                                                              | TRACE ALIAS          | Approved parent-child crosswalk              |
| A119 | T022 | current preview revoked on exit                                                                                        | PARTIAL              | mock-playwright-attempt-04.log / T022        |
| A120 | T022 | B renders only B identity                                                                                              | UNEXECUTED           | Gap T022                                     |
| A121 | T023 | exact preview MIME allowlist and iframe name                                                                           | TRACE ALIAS          | Approved parent-child crosswalk              |
| A122 | T023 | file download bytes and filename independently match                                                                   | TRACE ALIAS          | Approved parent-child crosswalk              |
| A123 | T023 | URL download revocation after timer                                                                                    | VERIFIED             | mock-playwright-attempt-06.log / T023        |
| A124 | T023 | failure retains usable buttons                                                                                         | UNEXECUTED           | Gap T023                                     |
| A125 | T023 | unsupported no automatic download                                                                                      | VERIFIED             | mock-playwright-attempt-06.log / T023        |
| A126 | T024 | actual receipt routes and statuses                                                                                     | TRACE ALIAS          | Approved parent-child crosswalk              |
| A127 | T024 | exact bytes digest and filename                                                                                        | TRACE ALIAS          | Approved parent-child crosswalk              |
| A128 | T024 | real returned review actor and UI                                                                                      | TRACE ALIAS          | Approved parent-child crosswalk              |
| A129 | T024 | independent row, audit and unchanged bytes                                                                             | TRACE ALIAS          | Approved parent-child crosswalk              |
| A130 | T024 | owner B nested denial                                                                                                  | VERIFIED             | integration-playwright-attempt-05.log / T024 |
| A131 | T024 | ADMIN frontend and independent API denial                                                                              | TRACE ALIAS          | Approved parent-child crosswalk              |
| A132 | T025 | distinct transaction identities and real lock chain                                                                    | TRACE ALIAS          | Approved parent-child crosswalk              |
| A133 | T025 | Read Committed                                                                                                         | VERIFIED             | native-tests-attempt-03.log / T025           |
| A134 | T025 | first committed 200 waiter 409                                                                                         | TRACE ALIAS          | Approved parent-child crosswalk              |
| A135 | T025 | rollback first 5xx waiter 200                                                                                          | TRACE ALIAS          | Approved parent-child crosswalk              |
| A136 | T025 | exact review/audit surviving, same bytes and unchanged protected state                                                 | TRACE ALIAS          | Approved parent-child crosswalk              |
| A137 | T026 | waiter real lock dependency                                                                                            | VERIFIED             | native-tests-attempt-03.log / T026           |
| A138 | T026 | review recorded on F2 only                                                                                             | VERIFIED             | native-tests-attempt-03.log / T026           |
| A139 | T026 | fresh exact file bytes and DTO F2                                                                                      | TRACE ALIAS          | Approved parent-child crosswalk              |
| A140 | T026 | F1 preserved                                                                                                           | VERIFIED             | native-tests-attempt-03.log / T026           |
| A141 | T026 | rollback lane F1 remains current                                                                                       | VERIFIED             | native-tests-attempt-03.log / T026           |
| A142 | T026 | cross-request binding policy deferred                                                                                  | TRACE ALIAS          | Approved parent-child crosswalk              |
| A143 | T027 | no approved requirement that link match originating request                                                            | TRACE ALIAS          | Approved parent-child crosswalk              |
| A144 | T027 | exclude from implementation until policy decision                                                                      | TRACE ALIAS          | Approved parent-child crosswalk              |
| A145 | T028 | page exposes no expected-file precondition                                                                             | TRACE ALIAS          | Approved parent-child crosswalk              |
| A146 | T028 | product decision required on pinning or stale-view handling                                                            | TRACE ALIAS          | Approved parent-child crosswalk              |
| A147 | T029 | ownership remains required                                                                                             | TRACE ALIAS          | Approved parent-child crosswalk              |
| A148 | T029 | ordering tie semantics and acknowledgement recovery policy unresolved                                                  | TRACE ALIAS          | Approved parent-child crosswalk              |
| A149 | T001 | Anonymous review returns 401.                                                                                          | VERIFIED             | api-attempt-06.log / retained API            |
| A150 | T001 | Each nonowner review returns 404.                                                                                      | VERIFIED             | api-attempt-06.log / retained API            |
| A151 | T001 | Owner file read returns 200.                                                                                           | VERIFIED             | api-attempt-06.log / retained API            |
| A152 | T001 | Owner review returns 200.                                                                                              | VERIFIED             | api-attempt-06.log / retained API            |
| A153 | T001 | Returned project status is COMPLETED.                                                                                  | VERIFIED             | api-attempt-06.log / retained API            |
| A154 | T001 | Returned review status is REVISION_REQUESTED.                                                                          | VERIFIED             | api-attempt-06.log / retained API            |
| A155 | T001 | Returned review note equals trimmed 🙂x.                                                                               | VERIFIED             | api-attempt-06.log / retained API            |
| A156 | T001 | Review createdAt parses to a finite timestamp.                                                                         | VERIFIED             | api-attempt-06.log / retained API            |
| A157 | T001 | Returned deliverable ID matches seed milestone.                                                                        | VERIFIED             | api-attempt-06.log / retained API            |
| A158 | T001 | Returned file DTO deep-equals ID, name, MIME, size and ISO createdAt.                                                  | VERIFIED             | api-attempt-06.log / retained API            |
| A159 | T002 | Screenshot steps retain original name and trigger.                                                                     | TRACE ALIAS          | Approved parent-child crosswalk              |
| A160 | T002 | Browser preview request preserves the original Authorization header oracle.                                            | TRACE ALIAS          | Approved parent-child crosswalk              |
| A161 | T003 | The first file request happens only once metadata has been released.                                                   | TRACE ALIAS          | Approved parent-child crosswalk              |
| A162 | T007 | Dialog is visible after first programmatic focus and Enter.                                                            | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-005 |
| A163 | T007 | Exact confirmation uses original empty note.                                                                           | TRACE ALIAS          | Approved parent-child crosswalk              |
| A164 | T007 | Success copy is You approved this version.                                                                             | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-005 |
| A165 | T008 | Token user unequal to session user returns 401.                                                                        | VERIFIED             | api-attempt-06.log / T008                    |
| A166 | T008 | Disabled owner account receives 401.                                                                                   | VERIFIED             | api-attempt-06.log / T008                    |
| A167 | T008 | Soft-deleted owner account receives 401.                                                                               | VERIFIED             | api-attempt-06.log / T008                    |
| A168 | T008 | Independently expired session row receives 401 even with valid token.                                                  | VERIFIED             | api-attempt-06.log / T008                    |
| A169 | T008 | Database role supersedes stale token role for scoped lookup; a changed-away-from-USER owner loses child access.        | VERIFIED             | api-attempt-06.log / T008                    |
| A170 | T009 | Foreign project plus otherwise accessible owned child GET returns 404.                                                 | VERIFIED             | api-attempt-07.log / T009                    |
| A171 | T009 | Foreign project plus otherwise accessible owned child review returns 404.                                              | VERIFIED             | api-attempt-07.log / T009                    |
| A172 | T009 | Extra query fileId cannot select a historical or foreign file.                                                         | VERIFIED             | api-attempt-07.log / T009                    |
| A173 | T009 | Extra body milestoneId cannot override scoped path milestone.                                                          | TRACE ALIAS          | Approved parent-child crosswalk              |
| A174 | T009 | Extra body workflowFileId cannot override the current stored link.                                                     | TRACE ALIAS          | Approved parent-child crosswalk              |
| A175 | T010 | Unassigned or removed employee receives bounded parent denial when neither related staff rule applies.                 | VERIFIED             | api-attempt-07.log / T010                    |
| A176 | T010 | Ordinary unrelated department membership does not qualify the department head projection.                              | UNEXECUTED           | Gap T010                                     |
| A177 | T010 | Former Department Head receives denial when not otherwise assigned.                                                    | VERIFIED             | api-attempt-07.log / T010                    |
| A178 | T010 | Owner nested projection exposes no WorkflowFile.data field.                                                            | VERIFIED             | api-attempt-07.log / T010                    |
| A179 | T010 | Owner nested projection exposes no storage or producer identity.                                                       | VERIFIED             | api-attempt-07.log / T010                    |
| A180 | T010 | Latest owner review excludes other client historical notes.                                                            | VERIFIED             | api-attempt-07.log / T010                    |
| A181 | T010 | Milestone order equals exact seeded displayOrder then ID array with no result sorting.                                 | VERIFIED             | api-attempt-07.log / T010                    |
| A182 | T013 | Response HTTP status is 200 for known eligible file.                                                                   | VERIFIED             | api-attempt-07.log / T013                    |
| A183 | T013 | Fixed fallback filename is download on each supported filename variant.                                                | VERIFIED             | api-attempt-07.log / T013                    |
| A184 | T013 | Disposition separately equals inline for PDF, PNG and JPEG.                                                            | VERIFIED             | api-attempt-07.log / T013                    |
| A185 | T013 | Disposition separately equals attachment for text and ZIP.                                                             | VERIFIED             | api-attempt-07.log / T013                    |
| A186 | T013 | Independent observer sees the original size and digest after read.                                                     | VERIFIED             | api-attempt-07.log / T013                    |
| A187 | T014 | Returned review decision enum matches actual request.                                                                  | UNEXECUTED           | Gap T014                                     |
| A188 | T014 | Audit event action is DELIVERABLE_CLIENT_REVIEWED.                                                                     | VERIFIED             | api-attempt-06.log / T014                    |
| A189 | T014 | Audit actor is owner A.                                                                                                | VERIFIED             | api-attempt-06.log / T014                    |
| A190 | T014 | Audit resource identifies exact child milestone.                                                                       | VERIFIED             | api-attempt-06.log / T014                    |
| A191 | T014 | Audit scope identifies exact parent project.                                                                           | VERIFIED             | api-attempt-06.log / T014                    |
| A192 | T014 | Workflow request rows remain unchanged.                                                                                | UNEXECUTED           | Gap T014                                     |
| A193 | T014 | Milestone sent date and sent actor remain unchanged.                                                                   | PARTIAL              | api-attempt-06.log / T014                    |
| A194 | T014 | Mismatched query or body ownership data does not change audit actor.                                                   | UNEXECUTED           | Gap T014                                     |
| A195 | T016 | Error lane records business audit absence independently of any incident producer.                                      | VERIFIED             | api-attempt-06.log / T016                    |
| A196 | T016 | Raw file payload remains byte-identical after abort.                                                                   | VERIFIED             | api-attempt-06.log / T016                    |
| A197 | T016 | No new workflow or service-history writes are attributable to rolled-back review.                                      | VERIFIED             | api-attempt-06.log / T016                    |
| A198 | T018 | Missing extension renders fallback.                                                                                    | UNEXECUTED           | Gap T018                                     |
| A199 | T018 | Multiple filename suffixes use the last extension.                                                                     | UNEXECUTED           | Gap T018                                     |
| A200 | T018 | Visible file type equals the workflow file MIME even when expectedFileType differs.                                    | UNEXECUTED           | Gap T018                                     |
| A201 | T018 | 390/639/640 usable modal width and footer arrangement preserve actual button placement and keyboard reachability.      | UNEXECUTED           | Gap T018                                     |
| A202 | T019 | After idle modal dismissal, traverse to and activate the next toolbar action using only the keyboard.                  | UNEXECUTED           | Gap T019                                     |
| A203 | T019 | After success, verify focus at a visible logically reachable element and record the actual destination.                | TRACE ALIAS          | Approved parent-child crosswalk              |
| A204 | T020 | After idle dialog dismissal, traverse to and activate the next toolbar action using only the keyboard.                 | UNEXECUTED           | Gap T020                                     |
| A205 | T020 | Busy duplicate key activation does not submit a second request.                                                        | TRACE ALIAS          | Approved parent-child crosswalk              |
| A206 | T022 | Logout after reaching A removes A name from rendered DOM.                                                              | UNEXECUTED           | Gap T022                                     |
| A207 | T022 | Logout removes A preview frame and revokes its URL.                                                                    | UNEXECUTED           | Gap T022                                     |
| A208 | T022 | Subsequent session B sees only B authorized metadata or bounded denial.                                                | UNEXECUTED           | Gap T022                                     |
| A209 | T022 | Same-resource reload performs fresh authorized metadata and conditional file request, without assuming a subscription. | UNEXECUTED           | Gap T022                                     |
| A210 | T024 | Actual metadata receipt has exact parent path and owner actor.                                                         | VERIFIED             | integration-playwright-attempt-05.log / T024 |
| A211 | T024 | Actual preview receipt traverses the rewrite.                                                                          | VERIFIED             | integration-playwright-attempt-05.log / T024 |
| A212 | T024 | Actual explicit download receipt is separate from preview.                                                             | VERIFIED             | integration-playwright-attempt-05.log / T024 |
| A213 | T024 | Actual review receipt has the exact child path and actor.                                                              | VERIFIED             | integration-playwright-attempt-05.log / T024 |
| A214 | T024 | Actual archive records PDF/ZIP absence from the single text-fixture transfer's claimed scope.                          | TRACE ALIAS          | Approved parent-child crosswalk              |
| A215 | T024 | Independent DB audit shows exact owner actor and milestone.                                                            | VERIFIED             | integration-playwright-attempt-05.log / T024 |
| A216 | T024 | Final process exit and fixture disposal are recorded separately from case evidence.                                    | VERIFIED             | integration-playwright-attempt-05.log / T024 |
| A217 | T025 | Observer confirms active transaction isolation by diagnostic SQL.                                                      | TRACE ALIAS          | Approved parent-child crosswalk              |
| A218 | T025 | Waiter blocker list names the holder PID while transaction identities remain distinct.                                 | TRACE ALIAS          | Approved parent-child crosswalk              |
| A219 | T025 | Independent reader observes no uncommitted audit.                                                                      | VERIFIED             | native-tests-attempt-03.log / T025           |
| A220 | T025 | Commit lane surviving review belongs to first submitted decision.                                                      | VERIFIED             | native-tests-attempt-03.log / T025           |
| A221 | T025 | Rollback lane surviving review belongs to waiter decision.                                                             | VERIFIED             | native-tests-attempt-03.log / T025           |
| A222 | T025 | Independent stored bytes remain byte-identical in both lanes.                                                          | TRACE ALIAS          | Approved parent-child crosswalk              |
| A223 | T026 | Fresh response metadata names exact current-F2 ID after writer commit.                                                 | TRACE ALIAS          | Approved parent-child crosswalk              |
| A224 | T026 | Fresh file endpoint returns exact F2 bytes after commit.                                                               | TRACE ALIAS          | Approved parent-child crosswalk              |
| A225 | T026 | Fresh file endpoint returns exact F1 bytes after rollback.                                                             | VERIFIED             | native-tests-attempt-03.log / T026           |
| A226 | T026 | Fresh review judgment links to F2 or F1 according to the committed link.                                               | VERIFIED             | native-tests-attempt-03.log / T026           |
| A227 | T026 | Old F1 byte payload is still intact after commit.                                                                      | VERIFIED             | native-tests-attempt-03.log / T026           |
| A228 | T026 | Separate held Repeatable Read getProject uses the same transaction after the independent writer commits.               | VERIFIED             | native-tests-attempt-03.log / T026           |
| A229 | T026 | Held metadata projection matches initial file link; fresh metadata sees committed link.                                | VERIFIED             | native-tests-attempt-03.log / T026           |
| A230 | T026 | Reader ordering is recorded from production dispatch, distinct from writer lock ordering.                              | PARTIAL              | native-tests-attempt-03.log / T026           |
| A231 | T001 | Revision minimum fixture trimmed length equals three UTF-16 units.                                                     | VERIFIED             | api-attempt-06.log / retained API            |
| A232 | T002 | Exact deliverable heading visible.                                                                                     | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-001 |
| A233 | T002 | Exact project name visible.                                                                                            | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-001 |
| A234 | T002 | Exact file name visible.                                                                                               | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-001 |
| A235 | T002 | Exact extension visible.                                                                                               | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-001 |
| A236 | T002 | Exact type visible.                                                                                                    | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-001 |
| A237 | T002 | Exact description visible.                                                                                             | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-001 |
| A238 | T002 | Pending review pill visible.                                                                                           | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-001 |
| A239 | T002 | Approval action visible.                                                                                               | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-001 |
| A240 | T002 | Revision action visible.                                                                                               | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-001 |
| A241 | T003 | Exactly one file request begins only after metadata release.                                                           | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-006 |
| A242 | T005 | Blank revision keeps submit disabled.                                                                                  | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-003 |
| A243 | T005 | Emoji-only revision keeps submit disabled.                                                                             | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-003 |
| A244 | T007 | Confirmation keyboard activation submits review.                                                                       | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-005 |
| A245 | T009 | Invalid parent-child GET returns 404.                                                                                  | VERIFIED             | api-attempt-07.log / T009                    |
| A246 | T009 | Invalid parent-child review POST returns 404.                                                                          | VERIFIED             | api-attempt-07.log / T009                    |
| A247 | T009 | Denial contains no foreign text sentinel.                                                                              | VERIFIED             | api-attempt-07.log / T009                    |
| A248 | T009 | Denial contains no foreign bytes.                                                                                      | VERIFIED             | api-attempt-07.log / T009                    |
| A249 | T010 | Exact ordered eligible IDs match the seed.                                                                             | VERIFIED             | api-attempt-07.log / T010                    |
| A250 | T010 | Latest own review selected.                                                                                            | VERIFIED             | api-attempt-07.log / T010                    |
| A251 | T010 | Nested response excludes private workflow fields.                                                                      | PARTIAL              | api-attempt-07.log / T010                    |
| A252 | T010 | Nested response excludes private employee fields.                                                                      | PARTIAL              | api-attempt-07.log / T010                    |
| A253 | T011 | Cancelled project visible child can be read.                                                                           | VERIFIED             | api-attempt-07.log / T011                    |
| A254 | T011 | Cancelled project review returns 409.                                                                                  | VERIFIED             | api-attempt-07.log / T011                    |
| A255 | T012 | Unmatched route returns 404.                                                                                           | VERIFIED             | api-attempt-08.log / T012                    |
| A256 | T012 | Unknown legal identity returns 404.                                                                                    | VERIFIED             | api-attempt-08.log / T012                    |
| A257 | T012 | Invalid decision returns 400.                                                                                          | VERIFIED             | api-attempt-08.log / T012                    |
| A258 | T012 | Invalid revision note returns 400.                                                                                     | VERIFIED             | api-attempt-08.log / T012                    |
| A259 | T012 | 2000 units accepted.                                                                                                   | VERIFIED             | api-attempt-08.log / T012                    |
| A260 | T012 | 2001 units rejected.                                                                                                   | VERIFIED             | api-attempt-08.log / T012                    |
| A261 | T013 | Payload buffer equals independent fixture.                                                                             | VERIFIED             | api-attempt-07.log / T013                    |
| A262 | T013 | Payload SHA-256 equals independently computed fixture hash.                                                            | VERIFIED             | api-attempt-07.log / T013                    |
| A263 | T013 | Content-Length matches seeded stored size.                                                                             | VERIFIED             | api-attempt-07.log / T013                    |
| A264 | T013 | Actual response byte length matches independently measured fixture length.                                             | VERIFIED             | api-attempt-07.log / T013                    |
| A265 | T013 | Exact disposition includes RFC5987 name.                                                                               | VERIFIED             | api-attempt-07.log / T013                    |
| A266 | T013 | Read does not change workflow file state.                                                                              | VERIFIED             | api-attempt-07.log / T013                    |
| A267 | T013 | Read does not change scoped domain or audit history.                                                                   | VERIFIED             | api-attempt-07.log / T013                    |
| A268 | T014 | Review returns 200.                                                                                                    | VERIFIED             | api-attempt-06.log / T014                    |
| A269 | T014 | Response current file ID equals seeded current file.                                                                   | UNEXECUTED           | Gap T014                                     |
| A270 | T014 | Response review file ID equals seeded current file.                                                                    | UNEXECUTED           | Gap T014                                     |
| A271 | T014 | Exactly one successful review audit written.                                                                           | VERIFIED             | api-attempt-06.log / T014                    |
| A272 | T014 | Project updatedAt advances beyond the seeded timestamp.                                                                | VERIFIED             | api-attempt-06.log / T014                    |
| A273 | T014 | File rows unchanged after review.                                                                                      | VERIFIED             | api-attempt-06.log / T014                    |
| A274 | T014 | Project lifecycle unchanged after review.                                                                              | VERIFIED             | api-attempt-06.log / T014                    |
| A275 | T014 | Assignment rows unchanged after review.                                                                                | UNEXECUTED           | Gap T014                                     |
| A276 | T015 | Duplicate returns 409.                                                                                                 | VERIFIED             | api-attempt-06.log / T015                    |
| A277 | T015 | Cancelled returns 409.                                                                                                 | VERIFIED             | api-attempt-06.log / T015                    |
| A278 | T016 | First review record absent after rollback.                                                                             | VERIFIED             | api-attempt-06.log / T016                    |
| A279 | T016 | First success audit absent after rollback.                                                                             | VERIFIED             | api-attempt-06.log / T016                    |
| A280 | T016 | Project timestamp unchanged after rollback.                                                                            | VERIFIED             | api-attempt-06.log / T016                    |
| A281 | T016 | File bytes unchanged after rollback.                                                                                   | VERIFIED             | api-attempt-06.log / T016                    |
| A282 | T017 | Anonymous portal navigation reaches login.                                                                             | VERIFIED             | mock-playwright-attempt-05.log / T017        |
| A283 | T017 | USER portal navigation reaches authorized child.                                                                       | VERIFIED             | mock-playwright-attempt-05.log / T017        |
| A284 | T017 | ADMIN reaches module.                                                                                                  | VERIFIED             | mock-playwright-attempt-05.log / T017        |
| A285 | T017 | SUPERADMIN reaches module.                                                                                             | VERIFIED             | mock-playwright-attempt-05.log / T017        |
| A286 | T017 | Absent selection causes no file request.                                                                               | VERIFIED             | mock-playwright-attempt-05.log / T017        |
| A287 | T017 | Absent selection causes no review request.                                                                             | VERIFIED             | mock-playwright-attempt-05.log / T017        |
| A288 | T018 | Current review pill matches recorded review decision.                                                                  | UNEXECUTED           | Gap T018                                     |
| A289 | T018 | Review buttons match current eligibility.                                                                              | UNEXECUTED           | Gap T018                                     |
| A290 | T018 | Shared date uses configured date preference.                                                                           | UNEXECUTED           | Gap T018                                     |
| A291 | T018 | Missing shared timestamp uses file creation date.                                                                      | UNEXECUTED           | Gap T018                                     |
| A292 | T018 | Owner-visible note shown where present.                                                                                | UNEXECUTED           | Gap T018                                     |
| A293 | T018 | Workflow file MIME shown.                                                                                              | UNEXECUTED           | Gap T018                                     |
| A294 | T018 | Back reached by actual keyboard traversal.                                                                             | VERIFIED             | mock-playwright-attempt-02.log / T018        |
| A295 | T018 | Download reached by actual keyboard traversal.                                                                         | VERIFIED             | mock-playwright-attempt-02.log / T018        |
| A296 | T018 | Actual viewport width matches requested width.                                                                         | VERIFIED             | mock-playwright-attempt-02.log / T018        |
| A297 | T018 | Document width does not exceed viewport.                                                                               | VERIFIED             | mock-playwright-attempt-02.log / T018        |
| A298 | T019 | Accessible approval modal name matches text.                                                                           | VERIFIED             | mock-playwright-attempt-04.log / T019        |
| A299 | T019 | Tab loops within approval modal.                                                                                       | UNEXECUTED           | Gap T019                                     |
| A300 | T019 | Success updates approved status.                                                                                       | VERIFIED             | mock-playwright-attempt-04.log / T019        |
| A301 | T019 | Focus after success lands on accessible visible element.                                                               | UNEXECUTED           | Gap T019                                     |
| A302 | T020 | Revision dialog fields have accessible labels.                                                                         | PARTIAL              | mock-playwright-attempt-05.log / T020        |
| A303 | T020 | Tab loops within revision dialog.                                                                                      | UNEXECUTED           | Gap T020                                     |
| A304 | T020 | Escape while busy leaves revision modal open.                                                                          | VERIFIED             | mock-playwright-attempt-05.log / T020        |
| A305 | T020 | Busy key activation sends no duplicate review.                                                                         | VERIFIED             | mock-playwright-attempt-05.log / T020        |
| A306 | T021 | Error message visible and bounded.                                                                                     | VERIFIED             | mock-playwright-attempt-06.log / T021        |
| A307 | T021 | Back target exact from failed route identity.                                                                          | VERIFIED             | mock-playwright-attempt-06.log / T021        |
| A308 | T021 | Reload issues fresh metadata.                                                                                          | VERIFIED             | mock-playwright-attempt-06.log / T021        |
| A309 | T021 | Reload fetches new eligible preview bytes.                                                                             | VERIFIED             | mock-playwright-attempt-06.log / T021        |
| A310 | T022 | Stale A URL revoked when available.                                                                                    | VERIFIED             | mock-playwright-attempt-04.log / T022        |
| A311 | T022 | Stale A identity never renders in B.                                                                                   | UNEXECUTED           | Gap T022                                     |
| A312 | T023 | Automatic previews match MIME allowlist.                                                                               | VERIFIED             | mock-playwright-attempt-06.log / T023        |
| A313 | T023 | Preview iframe title includes DTO filename.                                                                            | VERIFIED             | mock-playwright-attempt-06.log / T023        |
| A314 | T023 | Downloaded buffer equals fixture.                                                                                      | VERIFIED             | mock-playwright-attempt-06.log / T023        |
| A315 | T023 | Downloaded filename equals DTO expectation.                                                                            | VERIFIED             | mock-playwright-attempt-06.log / T023        |
| A316 | T024 | Actual receipt route matches same-origin requested route.                                                              | VERIFIED             | integration-playwright-attempt-05.log / T024 |
| A317 | T024 | Actual Express receipt status equals browser status.                                                                   | VERIFIED             | integration-playwright-attempt-05.log / T024 |
| A318 | T024 | Downloaded text exactly matches independent fixture bytes.                                                             | VERIFIED             | integration-playwright-attempt-05.log / T024 |
| A319 | T024 | Downloaded SHA-256 equals seed hash.                                                                                   | VERIFIED             | integration-playwright-attempt-05.log / T024 |
| A320 | T024 | Downloaded file name equals expected DTO name.                                                                         | VERIFIED             | integration-playwright-attempt-05.log / T024 |
| A321 | T024 | Authorized review shows recorded status in browser.                                                                    | VERIFIED             | integration-playwright-attempt-05.log / T024 |
| A322 | T024 | Persisted actor is seeded owner.                                                                                       | VERIFIED             | integration-playwright-attempt-05.log / T024 |
| A323 | T024 | Independent review row matches exact child.                                                                            | VERIFIED             | integration-playwright-attempt-05.log / T024 |
| A324 | T024 | Independent audit row matches exact child.                                                                             | VERIFIED             | integration-playwright-attempt-05.log / T024 |
| A325 | T024 | Independent file bytes unchanged.                                                                                      | VERIFIED             | integration-playwright-attempt-05.log / T024 |
| A326 | T024 | ADMIN portal reaches module.                                                                                           | VERIFIED             | integration-playwright-attempt-05.log / T024 |
| A327 | T024 | ADMIN direct backend child request separately denied.                                                                  | VERIFIED             | integration-playwright-attempt-05.log / T024 |
| A328 | T025 | Native writer transaction identities differ.                                                                           | VERIFIED             | native-tests-attempt-03.log / T025           |
| A329 | T025 | Waiter blocker links to live holder.                                                                                   | VERIFIED             | native-tests-attempt-03.log / T025           |
| A330 | T025 | First response status 200 after commit.                                                                                | VERIFIED             | native-tests-attempt-03.log / T025           |
| A331 | T025 | Waiter response status 409 after first commit.                                                                         | VERIFIED             | native-tests-attempt-03.log / T025           |
| A332 | T025 | Injected first response is 5xx.                                                                                        | VERIFIED             | native-tests-attempt-03.log / T025           |
| A333 | T025 | Waiter response 200 after rollback.                                                                                    | VERIFIED             | native-tests-attempt-03.log / T025           |
| A334 | T025 | One exact review row remains.                                                                                          | VERIFIED             | native-tests-attempt-03.log / T025           |
| A335 | T025 | One exact successful audit row remains.                                                                                | VERIFIED             | native-tests-attempt-03.log / T025           |
| A336 | T025 | File bytes remain unchanged.                                                                                           | VERIFIED             | native-tests-attempt-03.log / T025           |
| A337 | T025 | Other protected state unchanged.                                                                                       | PARTIAL              | native-tests-attempt-03.log / T025           |
| A338 | T026 | Fresh file bytes exact for F2.                                                                                         | VERIFIED             | native-tests-attempt-03.log / T026           |
| A339 | T026 | Fresh metadata response identifies F2.                                                                                 | VERIFIED             | native-tests-attempt-03.log / T026           |
| A340 | T026 | Current-file writer fixture uses valid source relationship; contract C001 accounted separately.                        | VERIFIED             | native-tests-attempt-03.log / T026           |
| A341 | T027 | Policy for valid but cross-request file pointer remains unresolved.                                                    | CONTRACT-DEFERRED    | PG-052-C001                                  |
| A342 | T027 | Independent storage provenance requirements for historical legal links remain unresolved.                              | CONTRACT-DEFERRED    | PG-052-C001                                  |
| A343 | T028 | Transport version precondition is unspecified.                                                                         | CONTRACT-DEFERRED    | PG-052-C002                                  |
| A344 | T028 | Obsolete UI behavior after independently committed file replacement is unspecified.                                    | CONTRACT-DEFERRED    | PG-052-C002                                  |
| A345 | T029 | Tie ordering of same-timestamp own review rows is unspecified.                                                         | CONTRACT-DEFERRED    | PG-052-C003                                  |
| A346 | T029 | Case-level acknowledgement after committed review and failed readback is unspecified.                                  | CONTRACT-DEFERRED    | PG-052-C003                                  |

## Required variant register

| ID   | Case | Required iteration                       | Final evidence class | Reference                                    |
| ---- | ---- | ---------------------------------------- | -------------------- | -------------------------------------------- |
| V001 | T001 | anonymous                                | VERIFIED             | api-attempt-06.log / retained API            |
| V002 | T001 | foreign USER                             | VERIFIED             | api-attempt-06.log / retained API            |
| V003 | T001 | STAFF                                    | VERIFIED             | api-attempt-06.log / retained API            |
| V004 | T001 | ADMIN                                    | VERIFIED             | api-attempt-06.log / retained API            |
| V005 | T001 | SUPERADMIN                               | VERIFIED             | api-attempt-06.log / retained API            |
| V006 | T001 | owner                                    | VERIFIED             | api-attempt-06.log / retained API            |
| V007 | T002 | 390px                                    | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-001 |
| V008 | T002 | 768px                                    | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-001 |
| V009 | T002 | 1440px                                   | VERIFIED             | mock-playwright-attempt-03.log / P23-WEB-001 |
| V010 | T008 | absent                                   | VERIFIED             | api-attempt-06.log / T008                    |
| V011 | T008 | malformed                                | VERIFIED             | api-attempt-06.log / T008                    |
| V012 | T008 | expired                                  | VERIFIED             | api-attempt-06.log / T008                    |
| V013 | T008 | revoked                                  | VERIFIED             | api-attempt-06.log / T008                    |
| V014 | T008 | session-user mismatch                    | VERIFIED             | api-attempt-06.log / T008                    |
| V015 | T009 | P + own sibling child                    | VERIFIED             | api-attempt-07.log / T009                    |
| V016 | T009 | P + foreign child                        | VERIFIED             | api-attempt-07.log / T009                    |
| V017 | T009 | unknown parent + valid child             | VERIFIED             | api-attempt-07.log / T009                    |
| V018 | T009 | valid parent + unknown child             | VERIFIED             | api-attempt-07.log / T009                    |
| V019 | T010 | owner                                    | VERIFIED             | api-attempt-07.log / T010                    |
| V020 | T010 | foreign USER                             | VERIFIED             | api-attempt-07.log / T010                    |
| V021 | T010 | assigned STAFF                           | VERIFIED             | api-attempt-07.log / T010                    |
| V022 | T010 | scoped Department Head                   | VERIFIED             | api-attempt-07.log / T010                    |
| V023 | T010 | ADMIN                                    | VERIFIED             | api-attempt-07.log / T010                    |
| V024 | T010 | SUPERADMIN                               | VERIFIED             | api-attempt-07.log / T010                    |
| V025 | T011 | standalone PLANNED                       | VERIFIED             | api-attempt-07.log / T011                    |
| V026 | T011 | linked PLANNED unstarted                 | VERIFIED             | api-attempt-07.log / T011                    |
| V027 | T011 | linked PLANNED started                   | VERIFIED             | api-attempt-07.log / T011                    |
| V028 | T011 | IN_PROGRESS                              | VERIFIED             | api-attempt-07.log / T011                    |
| V029 | T011 | ON_HOLD                                  | VERIFIED             | api-attempt-07.log / T011                    |
| V030 | T011 | COMPLETED                                | VERIFIED             | api-attempt-07.log / T011                    |
| V031 | T011 | CANCELLED                                | VERIFIED             | api-attempt-07.log / T011                    |
| V032 | T011 | hidden                                   | VERIFIED             | api-attempt-07.log / T011                    |
| V033 | T011 | missing file                             | VERIFIED             | api-attempt-07.log / T011                    |
| V034 | T011 | other delivery status                    | VERIFIED             | api-attempt-07.log / T011                    |
| V035 | T012 | valid ID 1 byte                          | VERIFIED             | api-attempt-08.log / T012                    |
| V036 | T012 | valid ID 80 bytes                        | VERIFIED             | api-attempt-08.log / T012                    |
| V037 | T012 | 81-byte ID                               | VERIFIED             | api-attempt-08.log / T012                    |
| V038 | T012 | punctuation                              | VERIFIED             | api-attempt-08.log / T012                    |
| V039 | T012 | encoded separator                        | VERIFIED             | api-attempt-08.log / T012                    |
| V040 | T012 | unknown valid ID                         | VERIFIED             | api-attempt-08.log / T012                    |
| V041 | T012 | array/null                               | VERIFIED             | api-attempt-08.log / T012                    |
| V042 | T012 | trimmed revision length 2                | VERIFIED             | api-attempt-08.log / T012                    |
| V043 | T012 | revision length 3                        | VERIFIED             | api-attempt-08.log / T012                    |
| V044 | T012 | length 2000                              | VERIFIED             | api-attempt-08.log / T012                    |
| V045 | T012 | length 2001                              | VERIFIED             | api-attempt-08.log / T012                    |
| V046 | T012 | wrong enum                               | VERIFIED             | api-attempt-08.log / T012                    |
| V047 | T012 | nonstring note                           | VERIFIED             | api-attempt-08.log / T012                    |
| V048 | T013 | PDF                                      | VERIFIED             | api-attempt-07.log / T013                    |
| V049 | T013 | PNG                                      | VERIFIED             | api-attempt-07.log / T013                    |
| V050 | T013 | JPEG                                     | VERIFIED             | api-attempt-07.log / T013                    |
| V051 | T013 | text/plain                               | VERIFIED             | api-attempt-07.log / T013                    |
| V052 | T013 | ZIP                                      | VERIFIED             | api-attempt-07.log / T013                    |
| V053 | T013 | ASCII filename                           | VERIFIED             | api-attempt-07.log / T013                    |
| V054 | T013 | Unicode filename                         | VERIFIED             | api-attempt-07.log / T013                    |
| V055 | T013 | ASCII apostrophe/parentheses             | VERIFIED             | api-attempt-07.log / T013                    |
| V056 | T014 | approval                                 | UNEXECUTED           | Gap T014                                     |
| V057 | T014 | revision                                 | UNEXECUTED           | Gap T014                                     |
| V058 | T014 | fresh F2                                 | UNEXECUTED           | Gap T014                                     |
| V059 | T015 | same decision                            | VERIFIED             | api-attempt-06.log / T015                    |
| V060 | T015 | conflicting decision after first success | VERIFIED             | api-attempt-06.log / T015                    |
| V061 | T015 | invalid note                             | VERIFIED             | api-attempt-06.log / T015                    |
| V062 | T015 | hidden                                   | VERIFIED             | api-attempt-06.log / T015                    |
| V063 | T015 | cancelled                                | VERIFIED             | api-attempt-06.log / T015                    |
| V064 | T016 | late error                               | VERIFIED             | api-attempt-06.log / T016                    |
| V065 | T016 | retry                                    | VERIFIED             | api-attempt-06.log / T016                    |
| V066 | T017 | anonymous                                | VERIFIED             | mock-playwright-attempt-05.log / T017        |
| V067 | T017 | USER valid                               | VERIFIED             | mock-playwright-attempt-05.log / T017        |
| V068 | T017 | STAFF empty child list                   | VERIFIED             | mock-playwright-attempt-05.log / T017        |
| V069 | T017 | ADMIN                                    | VERIFIED             | mock-playwright-attempt-05.log / T017        |
| V070 | T017 | SUPERADMIN                               | VERIFIED             | mock-playwright-attempt-05.log / T017        |
| V071 | T017 | missing/malformed child                  | VERIFIED             | mock-playwright-attempt-05.log / T017        |
| V072 | T018 | cancelled                                | UNEXECUTED           | Gap T018                                     |
| V073 | T018 | approved/current                         | UNEXECUTED           | Gap T018                                     |
| V074 | T018 | revision/current                         | UNEXECUTED           | Gap T018                                     |
| V075 | T018 | pending                                  | UNEXECUTED           | Gap T018                                     |
| V076 | T018 | sent date present                        | UNEXECUTED           | Gap T018                                     |
| V077 | T018 | sent date absent                         | UNEXECUTED           | Gap T018                                     |
| V078 | T018 | 390px                                    | PARTIAL              | mock-playwright-attempt-02.log / T018        |
| V079 | T018 | 639px                                    | PARTIAL              | mock-playwright-attempt-02.log / T018        |
| V080 | T018 | 640px                                    | PARTIAL              | mock-playwright-attempt-02.log / T018        |
| V081 | T018 | 766px                                    | PARTIAL              | mock-playwright-attempt-02.log / T018        |
| V082 | T018 | 767px                                    | PARTIAL              | mock-playwright-attempt-02.log / T018        |
| V083 | T018 | 768px                                    | PARTIAL              | mock-playwright-attempt-02.log / T018        |
| V084 | T018 | 1279px                                   | PARTIAL              | mock-playwright-attempt-02.log / T018        |
| V085 | T018 | 1280px                                   | PARTIAL              | mock-playwright-attempt-02.log / T018        |
| V086 | T018 | 1440px                                   | PARTIAL              | mock-playwright-attempt-02.log / T018        |
| V087 | T019 | 390px idle                               | VERIFIED             | mock-playwright-attempt-04.log / T019        |
| V088 | T019 | 390px busy/failure                       | PARTIAL              | mock-playwright-attempt-04.log / T019        |
| V089 | T019 | 390px retry                              | VERIFIED             | mock-playwright-attempt-04.log / T019        |
| V090 | T019 | 768px idle                               | VERIFIED             | mock-playwright-attempt-04.log / T019        |
| V091 | T019 | 768px busy/failure                       | PARTIAL              | mock-playwright-attempt-04.log / T019        |
| V092 | T019 | 768px retry                              | VERIFIED             | mock-playwright-attempt-04.log / T019        |
| V093 | T019 | 1440px idle                              | VERIFIED             | mock-playwright-attempt-04.log / T019        |
| V094 | T019 | 1440px busy/failure                      | PARTIAL              | mock-playwright-attempt-04.log / T019        |
| V095 | T019 | 1440px retry                             | VERIFIED             | mock-playwright-attempt-04.log / T019        |
| V096 | T020 | 390px idle                               | FAILED               | mock-playwright-attempt-05.log / T020        |
| V097 | T020 | 390px busy/failure                       | VERIFIED             | mock-playwright-attempt-05.log / T020        |
| V098 | T020 | 390px retry                              | VERIFIED             | mock-playwright-attempt-05.log / T020        |
| V099 | T020 | 768px idle                               | FAILED               | mock-playwright-attempt-05.log / T020        |
| V100 | T020 | 768px busy/failure                       | VERIFIED             | mock-playwright-attempt-05.log / T020        |
| V101 | T020 | 768px retry                              | VERIFIED             | mock-playwright-attempt-05.log / T020        |
| V102 | T020 | 1440px idle                              | FAILED               | mock-playwright-attempt-05.log / T020        |
| V103 | T020 | 1440px busy/failure                      | VERIFIED             | mock-playwright-attempt-05.log / T020        |
| V104 | T020 | 1440px retry                             | VERIFIED             | mock-playwright-attempt-05.log / T020        |
| V105 | T021 | metadata failure                         | VERIFIED             | mock-playwright-attempt-06.log / T021        |
| V106 | T021 | missing selection                        | VERIFIED             | mock-playwright-attempt-06.log / T021        |
| V107 | T021 | preview failure                          | VERIFIED             | mock-playwright-attempt-06.log / T021        |
| V108 | T021 | reload                                   | VERIFIED             | mock-playwright-attempt-06.log / T021        |
| V109 | T022 | held metadata then exit                  | VERIFIED             | mock-playwright-attempt-04.log / T022        |
| V110 | T022 | held preview then exit                   | VERIFIED             | mock-playwright-attempt-04.log / T022        |
| V111 | T022 | same-parent B via parent                 | UNEXECUTED           | Gap T022                                     |
| V112 | T022 | different-parent B via parent            | UNEXECUTED           | Gap T022                                     |
| V113 | T022 | unrelated exit                           | UNEXECUTED           | Gap T022                                     |
| V114 | T023 | PDF                                      | VERIFIED             | mock-playwright-attempt-06.log / T023        |
| V115 | T023 | PNG                                      | VERIFIED             | mock-playwright-attempt-06.log / T023        |
| V116 | T023 | JPEG                                     | VERIFIED             | mock-playwright-attempt-06.log / T023        |
| V117 | T023 | text/plain                               | VERIFIED             | mock-playwright-attempt-06.log / T023        |
| V118 | T023 | ZIP                                      | VERIFIED             | mock-playwright-attempt-06.log / T023        |
| V119 | T024 | owner A                                  | VERIFIED             | integration-playwright-attempt-05.log / T024 |
| V120 | T024 | foreign B                                | VERIFIED             | integration-playwright-attempt-05.log / T024 |
| V121 | T024 | ADMIN browser                            | VERIFIED             | integration-playwright-attempt-05.log / T024 |
| V122 | T024 | ADMIN API                                | VERIFIED             | integration-playwright-attempt-05.log / T024 |
| V123 | T024 | linked STAFF                             | VERIFIED             | integration-playwright-attempt-05.log / T024 |
| V124 | T025 | commit                                   | PARTIAL              | native-tests-attempt-03.log / T025           |
| V125 | T025 | rollback                                 | PARTIAL              | native-tests-attempt-03.log / T025           |
| V126 | T026 | independent writer commit                | VERIFIED             | native-tests-attempt-03.log / T026           |
| V127 | T026 | independent writer rollback              | VERIFIED             | native-tests-attempt-03.log / T026           |
| V128 | T008 | disabled actor                           | VERIFIED             | api-attempt-06.log / T008                    |
| V129 | T008 | deleted actor                            | VERIFIED             | api-attempt-06.log / T008                    |
| V130 | T008 | expired session row with unexpired JWT   | VERIFIED             | api-attempt-06.log / T008                    |
| V131 | T008 | former USER with current STAFF role      | VERIFIED             | api-attempt-06.log / T008                    |
| V132 | T009 | foreign parent plus own child            | VERIFIED             | api-attempt-07.log / T009                    |
| V133 | T009 | foreign fileId query/body                | VERIFIED             | api-attempt-07.log / T009                    |
| V134 | T010 | unassigned employee                      | VERIFIED             | api-attempt-07.log / T010                    |
| V135 | T010 | removed assignment                       | VERIFIED             | api-attempt-07.log / T010                    |
| V136 | T010 | unrelated department                     | UNEXECUTED           | Gap T010                                     |
| V137 | T010 | former department head                   | VERIFIED             | api-attempt-07.log / T010                    |
| V138 | T018 | no filename extension                    | UNEXECUTED           | Gap T018                                     |
| V139 | T018 | multi-dot filename                       | UNEXECUTED           | Gap T018                                     |
| V140 | T019 | 639px                                    | PARTIAL              | mock-playwright-attempt-04.log / T019        |
| V141 | T019 | 640px                                    | PARTIAL              | mock-playwright-attempt-04.log / T019        |
| V142 | T020 | 639px                                    | FAILED               | mock-playwright-attempt-05.log / T020        |
| V143 | T020 | 640px                                    | FAILED               | mock-playwright-attempt-05.log / T020        |
| V144 | T022 | same-resource reload                     | UNEXECUTED           | Gap T022                                     |
| V145 | T022 | logout and independent B                 | UNEXECUTED           | Gap T022                                     |
| V146 | T026 | held metadata across committed writer    | VERIFIED             | native-tests-attempt-03.log / T026           |

## Coverage reconciliation

All 290 approved category rows remain mapped (202 applicable, 88 scoped N/A), with all ten categories and a case/edge/hypothesis crosswalk. Row evidence is scoped to the covered predicates in the final registers. For classifications within a case, follow the atomic evidence register.

| Row     | Category       | Case/hypothesis | Disposition                                       | Evidence                                                  |
| ------- | -------------- | --------------- | ------------------------------------------------- | --------------------------------------------------------- |
| M001-01 | Functional     | T001/H001       | Verified                                          | See T001 and api-attempt-06.log / retained API            |
| M001-02 | Negative       | T001/H001       | Verified                                          | See T001 and api-attempt-06.log / retained API            |
| M001-03 | Edge-case      | T001/H001       | Verified                                          | See T001 and api-attempt-06.log / retained API            |
| M001-04 | Security       | T001/H001       | Verified                                          | See T001 and api-attempt-06.log / retained API            |
| M001-05 | Abuse-case     | T001/H001       | Verified                                          | See T001 and api-attempt-06.log / retained API            |
| M001-06 | Data-integrity | T001/H001       | Verified                                          | See T001 and api-attempt-06.log / retained API            |
| M001-07 | Concurrency    | T001/H001       | N/A in approved scope                             | See T001 and api-attempt-06.log / retained API            |
| M001-08 | Recovery       | T001/H001       | N/A in approved scope                             | See T001 and api-attempt-06.log / retained API            |
| M001-09 | Accessibility  | T001/H001       | N/A in approved scope                             | See T001 and api-attempt-06.log / retained API            |
| M001-10 | Integration    | T001/H001       | Verified                                          | See T001 and api-attempt-06.log / retained API            |
| M002-01 | Functional     | T002/H002       | Verified                                          | See T002 and mock-playwright-attempt-03.log / P23-WEB-001 |
| M002-02 | Negative       | T002/H002       | Verified                                          | See T002 and mock-playwright-attempt-03.log / P23-WEB-001 |
| M002-03 | Edge-case      | T002/H002       | Verified                                          | See T002 and mock-playwright-attempt-03.log / P23-WEB-001 |
| M002-04 | Security       | T002/H002       | N/A in approved scope                             | See T002 and mock-playwright-attempt-03.log / P23-WEB-001 |
| M002-05 | Abuse-case     | T002/H002       | N/A in approved scope                             | See T002 and mock-playwright-attempt-03.log / P23-WEB-001 |
| M002-06 | Data-integrity | T002/H002       | N/A in approved scope                             | See T002 and mock-playwright-attempt-03.log / P23-WEB-001 |
| M002-07 | Concurrency    | T002/H002       | N/A in approved scope                             | See T002 and mock-playwright-attempt-03.log / P23-WEB-001 |
| M002-08 | Recovery       | T002/H002       | N/A in approved scope                             | See T002 and mock-playwright-attempt-03.log / P23-WEB-001 |
| M002-09 | Accessibility  | T002/H002       | Verified                                          | See T002 and mock-playwright-attempt-03.log / P23-WEB-001 |
| M002-10 | Integration    | T002/H002       | N/A in approved scope                             | See T002 and mock-playwright-attempt-03.log / P23-WEB-001 |
| M003-01 | Functional     | T003/H003       | Verified                                          | See T003 and mock-playwright-attempt-03.log / P23-WEB-006 |
| M003-02 | Negative       | T003/H003       | N/A in approved scope                             | See T003 and mock-playwright-attempt-03.log / P23-WEB-006 |
| M003-03 | Edge-case      | T003/H003       | Verified                                          | See T003 and mock-playwright-attempt-03.log / P23-WEB-006 |
| M003-04 | Security       | T003/H003       | N/A in approved scope                             | See T003 and mock-playwright-attempt-03.log / P23-WEB-006 |
| M003-05 | Abuse-case     | T003/H003       | N/A in approved scope                             | See T003 and mock-playwright-attempt-03.log / P23-WEB-006 |
| M003-06 | Data-integrity | T003/H003       | N/A in approved scope                             | See T003 and mock-playwright-attempt-03.log / P23-WEB-006 |
| M003-07 | Concurrency    | T003/H003       | Verified                                          | See T003 and mock-playwright-attempt-03.log / P23-WEB-006 |
| M003-08 | Recovery       | T003/H003       | Verified                                          | See T003 and mock-playwright-attempt-03.log / P23-WEB-006 |
| M003-09 | Accessibility  | T003/H003       | Verified                                          | See T003 and mock-playwright-attempt-03.log / P23-WEB-006 |
| M003-10 | Integration    | T003/H003       | N/A in approved scope                             | See T003 and mock-playwright-attempt-03.log / P23-WEB-006 |
| M004-01 | Functional     | T004/H004       | Verified                                          | See T004 and mock-playwright-attempt-03.log / P23-WEB-002 |
| M004-02 | Negative       | T004/H004       | Verified                                          | See T004 and mock-playwright-attempt-03.log / P23-WEB-002 |
| M004-03 | Edge-case      | T004/H004       | Verified                                          | See T004 and mock-playwright-attempt-03.log / P23-WEB-002 |
| M004-04 | Security       | T004/H004       | N/A in approved scope                             | See T004 and mock-playwright-attempt-03.log / P23-WEB-002 |
| M004-05 | Abuse-case     | T004/H004       | N/A in approved scope                             | See T004 and mock-playwright-attempt-03.log / P23-WEB-002 |
| M004-06 | Data-integrity | T004/H004       | Verified                                          | See T004 and mock-playwright-attempt-03.log / P23-WEB-002 |
| M004-07 | Concurrency    | T004/H004       | N/A in approved scope                             | See T004 and mock-playwright-attempt-03.log / P23-WEB-002 |
| M004-08 | Recovery       | T004/H004       | N/A in approved scope                             | See T004 and mock-playwright-attempt-03.log / P23-WEB-002 |
| M004-09 | Accessibility  | T004/H004       | Verified                                          | See T004 and mock-playwright-attempt-03.log / P23-WEB-002 |
| M004-10 | Integration    | T004/H004       | N/A in approved scope                             | See T004 and mock-playwright-attempt-03.log / P23-WEB-002 |
| M005-01 | Functional     | T005/H005       | Verified                                          | See T005 and mock-playwright-attempt-03.log / P23-WEB-003 |
| M005-02 | Negative       | T005/H005       | Verified                                          | See T005 and mock-playwright-attempt-03.log / P23-WEB-003 |
| M005-03 | Edge-case      | T005/H005       | Verified                                          | See T005 and mock-playwright-attempt-03.log / P23-WEB-003 |
| M005-04 | Security       | T005/H005       | N/A in approved scope                             | See T005 and mock-playwright-attempt-03.log / P23-WEB-003 |
| M005-05 | Abuse-case     | T005/H005       | Verified                                          | See T005 and mock-playwright-attempt-03.log / P23-WEB-003 |
| M005-06 | Data-integrity | T005/H005       | Verified                                          | See T005 and mock-playwright-attempt-03.log / P23-WEB-003 |
| M005-07 | Concurrency    | T005/H005       | N/A in approved scope                             | See T005 and mock-playwright-attempt-03.log / P23-WEB-003 |
| M005-08 | Recovery       | T005/H005       | N/A in approved scope                             | See T005 and mock-playwright-attempt-03.log / P23-WEB-003 |
| M005-09 | Accessibility  | T005/H005       | Verified                                          | See T005 and mock-playwright-attempt-03.log / P23-WEB-003 |
| M005-10 | Integration    | T005/H005       | N/A in approved scope                             | See T005 and mock-playwright-attempt-03.log / P23-WEB-003 |
| M006-01 | Functional     | T006/H006       | Verified                                          | See T006 and mock-playwright-attempt-03.log / P23-WEB-004 |
| M006-02 | Negative       | T006/H006       | Verified                                          | See T006 and mock-playwright-attempt-03.log / P23-WEB-004 |
| M006-03 | Edge-case      | T006/H006       | Verified                                          | See T006 and mock-playwright-attempt-03.log / P23-WEB-004 |
| M006-04 | Security       | T006/H006       | N/A in approved scope                             | See T006 and mock-playwright-attempt-03.log / P23-WEB-004 |
| M006-05 | Abuse-case     | T006/H006       | Verified                                          | See T006 and mock-playwright-attempt-03.log / P23-WEB-004 |
| M006-06 | Data-integrity | T006/H006       | Verified                                          | See T006 and mock-playwright-attempt-03.log / P23-WEB-004 |
| M006-07 | Concurrency    | T006/H006       | Verified                                          | See T006 and mock-playwright-attempt-03.log / P23-WEB-004 |
| M006-08 | Recovery       | T006/H006       | Verified                                          | See T006 and mock-playwright-attempt-03.log / P23-WEB-004 |
| M006-09 | Accessibility  | T006/H006       | Verified                                          | See T006 and mock-playwright-attempt-03.log / P23-WEB-004 |
| M006-10 | Integration    | T006/H006       | N/A in approved scope                             | See T006 and mock-playwright-attempt-03.log / P23-WEB-004 |
| M007-01 | Functional     | T007/H007       | Verified                                          | See T007 and mock-playwright-attempt-03.log / P23-WEB-005 |
| M007-02 | Negative       | T007/H007       | Verified                                          | See T007 and mock-playwright-attempt-03.log / P23-WEB-005 |
| M007-03 | Edge-case      | T007/H007       | Verified                                          | See T007 and mock-playwright-attempt-03.log / P23-WEB-005 |
| M007-04 | Security       | T007/H007       | N/A in approved scope                             | See T007 and mock-playwright-attempt-03.log / P23-WEB-005 |
| M007-05 | Abuse-case     | T007/H007       | Verified                                          | See T007 and mock-playwright-attempt-03.log / P23-WEB-005 |
| M007-06 | Data-integrity | T007/H007       | Verified                                          | See T007 and mock-playwright-attempt-03.log / P23-WEB-005 |
| M007-07 | Concurrency    | T007/H007       | N/A in approved scope                             | See T007 and mock-playwright-attempt-03.log / P23-WEB-005 |
| M007-08 | Recovery       | T007/H007       | N/A in approved scope                             | See T007 and mock-playwright-attempt-03.log / P23-WEB-005 |
| M007-09 | Accessibility  | T007/H007       | Verified                                          | See T007 and mock-playwright-attempt-03.log / P23-WEB-005 |
| M007-10 | Integration    | T007/H007       | N/A in approved scope                             | See T007 and mock-playwright-attempt-03.log / P23-WEB-005 |
| M008-01 | Functional     | T008/H008       | Verified                                          | See T008 and api-attempt-06.log / T008                    |
| M008-02 | Negative       | T008/H008       | Verified                                          | See T008 and api-attempt-06.log / T008                    |
| M008-03 | Edge-case      | T008/H008       | Verified                                          | See T008 and api-attempt-06.log / T008                    |
| M008-04 | Security       | T008/H008       | Verified                                          | See T008 and api-attempt-06.log / T008                    |
| M008-05 | Abuse-case     | T008/H008       | Verified                                          | See T008 and api-attempt-06.log / T008                    |
| M008-06 | Data-integrity | T008/H008       | Verified                                          | See T008 and api-attempt-06.log / T008                    |
| M008-07 | Concurrency    | T008/H008       | N/A in approved scope                             | See T008 and api-attempt-06.log / T008                    |
| M008-08 | Recovery       | T008/H008       | N/A in approved scope                             | See T008 and api-attempt-06.log / T008                    |
| M008-09 | Accessibility  | T008/H008       | N/A in approved scope                             | See T008 and api-attempt-06.log / T008                    |
| M008-10 | Integration    | T008/H008       | Verified                                          | See T008 and api-attempt-06.log / T008                    |
| M009-01 | Functional     | T009/H009       | Verified                                          | See T009 and api-attempt-07.log / T009                    |
| M009-02 | Negative       | T009/H009       | Verified                                          | See T009 and api-attempt-07.log / T009                    |
| M009-03 | Edge-case      | T009/H009       | Verified                                          | See T009 and api-attempt-07.log / T009                    |
| M009-04 | Security       | T009/H009       | Verified                                          | See T009 and api-attempt-07.log / T009                    |
| M009-05 | Abuse-case     | T009/H009       | Verified                                          | See T009 and api-attempt-07.log / T009                    |
| M009-06 | Data-integrity | T009/H009       | Verified                                          | See T009 and api-attempt-07.log / T009                    |
| M009-07 | Concurrency    | T009/H009       | N/A in approved scope                             | See T009 and api-attempt-07.log / T009                    |
| M009-08 | Recovery       | T009/H009       | N/A in approved scope                             | See T009 and api-attempt-07.log / T009                    |
| M009-09 | Accessibility  | T009/H009       | N/A in approved scope                             | See T009 and api-attempt-07.log / T009                    |
| M009-10 | Integration    | T009/H009       | Verified                                          | See T009 and api-attempt-07.log / T009                    |
| M010-01 | Functional     | T010/H010       | Partial evidence                                  | See T010 and api-attempt-07.log / T010                    |
| M010-02 | Negative       | T010/H010       | Partial evidence                                  | See T010 and api-attempt-07.log / T010                    |
| M010-03 | Edge-case      | T010/H010       | Partial evidence                                  | See T010 and api-attempt-07.log / T010                    |
| M010-04 | Security       | T010/H010       | Partial evidence                                  | See T010 and api-attempt-07.log / T010                    |
| M010-05 | Abuse-case     | T010/H010       | Partial evidence                                  | See T010 and api-attempt-07.log / T010                    |
| M010-06 | Data-integrity | T010/H010       | Partial evidence                                  | See T010 and api-attempt-07.log / T010                    |
| M010-07 | Concurrency    | T010/H010       | N/A in approved scope                             | See T010 and api-attempt-07.log / T010                    |
| M010-08 | Recovery       | T010/H010       | N/A in approved scope                             | See T010 and api-attempt-07.log / T010                    |
| M010-09 | Accessibility  | T010/H010       | N/A in approved scope                             | See T010 and api-attempt-07.log / T010                    |
| M010-10 | Integration    | T010/H010       | Partial evidence                                  | See T010 and api-attempt-07.log / T010                    |
| M011-01 | Functional     | T011/H011       | Partial evidence                                  | See T011 and api-attempt-07.log / T011                    |
| M011-02 | Negative       | T011/H011       | Partial evidence                                  | See T011 and api-attempt-07.log / T011                    |
| M011-03 | Edge-case      | T011/H011       | Partial evidence                                  | See T011 and api-attempt-07.log / T011                    |
| M011-04 | Security       | T011/H011       | Partial evidence                                  | See T011 and api-attempt-07.log / T011                    |
| M011-05 | Abuse-case     | T011/H011       | Partial evidence                                  | See T011 and api-attempt-07.log / T011                    |
| M011-06 | Data-integrity | T011/H011       | Partial evidence                                  | See T011 and api-attempt-07.log / T011                    |
| M011-07 | Concurrency    | T011/H011       | N/A in approved scope                             | See T011 and api-attempt-07.log / T011                    |
| M011-08 | Recovery       | T011/H011       | N/A in approved scope                             | See T011 and api-attempt-07.log / T011                    |
| M011-09 | Accessibility  | T011/H011       | N/A in approved scope                             | See T011 and api-attempt-07.log / T011                    |
| M011-10 | Integration    | T011/H011       | Partial evidence                                  | See T011 and api-attempt-07.log / T011                    |
| M012-01 | Functional     | T012/H012       | Verified                                          | See T012 and api-attempt-08.log / T012                    |
| M012-02 | Negative       | T012/H012       | Verified                                          | See T012 and api-attempt-08.log / T012                    |
| M012-03 | Edge-case      | T012/H012       | Verified                                          | See T012 and api-attempt-08.log / T012                    |
| M012-04 | Security       | T012/H012       | Verified                                          | See T012 and api-attempt-08.log / T012                    |
| M012-05 | Abuse-case     | T012/H012       | Verified                                          | See T012 and api-attempt-08.log / T012                    |
| M012-06 | Data-integrity | T012/H012       | Verified                                          | See T012 and api-attempt-08.log / T012                    |
| M012-07 | Concurrency    | T012/H012       | N/A in approved scope                             | See T012 and api-attempt-08.log / T012                    |
| M012-08 | Recovery       | T012/H012       | N/A in approved scope                             | See T012 and api-attempt-08.log / T012                    |
| M012-09 | Accessibility  | T012/H012       | N/A in approved scope                             | See T012 and api-attempt-08.log / T012                    |
| M012-10 | Integration    | T012/H012       | Verified                                          | See T012 and api-attempt-08.log / T012                    |
| M013-01 | Functional     | T013/H013       | Verified                                          | See T013 and api-attempt-07.log / T013                    |
| M013-02 | Negative       | T013/H013       | Verified                                          | See T013 and api-attempt-07.log / T013                    |
| M013-03 | Edge-case      | T013/H013       | Verified                                          | See T013 and api-attempt-07.log / T013                    |
| M013-04 | Security       | T013/H013       | Verified                                          | See T013 and api-attempt-07.log / T013                    |
| M013-05 | Abuse-case     | T013/H013       | Verified                                          | See T013 and api-attempt-07.log / T013                    |
| M013-06 | Data-integrity | T013/H013       | Verified                                          | See T013 and api-attempt-07.log / T013                    |
| M013-07 | Concurrency    | T013/H013       | N/A in approved scope                             | See T013 and api-attempt-07.log / T013                    |
| M013-08 | Recovery       | T013/H013       | N/A in approved scope                             | See T013 and api-attempt-07.log / T013                    |
| M013-09 | Accessibility  | T013/H013       | N/A in approved scope                             | See T013 and api-attempt-07.log / T013                    |
| M013-10 | Integration    | T013/H013       | Verified                                          | See T013 and api-attempt-07.log / T013                    |
| M014-01 | Functional     | T014/H014       | Partial evidence                                  | See T014 and api-attempt-06.log / T014                    |
| M014-02 | Negative       | T014/H014       | Partial evidence                                  | See T014 and api-attempt-06.log / T014                    |
| M014-03 | Edge-case      | T014/H014       | Partial evidence                                  | See T014 and api-attempt-06.log / T014                    |
| M014-04 | Security       | T014/H014       | Partial evidence                                  | See T014 and api-attempt-06.log / T014                    |
| M014-05 | Abuse-case     | T014/H014       | Partial evidence                                  | See T014 and api-attempt-06.log / T014                    |
| M014-06 | Data-integrity | T014/H014       | Partial evidence                                  | See T014 and api-attempt-06.log / T014                    |
| M014-07 | Concurrency    | T014/H014       | N/A in approved scope                             | See T014 and api-attempt-06.log / T014                    |
| M014-08 | Recovery       | T014/H014       | N/A in approved scope                             | See T014 and api-attempt-06.log / T014                    |
| M014-09 | Accessibility  | T014/H014       | N/A in approved scope                             | See T014 and api-attempt-06.log / T014                    |
| M014-10 | Integration    | T014/H014       | Partial evidence                                  | See T014 and api-attempt-06.log / T014                    |
| M015-01 | Functional     | T015/H015       | Verified                                          | See T015 and api-attempt-06.log / T015                    |
| M015-02 | Negative       | T015/H015       | Verified                                          | See T015 and api-attempt-06.log / T015                    |
| M015-03 | Edge-case      | T015/H015       | Verified                                          | See T015 and api-attempt-06.log / T015                    |
| M015-04 | Security       | T015/H015       | Verified                                          | See T015 and api-attempt-06.log / T015                    |
| M015-05 | Abuse-case     | T015/H015       | Verified                                          | See T015 and api-attempt-06.log / T015                    |
| M015-06 | Data-integrity | T015/H015       | Verified                                          | See T015 and api-attempt-06.log / T015                    |
| M015-07 | Concurrency    | T015/H015       | N/A in approved scope                             | See T015 and api-attempt-06.log / T015                    |
| M015-08 | Recovery       | T015/H015       | N/A in approved scope                             | See T015 and api-attempt-06.log / T015                    |
| M015-09 | Accessibility  | T015/H015       | N/A in approved scope                             | See T015 and api-attempt-06.log / T015                    |
| M015-10 | Integration    | T015/H015       | Verified                                          | See T015 and api-attempt-06.log / T015                    |
| M016-01 | Functional     | T016/H016       | Verified                                          | See T016 and api-attempt-06.log / T016                    |
| M016-02 | Negative       | T016/H016       | Verified                                          | See T016 and api-attempt-06.log / T016                    |
| M016-03 | Edge-case      | T016/H016       | Verified                                          | See T016 and api-attempt-06.log / T016                    |
| M016-04 | Security       | T016/H016       | Verified                                          | See T016 and api-attempt-06.log / T016                    |
| M016-05 | Abuse-case     | T016/H016       | Verified                                          | See T016 and api-attempt-06.log / T016                    |
| M016-06 | Data-integrity | T016/H016       | Verified                                          | See T016 and api-attempt-06.log / T016                    |
| M016-07 | Concurrency    | T016/H016       | Verified                                          | See T016 and api-attempt-06.log / T016                    |
| M016-08 | Recovery       | T016/H016       | Verified                                          | See T016 and api-attempt-06.log / T016                    |
| M016-09 | Accessibility  | T016/H016       | N/A in approved scope                             | See T016 and api-attempt-06.log / T016                    |
| M016-10 | Integration    | T016/H016       | Verified                                          | See T016 and api-attempt-06.log / T016                    |
| M017-01 | Functional     | T017/H017       | Verified                                          | See T017 and mock-playwright-attempt-05.log / T017        |
| M017-02 | Negative       | T017/H017       | Verified                                          | See T017 and mock-playwright-attempt-05.log / T017        |
| M017-03 | Edge-case      | T017/H017       | Verified                                          | See T017 and mock-playwright-attempt-05.log / T017        |
| M017-04 | Security       | T017/H017       | Verified                                          | See T017 and mock-playwright-attempt-05.log / T017        |
| M017-05 | Abuse-case     | T017/H017       | Verified                                          | See T017 and mock-playwright-attempt-05.log / T017        |
| M017-06 | Data-integrity | T017/H017       | N/A in approved scope                             | See T017 and mock-playwright-attempt-05.log / T017        |
| M017-07 | Concurrency    | T017/H017       | N/A in approved scope                             | See T017 and mock-playwright-attempt-05.log / T017        |
| M017-08 | Recovery       | T017/H017       | N/A in approved scope                             | See T017 and mock-playwright-attempt-05.log / T017        |
| M017-09 | Accessibility  | T017/H017       | Verified                                          | See T017 and mock-playwright-attempt-05.log / T017        |
| M017-10 | Integration    | T017/H017       | N/A in approved scope                             | See T017 and mock-playwright-attempt-05.log / T017        |
| M018-01 | Functional     | T018/H018       | Partial evidence                                  | See T018 and mock-playwright-attempt-02.log / T018        |
| M018-02 | Negative       | T018/H018       | Partial evidence                                  | See T018 and mock-playwright-attempt-02.log / T018        |
| M018-03 | Edge-case      | T018/H018       | Partial evidence                                  | See T018 and mock-playwright-attempt-02.log / T018        |
| M018-04 | Security       | T018/H018       | N/A in approved scope                             | See T018 and mock-playwright-attempt-02.log / T018        |
| M018-05 | Abuse-case     | T018/H018       | N/A in approved scope                             | See T018 and mock-playwright-attempt-02.log / T018        |
| M018-06 | Data-integrity | T018/H018       | N/A in approved scope                             | See T018 and mock-playwright-attempt-02.log / T018        |
| M018-07 | Concurrency    | T018/H018       | N/A in approved scope                             | See T018 and mock-playwright-attempt-02.log / T018        |
| M018-08 | Recovery       | T018/H018       | N/A in approved scope                             | See T018 and mock-playwright-attempt-02.log / T018        |
| M018-09 | Accessibility  | T018/H018       | Partial evidence                                  | See T018 and mock-playwright-attempt-02.log / T018        |
| M018-10 | Integration    | T018/H018       | N/A in approved scope                             | See T018 and mock-playwright-attempt-02.log / T018        |
| M019-01 | Functional     | T019/H019       | Partial evidence                                  | See T019 and mock-playwright-attempt-04.log / T019        |
| M019-02 | Negative       | T019/H019       | Partial evidence                                  | See T019 and mock-playwright-attempt-04.log / T019        |
| M019-03 | Edge-case      | T019/H019       | Partial evidence                                  | See T019 and mock-playwright-attempt-04.log / T019        |
| M019-04 | Security       | T019/H019       | N/A in approved scope                             | See T019 and mock-playwright-attempt-04.log / T019        |
| M019-05 | Abuse-case     | T019/H019       | Partial evidence                                  | See T019 and mock-playwright-attempt-04.log / T019        |
| M019-06 | Data-integrity | T019/H019       | N/A in approved scope                             | See T019 and mock-playwright-attempt-04.log / T019        |
| M019-07 | Concurrency    | T019/H019       | Partial evidence                                  | See T019 and mock-playwright-attempt-04.log / T019        |
| M019-08 | Recovery       | T019/H019       | Partial evidence                                  | See T019 and mock-playwright-attempt-04.log / T019        |
| M019-09 | Accessibility  | T019/H019       | Partial evidence                                  | See T019 and mock-playwright-attempt-04.log / T019        |
| M019-10 | Integration    | T019/H019       | N/A in approved scope                             | See T019 and mock-playwright-attempt-04.log / T019        |
| M020-01 | Functional     | T020/H020       | Partial evidence                                  | See T020 and mock-playwright-attempt-05.log / T020        |
| M020-02 | Negative       | T020/H020       | Partial evidence                                  | See T020 and mock-playwright-attempt-05.log / T020        |
| M020-03 | Edge-case      | T020/H020       | Partial evidence                                  | See T020 and mock-playwright-attempt-05.log / T020        |
| M020-04 | Security       | T020/H020       | N/A in approved scope                             | See T020 and mock-playwright-attempt-05.log / T020        |
| M020-05 | Abuse-case     | T020/H020       | Partial evidence                                  | See T020 and mock-playwright-attempt-05.log / T020        |
| M020-06 | Data-integrity | T020/H020       | N/A in approved scope                             | See T020 and mock-playwright-attempt-05.log / T020        |
| M020-07 | Concurrency    | T020/H020       | Partial evidence                                  | See T020 and mock-playwright-attempt-05.log / T020        |
| M020-08 | Recovery       | T020/H020       | Partial evidence                                  | See T020 and mock-playwright-attempt-05.log / T020        |
| M020-09 | Accessibility  | T020/H020       | Failed mandatory focus; other checks per register | See T020 and mock-playwright-attempt-05.log / T020        |
| M020-10 | Integration    | T020/H020       | N/A in approved scope                             | See T020 and mock-playwright-attempt-05.log / T020        |
| M021-01 | Functional     | T021/H021       | Verified                                          | See T021 and mock-playwright-attempt-06.log / T021        |
| M021-02 | Negative       | T021/H021       | Verified                                          | See T021 and mock-playwright-attempt-06.log / T021        |
| M021-03 | Edge-case      | T021/H021       | Verified                                          | See T021 and mock-playwright-attempt-06.log / T021        |
| M021-04 | Security       | T021/H021       | Verified                                          | See T021 and mock-playwright-attempt-06.log / T021        |
| M021-05 | Abuse-case     | T021/H021       | Verified                                          | See T021 and mock-playwright-attempt-06.log / T021        |
| M021-06 | Data-integrity | T021/H021       | Verified                                          | See T021 and mock-playwright-attempt-06.log / T021        |
| M021-07 | Concurrency    | T021/H021       | Verified                                          | See T021 and mock-playwright-attempt-06.log / T021        |
| M021-08 | Recovery       | T021/H021       | Verified                                          | See T021 and mock-playwright-attempt-06.log / T021        |
| M021-09 | Accessibility  | T021/H021       | Verified                                          | See T021 and mock-playwright-attempt-06.log / T021        |
| M021-10 | Integration    | T021/H021       | N/A in approved scope                             | See T021 and mock-playwright-attempt-06.log / T021        |
| M022-01 | Functional     | T022/H022       | Partial evidence                                  | See T022 and mock-playwright-attempt-04.log / T022        |
| M022-02 | Negative       | T022/H022       | Partial evidence                                  | See T022 and mock-playwright-attempt-04.log / T022        |
| M022-03 | Edge-case      | T022/H022       | Partial evidence                                  | See T022 and mock-playwright-attempt-04.log / T022        |
| M022-04 | Security       | T022/H022       | Partial evidence                                  | See T022 and mock-playwright-attempt-04.log / T022        |
| M022-05 | Abuse-case     | T022/H022       | Partial evidence                                  | See T022 and mock-playwright-attempt-04.log / T022        |
| M022-06 | Data-integrity | T022/H022       | Partial evidence                                  | See T022 and mock-playwright-attempt-04.log / T022        |
| M022-07 | Concurrency    | T022/H022       | Partial evidence                                  | See T022 and mock-playwright-attempt-04.log / T022        |
| M022-08 | Recovery       | T022/H022       | Partial evidence                                  | See T022 and mock-playwright-attempt-04.log / T022        |
| M022-09 | Accessibility  | T022/H022       | Partial evidence                                  | See T022 and mock-playwright-attempt-04.log / T022        |
| M022-10 | Integration    | T022/H022       | N/A in approved scope                             | See T022 and mock-playwright-attempt-04.log / T022        |
| M023-01 | Functional     | T023/H023       | Partial evidence                                  | See T023 and mock-playwright-attempt-06.log / T023        |
| M023-02 | Negative       | T023/H023       | Partial evidence                                  | See T023 and mock-playwright-attempt-06.log / T023        |
| M023-03 | Edge-case      | T023/H023       | Partial evidence                                  | See T023 and mock-playwright-attempt-06.log / T023        |
| M023-04 | Security       | T023/H023       | N/A in approved scope                             | See T023 and mock-playwright-attempt-06.log / T023        |
| M023-05 | Abuse-case     | T023/H023       | Partial evidence                                  | See T023 and mock-playwright-attempt-06.log / T023        |
| M023-06 | Data-integrity | T023/H023       | Partial evidence                                  | See T023 and mock-playwright-attempt-06.log / T023        |
| M023-07 | Concurrency    | T023/H023       | N/A in approved scope                             | See T023 and mock-playwright-attempt-06.log / T023        |
| M023-08 | Recovery       | T023/H023       | Partial evidence                                  | See T023 and mock-playwright-attempt-06.log / T023        |
| M023-09 | Accessibility  | T023/H023       | Partial evidence                                  | See T023 and mock-playwright-attempt-06.log / T023        |
| M023-10 | Integration    | T023/H023       | N/A in approved scope                             | See T023 and mock-playwright-attempt-06.log / T023        |
| M024-01 | Functional     | T024/H024       | Verified                                          | See T024 and integration-playwright-attempt-05.log / T024 |
| M024-02 | Negative       | T024/H024       | Verified                                          | See T024 and integration-playwright-attempt-05.log / T024 |
| M024-03 | Edge-case      | T024/H024       | Verified                                          | See T024 and integration-playwright-attempt-05.log / T024 |
| M024-04 | Security       | T024/H024       | Verified                                          | See T024 and integration-playwright-attempt-05.log / T024 |
| M024-05 | Abuse-case     | T024/H024       | Verified                                          | See T024 and integration-playwright-attempt-05.log / T024 |
| M024-06 | Data-integrity | T024/H024       | Verified                                          | See T024 and integration-playwright-attempt-05.log / T024 |
| M024-07 | Concurrency    | T024/H024       | N/A in approved scope                             | See T024 and integration-playwright-attempt-05.log / T024 |
| M024-08 | Recovery       | T024/H024       | N/A in approved scope                             | See T024 and integration-playwright-attempt-05.log / T024 |
| M024-09 | Accessibility  | T024/H024       | Verified                                          | See T024 and integration-playwright-attempt-05.log / T024 |
| M024-10 | Integration    | T024/H024       | Verified                                          | See T024 and integration-playwright-attempt-05.log / T024 |
| M025-01 | Functional     | T025/H025       | Partial evidence                                  | See T025 and native-tests-attempt-03.log / T025           |
| M025-02 | Negative       | T025/H025       | Partial evidence                                  | See T025 and native-tests-attempt-03.log / T025           |
| M025-03 | Edge-case      | T025/H025       | Partial evidence                                  | See T025 and native-tests-attempt-03.log / T025           |
| M025-04 | Security       | T025/H025       | Partial evidence                                  | See T025 and native-tests-attempt-03.log / T025           |
| M025-05 | Abuse-case     | T025/H025       | Partial evidence                                  | See T025 and native-tests-attempt-03.log / T025           |
| M025-06 | Data-integrity | T025/H025       | Partial evidence                                  | See T025 and native-tests-attempt-03.log / T025           |
| M025-07 | Concurrency    | T025/H025       | Partial evidence                                  | See T025 and native-tests-attempt-03.log / T025           |
| M025-08 | Recovery       | T025/H025       | Partial evidence                                  | See T025 and native-tests-attempt-03.log / T025           |
| M025-09 | Accessibility  | T025/H025       | N/A in approved scope                             | See T025 and native-tests-attempt-03.log / T025           |
| M025-10 | Integration    | T025/H025       | Partial evidence                                  | See T025 and native-tests-attempt-03.log / T025           |
| M026-01 | Functional     | T026/H026       | Partial evidence                                  | See T026 and native-tests-attempt-03.log / T026           |
| M026-02 | Negative       | T026/H026       | Partial evidence                                  | See T026 and native-tests-attempt-03.log / T026           |
| M026-03 | Edge-case      | T026/H026       | Partial evidence                                  | See T026 and native-tests-attempt-03.log / T026           |
| M026-04 | Security       | T026/H026       | Partial evidence                                  | See T026 and native-tests-attempt-03.log / T026           |
| M026-05 | Abuse-case     | T026/H026       | Partial evidence                                  | See T026 and native-tests-attempt-03.log / T026           |
| M026-06 | Data-integrity | T026/H026       | Partial evidence                                  | See T026 and native-tests-attempt-03.log / T026           |
| M026-07 | Concurrency    | T026/H026       | Partial evidence                                  | See T026 and native-tests-attempt-03.log / T026           |
| M026-08 | Recovery       | T026/H026       | Partial evidence                                  | See T026 and native-tests-attempt-03.log / T026           |
| M026-09 | Accessibility  | T026/H026       | N/A in approved scope                             | See T026 and native-tests-attempt-03.log / T026           |
| M026-10 | Integration    | T026/H026       | Partial evidence                                  | See T026 and native-tests-attempt-03.log / T026           |
| M027-01 | Functional     | T027/H027       | Contract-deferred                                 | See T027 and PG-052-C001                                  |
| M027-02 | Negative       | T027/H027       | Contract-deferred                                 | See T027 and PG-052-C001                                  |
| M027-03 | Edge-case      | T027/H027       | Contract-deferred                                 | See T027 and PG-052-C001                                  |
| M027-04 | Security       | T027/H027       | Contract-deferred                                 | See T027 and PG-052-C001                                  |
| M027-05 | Abuse-case     | T027/H027       | Contract-deferred                                 | See T027 and PG-052-C001                                  |
| M027-06 | Data-integrity | T027/H027       | Contract-deferred                                 | See T027 and PG-052-C001                                  |
| M027-07 | Concurrency    | T027/H027       | N/A in approved scope                             | See T027 and PG-052-C001                                  |
| M027-08 | Recovery       | T027/H027       | N/A in approved scope                             | See T027 and PG-052-C001                                  |
| M027-09 | Accessibility  | T027/H027       | N/A in approved scope                             | See T027 and PG-052-C001                                  |
| M027-10 | Integration    | T027/H027       | N/A in approved scope                             | See T027 and PG-052-C001                                  |
| M028-01 | Functional     | T028/H028       | Contract-deferred                                 | See T028 and PG-052-C002                                  |
| M028-02 | Negative       | T028/H028       | Contract-deferred                                 | See T028 and PG-052-C002                                  |
| M028-03 | Edge-case      | T028/H028       | Contract-deferred                                 | See T028 and PG-052-C002                                  |
| M028-04 | Security       | T028/H028       | Contract-deferred                                 | See T028 and PG-052-C002                                  |
| M028-05 | Abuse-case     | T028/H028       | Contract-deferred                                 | See T028 and PG-052-C002                                  |
| M028-06 | Data-integrity | T028/H028       | Contract-deferred                                 | See T028 and PG-052-C002                                  |
| M028-07 | Concurrency    | T028/H028       | Contract-deferred                                 | See T028 and PG-052-C002                                  |
| M028-08 | Recovery       | T028/H028       | N/A in approved scope                             | See T028 and PG-052-C002                                  |
| M028-09 | Accessibility  | T028/H028       | N/A in approved scope                             | See T028 and PG-052-C002                                  |
| M028-10 | Integration    | T028/H028       | N/A in approved scope                             | See T028 and PG-052-C002                                  |
| M029-01 | Functional     | T029/H029       | Contract-deferred                                 | See T029 and PG-052-C003                                  |
| M029-02 | Negative       | T029/H029       | Contract-deferred                                 | See T029 and PG-052-C003                                  |
| M029-03 | Edge-case      | T029/H029       | Contract-deferred                                 | See T029 and PG-052-C003                                  |
| M029-04 | Security       | T029/H029       | Contract-deferred                                 | See T029 and PG-052-C003                                  |
| M029-05 | Abuse-case     | T029/H029       | Contract-deferred                                 | See T029 and PG-052-C003                                  |
| M029-06 | Data-integrity | T029/H029       | Contract-deferred                                 | See T029 and PG-052-C003                                  |
| M029-07 | Concurrency    | T029/H029       | Contract-deferred                                 | See T029 and PG-052-C003                                  |
| M029-08 | Recovery       | T029/H029       | Contract-deferred                                 | See T029 and PG-052-C003                                  |
| M029-09 | Accessibility  | T029/H029       | N/A in approved scope                             | See T029 and PG-052-C003                                  |
| M029-10 | Integration    | T029/H029       | N/A in approved scope                             | See T029 and PG-052-C003                                  |

## Edge row reconciliation

| Edge | Case | Outcome  | Observed boundary and remaining evidence                                                                                                                                                                                                         |
| ---- | ---- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| E001 | T001 | PASS     | Original checked route, role lanes, complete DTO and duplicate predicates executed.                                                                                                                                                              |
| E002 | T002 | PASS     | All three retained viewport registrations passed with original viewport and screenshot semantics.                                                                                                                                                |
| E003 | T003 | PASS     | Original metadata and file gates passed.                                                                                                                                                                                                         |
| E004 | T004 | PASS     | Original unsupported preview and download path passed.                                                                                                                                                                                           |
| E005 | T005 | PASS     | Original trimmed Unicode and 2,000-unit keyboard guards passed.                                                                                                                                                                                  |
| E006 | T006 | PASS     | Original failed-download recovery passed.                                                                                                                                                                                                        |
| E007 | T007 | PASS     | Original keyboard approval and persisted-status response simulation passed.                                                                                                                                                                      |
| E008 | T008 | PASS     | Independent endpoints, inactive/deleted users, expired JWT/session, revoked and mismatched session, current role and permitted touch.                                                                                                            |
| E009 | T009 | PASS     | Both mismatched child routes, separate foreign parent, and manipulated query/body identity values.                                                                                                                                               |
| E010 | T010 | PARTIAL  | Owner order, latest own review, exclusion of foreign note, alternate STAFF projection and removed/former authority verified. No distinct unrelated-department actor and incomplete broad DTO exclusion inventory.                                |
| E011 | T011 | PARTIAL  | Linked lifecycle matrix and standalone planned admission, hidden/missing/unshared child denials and cancellation verified. Metadata projection was not separately captured for every denied child condition.                                     |
| E012 | T012 | PASS     | Exact parser, legal and illegal ID boundaries and independent validation/persistence checks.                                                                                                                                                     |
| E013 | T013 | PASS     | Five harmless MIME types, binary bytes, exact length and header comparisons, filename encoding and independent protected-state checks.                                                                                                           |
| E014 | T014 | PARTIAL  | F1/F2 stored review, actor, exact submitted note, timestamp and attributed audits verified. Full response review DTO and assignment/request/sent-actor preservation comparisons remain incomplete.                                               |
| E015 | T015 | PASS     | Same/conflicting replay, invalid note, hidden and cancelled lanes compare exact independent snapshots.                                                                                                                                           |
| E016 | T016 | PASS     | Real late insert, 500 incident, review and success history rollback, exact state snapshots, then one successful retry.                                                                                                                           |
| E017 | T017 | PASS     | Real portal entry by role, valid/absent/malformed child and denied business request suppression checked.                                                                                                                                         |
| E018 | T018 | PARTIAL  | Nine dimensions and document overflow, actual sequential Back/download keyboard actions. Date, review presentation, modal footprint and computed grid expectations are incomplete.                                                               |
| E019 | T019 | PARTIAL  | Five independent widths, exact idle focus and failed-submission retry. Live busy Escape/suppression, focus trap and post-dismissal toolbar action remain unverified.                                                                             |
| E020 | T020 | FAIL     | Exact opener focus failed at all five tested widths. Independent held busy, failure, value preservation and keyboard retry lanes continued. Focus-trap and post-dismissal toolbar coverage incomplete.                                           |
| E021 | T021 | PASS     | Metadata failure and exact fallback route, preview failure, actual reload requests, bounded absence and no writes.                                                                                                                               |
| E022 | T022 | PARTIAL  | Actual abort and positive obsolete preview delivery/URL revocation on parent-list navigation. Same/different parent B, unrelated exit, same-resource reload and account teardown remain incomplete.                                              |
| E023 | T023 | PARTIAL  | Five real mocked MIME payload downloads, filename checks, preview eligibility and observed download URL revocation. Failure re-enable executed under retained T006, which is a separate case; this selection did not repeat the recovery oracle. |
| E024 | T024 | PASS     | Hard exact preview Blob/download/persisted byte checks, hash, attributed review, paired receipts and actual separate ADMIN and foreign/linked STAFF denials.                                                                                     |
| E025 | T025 | PARTIAL  | Actual order, isolation, identity, contention, commit and rollback verified. The broader protected-state invariant lacks a full equivalent assurance for other assignment/request/history populations.                                           |
| E026 | T026 | PARTIAL  | Same-transaction Repeatable Read, independently seeded exact ordered held/fresh results and F1/F2 bytes and association verified. Production trace records completion order; a separate dispatch ordinal is absent.                              |
| E027 | T027 | DEFERRED | Cross-request file provenance.                                                                                                                                                                                                                   |
| E028 | T028 | DEFERRED | Cross-request version pinning.                                                                                                                                                                                                                   |
| E029 | T029 | DEFERRED | Latest-review tie and post-commit acknowledgement.                                                                                                                                                                                               |

## Gates, incident, and custody

Refer to the execution and regression reports for provider logs, artifacts, SHA-256 manifests and exact path scope. PG-028 remains OPEN with no probe. Phase 2.2 reporting closes with recorded failures and incomplete mandatory evidence. PG-053 and Phase 3 are outside this work.
