# PG-056 Final Verification

21 implementable unique cases: **20 PASS, 1 FAIL, 0 PARTIAL, 0 INTERMITTENT, 0 environment-blocked**. Two additional cases are contract-blocked. The 45 registered primary selections reconcile to **44 passing and one failing** when the nested T003 selection is counted independently. The T003 parent exit 1 remains recorded with its two reproduced unrelated sibling failures.

**91 scored assertions**: 89 verified and two deferred. **90 required runtime variant families**: 89 verified and one failed. V052 fails because the retained T012 case includes the exact heading assertion before its control checks. The approved A045–A048 predicates subsequently ran in the independent 390 px support lane and are verified. The retained exact heading remains failing and was not silently absorbed into the atomic count.

| Case | Family                           | Final             | Evidence                                                                                                                          |
| ---- | -------------------------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| T001 | Field validation                 | PASS              | [T001-attempt-02](evidence/T001-attempt-02.txt)                                                                                   |
| T002 | Server profile helper            | PASS              | [api-attempt-03](evidence/api-attempt-03.txt)                                                                                     |
| T003 | Password policy                  | PASS              | [T003-attempt-06](evidence/T003-attempt-06.txt)                                                                                   |
| T004 | Malformed JSON                   | PASS              | [T004-attempt-05](evidence/T004-attempt-05.txt)                                                                                   |
| T005 | Public admission and fixed role  | PASS              | [api-registration-final](evidence/api-registration-final.txt)                                                                     |
| T006 | Email rules                      | PASS              | [api-registration-final](evidence/api-registration-final.txt)                                                                     |
| T007 | Server profile rules             | PASS              | [api-registration-final](evidence/api-registration-final.txt)                                                                     |
| T008 | Duplicate identity               | PASS              | [api-registration-final](evidence/api-registration-final.txt)                                                                     |
| T009 | Credential and session lifecycle | PASS              | [T009-credential-log-observer](evidence/T009-credential-log-observer.txt)                                                         |
| T010 | Rate limit                       | PASS              | [api-registration-final](evidence/api-registration-final.txt)                                                                     |
| T011 | Session failure integrity        | PASS              | [T011-credential-log-observer](evidence/T011-credential-log-observer.txt)                                                         |
| T012 | Controls and link                | FAIL              | [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt) and [retained failure](evidence/mock-failure-details.txt) |
| T013 | Focus and form validation        | PASS              | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                             |
| T014 | Normalization and boundaries     | PASS              | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                             |
| T015 | Pending and recovery             | PASS              | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                             |
| T016 | Malformed successful payload     | PASS              | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                             |
| T017 | Stored-session admission         | PASS              | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                             |
| T018 | Responsive keyboard and language | PASS              | [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)                                                           |
| T019 | Stale session and teardown       | PASS              | [mock-epoch-attempt-final](evidence/mock-epoch-attempt-final.txt)                                                                 |
| T020 | Real browser registration        | PASS              | [rewrite-state-attempt-final](evidence/rewrite-state-attempt-final.txt)                                                           |
| T021 | Unique-index contention          | PASS              | [native-attempt-04](evidence/native-attempt-04.txt)                                                                               |
| T022 | Duplicate disclosure             | CONTRACT-DEFERRED | PG-056-C001                                                                                                                       |
| T023 | Post-commit recovery             | CONTRACT-DEFERRED | PG-056-C002                                                                                                                       |

## Scored assertion register

| ID   | Case | Approved predicate                                                                        | Outcome  | Evidence                                                                  |
| ---- | ---- | ----------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------- |
| A001 | T001 | valid input returns empty errors                                                          | VERIFIED | [T001-attempt-02](evidence/T001-attempt-02.txt)                           |
| A002 | T001 | invalid fields produce localized field errors                                             | VERIFIED | [T001-attempt-02](evidence/T001-attempt-02.txt)                           |
| A003 | T001 | UTF-8 overflow flagged                                                                    | VERIFIED | [T001-attempt-02](evidence/T001-attempt-02.txt)                           |
| A004 | T002 | valid profile accepted                                                                    | VERIFIED | [api-attempt-03](evidence/api-attempt-03.txt)                             |
| A005 | T002 | invalid name rejected                                                                     | VERIFIED | [api-attempt-03](evidence/api-attempt-03.txt)                             |
| A006 | T002 | invalid contact rejected                                                                  | VERIFIED | [api-attempt-03](evidence/api-attempt-03.txt)                             |
| A007 | T003 | weak input returns 400                                                                    | VERIFIED | [T003-attempt-06](evidence/T003-attempt-06.txt)                           |
| A008 | T003 | policy message is exact                                                                   | VERIFIED | [T003-attempt-06](evidence/T003-attempt-06.txt)                           |
| A009 | T003 | invalid attempts create zero users                                                        | VERIFIED | [T003-attempt-06](evidence/T003-attempt-06.txt)                           |
| A010 | T003 | valid attempt returns 201                                                                 | VERIFIED | [T003-attempt-06](evidence/T003-attempt-06.txt)                           |
| A011 | T003 | related-state delta equals expected success only                                          | VERIFIED | [T003-attempt-06](evidence/T003-attempt-06.txt)                           |
| A012 | T004 | broken JSON returns HTTP 400 with Invalid JSON                                            | VERIFIED | [T004-attempt-05](evidence/T004-attempt-05.txt)                           |
| A013 | T004 | response safe error projection                                                            | VERIFIED | [T004-attempt-05](evidence/T004-attempt-05.txt)                           |
| A014 | T004 | protected populations unchanged                                                           | VERIFIED | [T004-attempt-05](evidence/T004-attempt-05.txt)                           |
| A090 | T004 | JSON array returns HTTP 400 with Provide a valid email address                            | VERIFIED | [T004-attempt-05](evidence/T004-attempt-05.txt)                           |
| A091 | T004 | JSON above the applicable parser limit returns HTTP 413 with Request payload is too large | VERIFIED | [T004-attempt-05](evidence/T004-attempt-05.txt)                           |
| A015 | T005 | register returns 201                                                                      | VERIFIED | [api-registration-final](evidence/api-registration-final.txt)             |
| A016 | T005 | persisted role USER                                                                       | VERIFIED | [api-registration-final](evidence/api-registration-final.txt)             |
| A017 | T005 | account active and undeleted                                                              | VERIFIED | [api-registration-final](evidence/api-registration-final.txt)             |
| A018 | T005 | no foreign linkage or role grants                                                         | VERIFIED | [api-registration-final](evidence/api-registration-final.txt)             |
| A019 | T005 | existing actors and sessions unchanged                                                    | VERIFIED | [api-registration-final](evidence/api-registration-final.txt)             |
| A020 | T006 | trimmed lowercased email persisted                                                        | VERIFIED | [api-registration-final](evidence/api-registration-final.txt)             |
| A021 | T006 | invalid syntax returns 400                                                                | VERIFIED | [api-registration-final](evidence/api-registration-final.txt)             |
| A022 | T006 | invalid requests preserve protected state                                                 | VERIFIED | [api-registration-final](evidence/api-registration-final.txt)             |
| A023 | T007 | trimmed profile stored verbatim                                                           | VERIFIED | [api-registration-final](evidence/api-registration-final.txt)             |
| A024 | T007 | unsupported inputs return 400                                                             | VERIFIED | [api-registration-final](evidence/api-registration-final.txt)             |
| A025 | T007 | invalid requests preserve protected state                                                 | VERIFIED | [api-registration-final](evidence/api-registration-final.txt)             |
| A026 | T008 | returns 409 Email is already registered                                                   | VERIFIED | [api-registration-final](evidence/api-registration-final.txt)             |
| A027 | T008 | complete protected-state equality                                                         | VERIFIED | [api-registration-final](evidence/api-registration-final.txt)             |
| A028 | T009 | public DTO contains no hash or stored secret                                              | VERIFIED | [T009-credential-log-observer](evidence/T009-credential-log-observer.txt) |
| A029 | T009 | stored scrypt digest independently matches exact raw password                             | VERIFIED | [T009-credential-log-observer](evidence/T009-credential-log-observer.txt) |
| A030 | T009 | same password for two accounts uses distinct salts                                        | VERIFIED | [T009-credential-log-observer](evidence/T009-credential-log-observer.txt) |
| A031 | T009 | exactly one linked session and refresh row per registration                               | VERIFIED | [T009-credential-log-observer](evidence/T009-credential-log-observer.txt) |
| A032 | T009 | refresh digest matches SHA-256 of issued token                                            | VERIFIED | [T009-credential-log-observer](evidence/T009-credential-log-observer.txt) |
| A033 | T009 | access token maps to new account                                                          | VERIFIED | [T009-credential-log-observer](evidence/T009-credential-log-observer.txt) |
| A034 | T009 | correct password logs in                                                                  | VERIFIED | [T009-credential-log-observer](evidence/T009-credential-log-observer.txt) |
| A035 | T009 | wrong password denied                                                                     | VERIFIED | [T009-credential-log-observer](evidence/T009-credential-log-observer.txt) |
| A036 | T010 | first ten requests enter validator                                                        | VERIFIED | [api-registration-final](evidence/api-registration-final.txt)             |
| A037 | T010 | eleventh returns 429 with positive Retry-After                                            | VERIFIED | [api-registration-final](evidence/api-registration-final.txt)             |
| A038 | T010 | no domain writes                                                                          | VERIFIED | [api-registration-final](evidence/api-registration-final.txt)             |
| A039 | T010 | fresh window permits validation                                                           | VERIFIED | [api-registration-final](evidence/api-registration-final.txt)             |
| A040 | T011 | failure returns sanitized 500                                                             | VERIFIED | [T011-credential-log-observer](evidence/T011-credential-log-observer.txt) |
| A041 | T011 | user remains committed                                                                    | VERIFIED | [T011-credential-log-observer](evidence/T011-credential-log-observer.txt) |
| A042 | T011 | session and nested refresh rows absent                                                    | VERIFIED | [T011-credential-log-observer](evidence/T011-credential-log-observer.txt) |
| A043 | T011 | unrelated state unchanged                                                                 | VERIFIED | [T011-credential-log-observer](evidence/T011-credential-log-observer.txt) |
| A044 | T011 | valid subsequent login establishes its own session                                        | VERIFIED | [T011-credential-log-observer](evidence/T011-credential-log-observer.txt) |
| A045 | T012 | five labelled inputs visible                                                              | VERIFIED | [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)   |
| A046 | T012 | required attributes present                                                               | VERIFIED | [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)   |
| A047 | T012 | password controls toggle types                                                            | VERIFIED | [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)   |
| A048 | T012 | Login navigation available                                                                | VERIFIED | [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)   |
| A049 | T013 | invalid submission focuses first invalid field                                            | VERIFIED | [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| A050 | T013 | field error matches expected copy                                                         | VERIFIED | [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| A051 | T013 | no registration submission observed                                                       | VERIFIED | [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| A052 | T014 | supported name boundaries submit                                                          | VERIFIED | [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| A053 | T014 | client mobile normalization preserves eligible digits                                     | VERIFIED | [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| A054 | T014 | email cap enforced                                                                        | VERIFIED | [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| A055 | T014 | exact password preserved                                                                  | VERIFIED | [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| A056 | T014 | confirmation mismatch corrected                                                           | VERIFIED | [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| A057 | T015 | Enter submits once during controlled hold                                                 | VERIFIED | [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| A058 | T015 | disabled state visible                                                                    | VERIFIED | [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| A059 | T015 | 400 or 500 or network failure preserves values and supports corrected retry               | VERIFIED | [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| A060 | T015 | 429 leaves route and session unchanged                                                    | VERIFIED | [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| A061 | T016 | invalid response shape does not establish session                                         | VERIFIED | [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| A062 | T016 | route stays register                                                                      | VERIFIED | [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| A063 | T017 | current USER redirects to correct client destination                                      | VERIFIED | [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| A064 | T017 | workforce roles redirect to module                                                        | VERIFIED | [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| A065 | T017 | 401 clears stored session and shows form                                                  | VERIFIED | [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| A066 | T017 | 503 offers retry                                                                          | VERIFIED | [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| A067 | T017 | retry reconciles current actor                                                            | VERIFIED | [mock-attempt-final](evidence/mock-attempt-final.txt)                     |
| A068 | T018 | measured layout fits viewport                                                             | VERIFIED | [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)   |
| A069 | T018 | all required controls reachable by keyboard                                               | VERIFIED | [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)   |
| A070 | T018 | visibility toggle retains usable keyboard focus                                           | VERIFIED | [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)   |
| A071 | T018 | language selection localizes form                                                         | VERIFIED | [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)   |
| A072 | T018 | associated errors expose accessible relationship                                          | VERIFIED | [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)   |
| A073 | T019 | obsolete session-check response is delivered                                              | VERIFIED | [mock-epoch-attempt-final](evidence/mock-epoch-attempt-final.txt)         |
| A074 | T019 | departed registration page does not redirect from obsolete result                         | VERIFIED | [mock-epoch-attempt-final](evidence/mock-epoch-attempt-final.txt)         |
| A075 | T019 | registration request lifecycle separately observed                                        | VERIFIED | [mock-epoch-attempt-final](evidence/mock-epoch-attempt-final.txt)         |
| A076 | T019 | superseded registration response cannot replace current tokens                            | VERIFIED | [mock-epoch-attempt-final](evidence/mock-epoch-attempt-final.txt)         |
| A077 | T020 | real Express POST receipt matches browser correlation                                     | VERIFIED | [rewrite-state-attempt-final](evidence/rewrite-state-attempt-final.txt)   |
| A078 | T020 | 201 yields intended route                                                                 | VERIFIED | [rewrite-state-attempt-final](evidence/rewrite-state-attempt-final.txt)   |
| A079 | T020 | independent User Session RefreshToken rows linked                                         | VERIFIED | [rewrite-state-attempt-final](evidence/rewrite-state-attempt-final.txt)   |
| A080 | T020 | sessionStorage-only persistence                                                           | VERIFIED | [rewrite-state-attempt-final](evidence/rewrite-state-attempt-final.txt)   |
| A081 | T020 | duplicate retry rejected without writes                                                   | VERIFIED | [rewrite-state-attempt-final](evidence/rewrite-state-attempt-final.txt)   |
| A082 | T020 | current account resolves through actual rewrite                                           | VERIFIED | [rewrite-state-attempt-final](evidence/rewrite-state-attempt-final.txt)   |
| A083 | T021 | production precheck returns no account                                                    | VERIFIED | [native-attempt-04](evidence/native-attempt-04.txt)                       |
| A084 | T021 | production INSERT actually waits on independent writer                                    | VERIFIED | [native-attempt-04](evidence/native-attempt-04.txt)                       |
| A085 | T021 | commit yields HTTP 409 and one writer account                                             | VERIFIED | [native-attempt-04](evidence/native-attempt-04.txt)                       |
| A086 | T021 | rollback releases insert and yields 201 with one session and refresh row                  | VERIFIED | [native-attempt-04](evidence/native-attempt-04.txt)                       |
| A087 | T021 | protected state remains unchanged outside intended deltas                                 | VERIFIED | [native-attempt-04](evidence/native-attempt-04.txt)                       |
| A088 | T022 | Approved duplicate disclosure and enumeration policy                                      | DEFERRED | PG-056-C001                                                               |
| A089 | T023 | Approved acknowledgement and retry policy after committed user or session                 | DEFERRED | PG-056-C002                                                               |

## Variant register

| ID   | Case | Approved variant                                         | Outcome                 | Evidence                                                                                                                      |
| ---- | ---- | -------------------------------------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| V001 | T001 | EN valid                                                 | VERIFIED                | [T001-attempt-02](evidence/T001-attempt-02.txt)                                                                               |
| V002 | T001 | EN invalid                                               | VERIFIED                | [T001-attempt-02](evidence/T001-attempt-02.txt)                                                                               |
| V003 | T001 | FIL invalid                                              | VERIFIED                | [T001-attempt-02](evidence/T001-attempt-02.txt)                                                                               |
| V004 | T001 | byte overflow                                            | VERIFIED                | [T001-attempt-02](evidence/T001-attempt-02.txt)                                                                               |
| V005 | T002 | Use existing helper inputs                               | VERIFIED                | [api-attempt-03](evidence/api-attempt-03.txt)                                                                                 |
| V006 | T003 | Existing weak inputs                                     | VERIFIED                | [T003-attempt-06](evidence/T003-attempt-06.txt)                                                                               |
| V007 | T003 | valid                                                    | VERIFIED                | [T003-attempt-06](evidence/T003-attempt-06.txt)                                                                               |
| V008 | T003 | null                                                     | VERIFIED                | [T003-attempt-06](evidence/T003-attempt-06.txt)                                                                               |
| V009 | T003 | 1024 bytes                                               | VERIFIED                | [T003-attempt-06](evidence/T003-attempt-06.txt)                                                                               |
| V010 | T003 | 1025 bytes                                               | VERIFIED                | [T003-attempt-06](evidence/T003-attempt-06.txt)                                                                               |
| V011 | T004 | Broken JSON                                              | VERIFIED                | [T004-attempt-05](evidence/T004-attempt-05.txt)                                                                               |
| V012 | T004 | non-object JSON                                          | VERIFIED                | [T004-attempt-05](evidence/T004-attempt-05.txt)                                                                               |
| V013 | T004 | body overflow                                            | VERIFIED                | [T004-attempt-05](evidence/T004-attempt-05.txt)                                                                               |
| V014 | T005 | Anonymous                                                | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V015 | T005 | USER                                                     | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V016 | T005 | STAFF                                                    | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V017 | T005 | ADMIN                                                    | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V018 | T005 | SUPERADMIN                                               | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V019 | T005 | invalid bearer                                           | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V020 | T005 | disabled actor                                           | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V021 | T005 | deleted actor                                            | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V022 | T006 | Mixed case and padding                                   | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V023 | T006 | dotted non-com domain                                    | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V024 | T006 | 254                                                      | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V025 | T006 | 255                                                      | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V026 | T006 | blank                                                    | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V027 | T006 | null                                                     | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V028 | T006 | number                                                   | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V029 | T006 | missing                                                  | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V030 | T007 | Name 2                                                   | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V031 | T007 | 100                                                      | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V032 | T007 | 101                                                      | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V033 | T007 | 1                                                        | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V034 | T007 | Unicode                                                  | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V035 | T007 | punctuation                                              | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V036 | T007 | generic international contact                            | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V037 | T007 | invalid characters                                       | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V038 | T007 | null                                                     | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V039 | T007 | missing                                                  | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V040 | T008 | Exact                                                    | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V041 | T008 | case and padding                                         | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V042 | T008 | disabled existing                                        | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V043 | T008 | soft-deleted existing                                    | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V044 | T009 | Two distinct synthetic users                             | VERIFIED                | [T009-credential-log-observer](evidence/T009-credential-log-observer.txt)                                                     |
| V045 | T009 | original password                                        | VERIFIED                | [T009-credential-log-observer](evidence/T009-credential-log-observer.txt)                                                     |
| V046 | T009 | trimmed wrong password                                   | VERIFIED                | [T009-credential-log-observer](evidence/T009-credential-log-observer.txt)                                                     |
| V047 | T010 | Fresh process                                            | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V048 | T010 | one source                                               | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V049 | T010 | clock at 0 and 60000ms                                   | VERIFIED                | [api-registration-final](evidence/api-registration-final.txt)                                                                 |
| V050 | T011 | Inject refresh INSERT failure inside actual nested write | VERIFIED                | [T011-credential-log-observer](evidence/T011-credential-log-observer.txt)                                                     |
| V051 | T011 | restore hook then authenticate                           | VERIFIED                | [T011-credential-log-observer](evidence/T011-credential-log-observer.txt)                                                     |
| V052 | T012 | Retained field and toggle checks                         | FAIL                    | [Retained exact heading](evidence/mock-failure-details.txt), [independent controls](evidence/mock-controls-attempt-final.txt) |
| V053 | T013 | Existing field matrix                                    | VERIFIED                | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                         |
| V054 | T013 | blank and whitespace                                     | VERIFIED                | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                         |
| V055 | T014 | Existing name                                            | VERIFIED                | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                         |
| V056 | T014 | contact                                                  | VERIFIED                | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                         |
| V057 | T014 | email                                                    | VERIFIED                | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                         |
| V058 | T014 | policy and confirmation selections                       | VERIFIED                | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                         |
| V059 | T015 | Existing 400                                             | VERIFIED                | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                         |
| V060 | T015 | 429                                                      | VERIFIED                | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                         |
| V061 | T015 | 500                                                      | VERIFIED                | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                         |
| V062 | T015 | network                                                  | VERIFIED                | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                         |
| V063 | T015 | repeated Enter                                           | VERIFIED                | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                         |
| V064 | T016 | Existing malformed HTTP 200 fixture                      | VERIFIED                | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                         |
| V065 | T017 | USER standard                                            | VERIFIED                | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                         |
| V066 | T017 | USER inquiry                                             | VERIFIED                | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                         |
| V067 | T017 | STAFF                                                    | VERIFIED                | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                         |
| V068 | T017 | ADMIN                                                    | VERIFIED                | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                         |
| V069 | T017 | SUPERADMIN                                               | VERIFIED                | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                         |
| V070 | T017 | expired or invalid                                       | VERIFIED                | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                         |
| V071 | T017 | disabled or deleted via 401                              | VERIFIED                | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                         |
| V072 | T017 | 503 then current                                         | VERIFIED                | [mock-attempt-final](evidence/mock-attempt-final.txt)                                                                         |
| V073 | T018 | 390                                                      | VERIFIED                | [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)                                                       |
| V074 | T018 | 639                                                      | VERIFIED                | [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)                                                       |
| V075 | T018 | 640                                                      | VERIFIED                | [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)                                                       |
| V076 | T018 | 767                                                      | VERIFIED                | [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)                                                       |
| V077 | T018 | 768                                                      | VERIFIED                | [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)                                                       |
| V078 | T018 | 1023                                                     | VERIFIED                | [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)                                                       |
| V079 | T018 | 1024                                                     | VERIFIED                | [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)                                                       |
| V080 | T018 | 1440                                                     | VERIFIED                | [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)                                                       |
| V090 | T018 | 849, measure the single-column layout and hidden photo   | VERIFIED                | [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)                                                       |
| V091 | T018 | 850, measure the exact split and photo boundary          | VERIFIED                | [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)                                                       |
| V092 | T018 | 851, measure the split layout and visible photo          | VERIFIED                | [mock-controls-attempt-final](evidence/mock-controls-attempt-final.txt)                                                       |
| V081 | T019 | Deferred GET with route departure                        | VERIFIED                | [mock-epoch-attempt-final](evidence/mock-epoch-attempt-final.txt)                                                             |
| V082 | T019 | deferred POST then newer session epoch                   | VERIFIED                | [mock-epoch-attempt-final](evidence/mock-epoch-attempt-final.txt)                                                             |
| V083 | T020 | First account plain route                                | VERIFIED                | [rewrite-state-attempt-final](evidence/rewrite-state-attempt-final.txt)                                                       |
| V084 | T020 | second with legal inquiry                                | VERIFIED                | [rewrite-state-attempt-final](evidence/rewrite-state-attempt-final.txt)                                                       |
| V085 | T020 | duplicate in fresh anonymous context                     | VERIFIED                | [rewrite-state-attempt-final](evidence/rewrite-state-attempt-final.txt)                                                       |
| V086 | T021 | Commit exact normalized identity                         | VERIFIED                | [native-attempt-04](evidence/native-attempt-04.txt)                                                                           |
| V087 | T021 | rollback equivalent input                                | VERIFIED                | [native-attempt-04](evidence/native-attempt-04.txt)                                                                           |
| V088 | T022 | Current 409 vs generic response                          | DEFERRED (policy trace) | PG-056-C001                                                                                                                   |
| V089 | T023 | Current duplicate rejection vs recoverable registration  | DEFERRED (policy trace) | PG-056-C002                                                                                                                   |

## Deferred decisions and eligibility

- PG-056-C001 covers duplicate account disclosure and enumeration policy. Observed 409 and duplicate copy remain characterized.
- PG-056-C002 covers post-commit acknowledgement and recoverability. Verified split persistence and nested session rollback do not establish a replay guarantee.
- PG-056-F001 is the unscored Phase 1 trace alias across all 23 cases. Edge rows E001–E023, coverage mappings and Q1–Q6 reconcile in the execution addendum.
- PG-028 remains OPEN. All feasible verification was completed within the approved scope, with retained failures and gate limitations. PG-057 and Phase 3 have not started.
