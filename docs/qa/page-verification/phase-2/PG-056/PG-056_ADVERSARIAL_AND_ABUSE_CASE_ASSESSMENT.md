# PG-056 Adversarial and Abuse Case Assessment

Q1 · Repeated public registration and expensive credential validation are bounded by a process-local IP limiter. This control has no cross-replica scope. T010, T015.

Q2 · Direct API calls bypass browser-specific validation by design. Verify actual server rules and server-picked role independently. T003–T007.

Q3 · The producer returns intentional session tokens and a public account DTO. Credential material, stored refresh digests and unrelated identity must stay out of diagnostics. Duplicate disclosure is explicitly observed and deferred as policy. T008, T009, T022.

Q4 · Unique email is the concurrent invariant. Observe statement contention and separate browser pending protection from server persistence. T010, T015, T021.

Q5 · Separate writes make a committed user with failed session possible. Observe the exact nested rollback and recovery instead of inferring rollback from the HTTP result. T011, T019, T023.

Q6 · Public registration yields only active unlinked USER. Existing portal roles follow /me, and verification is absent. T005, T017, T020.

## H001 · Field validation

Actor and entry: guest or synthetic session holder through /register. Asset: Field validation. Preconditions and controlled scenario: EN valid, EN invalid, FIL invalid, byte overflow. Expected invariants: valid input returns empty errors; invalid fields produce localized field errors; UTF-8 overflow flagged. Defense and source chain: [Functional discovery](PG-056_FUNCTIONAL_DISCOVERY.md). Historical evidence and missing checks: [Static baseline](PG-056_EXISTING_TEST_BASELINE.md), retained predicates require fresh authorized evidence. Layer Web unit. Trace T001 / A001, A002, A003. Priority normal. Classification unverified hypothesis. Residual risk remains at the mapped boundary until the listed observations are obtained.

## H002 · Server profile helper

Actor and entry: synthetic caller or independent fixture through registration service/adapter. Asset: Server profile helper. Preconditions and controlled scenario: Use existing helper inputs. Expected invariants: valid profile accepted; invalid name rejected; invalid contact rejected. Defense and source chain: [Functional discovery](PG-056_FUNCTIONAL_DISCOVERY.md). Historical evidence and missing checks: [Static baseline](PG-056_EXISTING_TEST_BASELINE.md), retained predicates require fresh authorized evidence. Layer API unit. Trace T002 / A004, A005, A006. Priority high. Classification unverified hypothesis. Residual risk remains at the mapped boundary until the listed observations are obtained.

## H003 · Password policy

Actor and entry: synthetic caller or independent fixture through registration service/adapter. Asset: Password policy. Preconditions and controlled scenario: Existing weak inputs, valid, null, 1024 bytes, 1025 bytes. Expected invariants: weak input returns 400; policy message is exact; invalid attempts create zero users; valid attempt returns 201; related-state delta equals expected success only. Defense and source chain: [Functional discovery](PG-056_FUNCTIONAL_DISCOVERY.md). Historical evidence and missing checks: [Static baseline](PG-056_EXISTING_TEST_BASELINE.md), additional runtime observation required. Layer API. Trace T003 / A007, A008, A009, A010, A011. Priority high. Classification unverified hypothesis. Residual risk remains at the mapped boundary until the listed observations are obtained.

## H004 · Malformed JSON

Actor and entry: synthetic caller or independent fixture through registration service/adapter. Asset: Malformed JSON. Preconditions and controlled scenario: Broken JSON, non-object JSON, body overflow. Expected invariants: parser returns 400; response safe error projection; protected populations unchanged. Defense and source chain: [Functional discovery](PG-056_FUNCTIONAL_DISCOVERY.md). Historical evidence and missing checks: [Static baseline](PG-056_EXISTING_TEST_BASELINE.md), additional runtime observation required. Layer API. Trace T004 / A012, A013, A014, A090, A091. Priority high. Classification unverified hypothesis. Residual risk remains at the mapped boundary until the listed observations are obtained.

## H005 · Public admission and fixed role

Actor and entry: synthetic caller or independent fixture through registration service/adapter. Asset: Public admission and fixed role. Preconditions and controlled scenario: Anonymous, USER, STAFF, ADMIN, SUPERADMIN, invalid bearer, disabled actor, deleted actor. Expected invariants: register returns 201; persisted role USER; account active and undeleted; no foreign linkage or role grants; existing actors and sessions unchanged. Defense and source chain: [Functional discovery](PG-056_FUNCTIONAL_DISCOVERY.md). Historical evidence and missing checks: [Static baseline](PG-056_EXISTING_TEST_BASELINE.md), additional runtime observation required. Layer API. Trace T005 / A015, A016, A017, A018, A019. Priority high. Classification unverified hypothesis. Residual risk remains at the mapped boundary until the listed observations are obtained.

## H006 · Email rules

Actor and entry: synthetic caller or independent fixture through registration service/adapter. Asset: Email rules. Preconditions and controlled scenario: Mixed case and padding, dotted non-com domain, 254, 255, blank, null, number, missing. Expected invariants: trimmed lowercased email persisted; invalid syntax returns 400; invalid requests preserve protected state. Defense and source chain: [Functional discovery](PG-056_FUNCTIONAL_DISCOVERY.md). Historical evidence and missing checks: [Static baseline](PG-056_EXISTING_TEST_BASELINE.md), additional runtime observation required. Layer API. Trace T006 / A020, A021, A022. Priority high. Classification unverified hypothesis. Residual risk remains at the mapped boundary until the listed observations are obtained.

## H007 · Server profile rules

Actor and entry: synthetic caller or independent fixture through registration service/adapter. Asset: Server profile rules. Preconditions and controlled scenario: Name 2, 100, 101, 1, Unicode, punctuation, generic international contact, invalid characters, null, missing. Expected invariants: trimmed profile stored verbatim; unsupported inputs return 400; invalid requests preserve protected state. Defense and source chain: [Functional discovery](PG-056_FUNCTIONAL_DISCOVERY.md). Historical evidence and missing checks: [Static baseline](PG-056_EXISTING_TEST_BASELINE.md), additional runtime observation required. Layer API. Trace T007 / A023, A024, A025. Priority high. Classification unverified hypothesis. Residual risk remains at the mapped boundary until the listed observations are obtained.

## H008 · Duplicate identity

Actor and entry: synthetic caller or independent fixture through registration service/adapter. Asset: Duplicate identity. Preconditions and controlled scenario: Exact, case and padding, disabled existing, soft-deleted existing. Expected invariants: returns 409 Email is already registered; complete protected-state equality. Defense and source chain: [Functional discovery](PG-056_FUNCTIONAL_DISCOVERY.md). Historical evidence and missing checks: [Static baseline](PG-056_EXISTING_TEST_BASELINE.md), additional runtime observation required. Layer API. Trace T008 / A026, A027. Priority high. Classification unverified hypothesis. Residual risk remains at the mapped boundary until the listed observations are obtained.

## H009 · Credential and session lifecycle

Actor and entry: synthetic caller or independent fixture through registration service/adapter. Asset: Credential and session lifecycle. Preconditions and controlled scenario: Two distinct synthetic users, original password, trimmed wrong password. Expected invariants: public DTO contains no hash or stored secret; stored scrypt digest independently matches exact raw password; same password for two accounts uses distinct salts; exactly one linked session and refresh row per registration; refresh digest matches SHA-256 of issued token; access token maps to new account; correct password logs in; wrong password denied. Defense and source chain: [Functional discovery](PG-056_FUNCTIONAL_DISCOVERY.md). Historical evidence and missing checks: [Static baseline](PG-056_EXISTING_TEST_BASELINE.md), additional runtime observation required. Layer API. Trace T009 / A028, A029, A030, A031, A032, A033, A034, A035. Priority high. Classification unverified hypothesis. Residual risk remains at the mapped boundary until the listed observations are obtained.

## H010 · Rate limit

Actor and entry: synthetic caller or independent fixture through registration service/adapter. Asset: Rate limit. Preconditions and controlled scenario: Fresh process, one source, clock at 0 and 60000ms. Expected invariants: first ten requests enter validator; eleventh returns 429 with positive Retry-After; no domain writes; fresh window permits validation. Defense and source chain: [Functional discovery](PG-056_FUNCTIONAL_DISCOVERY.md). Historical evidence and missing checks: [Static baseline](PG-056_EXISTING_TEST_BASELINE.md), additional runtime observation required. Layer API. Trace T010 / A036, A037, A038, A039. Priority high. Classification unverified hypothesis. Residual risk remains at the mapped boundary until the listed observations are obtained.

## H011 · Session failure integrity

Actor and entry: synthetic caller or independent fixture through registration service/adapter. Asset: Session failure integrity. Preconditions and controlled scenario: Inject refresh INSERT failure inside actual nested write, restore hook then authenticate. Expected invariants: failure returns sanitized 500; user remains committed; session and nested refresh rows absent; unrelated state unchanged; valid subsequent login establishes its own session. Defense and source chain: [Functional discovery](PG-056_FUNCTIONAL_DISCOVERY.md). Historical evidence and missing checks: [Static baseline](PG-056_EXISTING_TEST_BASELINE.md), additional runtime observation required. Layer API. Trace T011 / A040, A041, A042, A043, A044. Priority high. Classification unverified hypothesis. Residual risk remains at the mapped boundary until the listed observations are obtained.

## H012 · Controls and link

Actor and entry: guest or synthetic session holder through /register. Asset: Controls and link. Preconditions and controlled scenario: Retained field and toggle checks. Expected invariants: five labelled inputs visible; required attributes present; password controls toggle types; Login navigation available. Defense and source chain: [Functional discovery](PG-056_FUNCTIONAL_DISCOVERY.md). Historical evidence and missing checks: [Static baseline](PG-056_EXISTING_TEST_BASELINE.md), retained predicates require fresh authorized evidence. Layer Chromium. Trace T012 / A045, A046, A047, A048. Priority normal. Classification unverified hypothesis. Residual risk remains at the mapped boundary until the listed observations are obtained.

## H013 · Focus and form validation

Actor and entry: guest or synthetic session holder through /register. Asset: Focus and form validation. Preconditions and controlled scenario: Existing field matrix, blank and whitespace. Expected invariants: invalid submission focuses first invalid field; field error matches expected copy; no registration submission observed. Defense and source chain: [Functional discovery](PG-056_FUNCTIONAL_DISCOVERY.md). Historical evidence and missing checks: [Static baseline](PG-056_EXISTING_TEST_BASELINE.md), retained predicates require fresh authorized evidence. Layer Chromium. Trace T013 / A049, A050, A051. Priority normal. Classification unverified hypothesis. Residual risk remains at the mapped boundary until the listed observations are obtained.

## H014 · Normalization and boundaries

Actor and entry: guest or synthetic session holder through /register. Asset: Normalization and boundaries. Preconditions and controlled scenario: Existing name, contact, email, policy and confirmation selections. Expected invariants: supported name boundaries submit; client mobile normalization preserves eligible digits; email cap enforced; exact password preserved; confirmation mismatch corrected. Defense and source chain: [Functional discovery](PG-056_FUNCTIONAL_DISCOVERY.md). Historical evidence and missing checks: [Static baseline](PG-056_EXISTING_TEST_BASELINE.md), retained predicates require fresh authorized evidence. Layer Chromium. Trace T014 / A052, A053, A054, A055, A056. Priority normal. Classification unverified hypothesis. Residual risk remains at the mapped boundary until the listed observations are obtained.

## H015 · Pending and recovery

Actor and entry: guest or synthetic session holder through /register. Asset: Pending and recovery. Preconditions and controlled scenario: Existing 400, 429, 500, network, repeated Enter. Expected invariants: Enter submits once during controlled hold; disabled state visible; 400 or 500 or network failure preserves values and supports corrected retry; 429 leaves route and session unchanged. Defense and source chain: [Functional discovery](PG-056_FUNCTIONAL_DISCOVERY.md). Historical evidence and missing checks: [Static baseline](PG-056_EXISTING_TEST_BASELINE.md), retained predicates require fresh authorized evidence. Layer Chromium. Trace T015 / A057, A058, A059, A060. Priority normal. Classification unverified hypothesis. Residual risk remains at the mapped boundary until the listed observations are obtained.

## H016 · Malformed successful payload

Actor and entry: guest or synthetic session holder through /register. Asset: Malformed successful payload. Preconditions and controlled scenario: Existing malformed HTTP 200 fixture. Expected invariants: invalid response shape does not establish session; route stays register. Defense and source chain: [Functional discovery](PG-056_FUNCTIONAL_DISCOVERY.md). Historical evidence and missing checks: [Static baseline](PG-056_EXISTING_TEST_BASELINE.md), retained predicates require fresh authorized evidence. Layer Chromium. Trace T016 / A061, A062. Priority normal. Classification unverified hypothesis. Residual risk remains at the mapped boundary until the listed observations are obtained.

## H017 · Stored-session admission

Actor and entry: guest or synthetic session holder through /register. Asset: Stored-session admission. Preconditions and controlled scenario: USER standard, USER inquiry, STAFF, ADMIN, SUPERADMIN, expired or invalid, disabled or deleted via 401, 503 then current. Expected invariants: current USER redirects to correct client destination; workforce roles redirect to module; 401 clears stored session and shows form; 503 offers retry; retry reconciles current actor. Defense and source chain: [Functional discovery](PG-056_FUNCTIONAL_DISCOVERY.md). Historical evidence and missing checks: [Static baseline](PG-056_EXISTING_TEST_BASELINE.md), additional runtime observation required. Layer Chromium. Trace T017 / A063, A064, A065, A066, A067. Priority normal. Classification unverified hypothesis. Residual risk remains at the mapped boundary until the listed observations are obtained.

## H018 · Responsive keyboard and language

Actor and entry: guest or synthetic session holder through /register. Asset: Responsive keyboard and language. Preconditions and controlled scenario: 390, 639, 640, 767, 768, 1023, 1024, 1440. Expected invariants: measured layout fits viewport; all required controls reachable by keyboard; visibility toggle retains usable keyboard focus; language selection localizes form; associated errors expose accessible relationship. Defense and source chain: [Functional discovery](PG-056_FUNCTIONAL_DISCOVERY.md). Historical evidence and missing checks: [Static baseline](PG-056_EXISTING_TEST_BASELINE.md), additional runtime observation required. Layer Chromium. Trace T018 / A068, A069, A070, A071, A072. Priority normal. Classification unverified hypothesis. Residual risk remains at the mapped boundary until the listed observations are obtained.

## H019 · Stale session and teardown

Actor and entry: guest or synthetic session holder through /register. Asset: Stale session and teardown. Preconditions and controlled scenario: Deferred GET with route departure, deferred POST then newer session epoch. Expected invariants: obsolete session-check response is delivered; departed registration page does not redirect from obsolete result; registration request lifecycle separately observed; superseded registration response cannot replace current tokens. Defense and source chain: [Functional discovery](PG-056_FUNCTIONAL_DISCOVERY.md). Historical evidence and missing checks: [Static baseline](PG-056_EXISTING_TEST_BASELINE.md), additional runtime observation required. Layer Chromium. Trace T019 / A073, A074, A075, A076. Priority normal. Classification unverified hypothesis. Residual risk remains at the mapped boundary until the listed observations are obtained.

## H020 · Real browser registration

Actor and entry: guest or synthetic session holder through /register. Asset: Real browser registration. Preconditions and controlled scenario: First account plain route, second with legal inquiry, duplicate in fresh anonymous context. Expected invariants: real Express POST receipt matches browser correlation; 201 yields intended route; independent User Session RefreshToken rows linked; sessionStorage-only persistence; duplicate retry rejected without writes; current account resolves through actual rewrite. Defense and source chain: [Functional discovery](PG-056_FUNCTIONAL_DISCOVERY.md). Historical evidence and missing checks: [Static baseline](PG-056_EXISTING_TEST_BASELINE.md), additional runtime observation required. Layer Rewrite. Trace T020 / A077, A078, A079, A080, A081, A082. Priority high. Classification unverified hypothesis. Residual risk remains at the mapped boundary until the listed observations are obtained.

## H021 · Unique-index contention

Actor and entry: synthetic caller or independent fixture through registration service/adapter. Asset: Unique-index contention. Preconditions and controlled scenario: Commit exact normalized identity, rollback equivalent input. Expected invariants: production precheck returns no account; production INSERT actually waits on independent writer; commit yields HTTP 409 and one writer account; rollback releases insert and yields 201 with one session and refresh row; protected state remains unchanged outside intended deltas. Defense and source chain: [Functional discovery](PG-056_FUNCTIONAL_DISCOVERY.md). Historical evidence and missing checks: [Static baseline](PG-056_EXISTING_TEST_BASELINE.md), additional runtime observation required. Layer Native. Trace T021 / A083, A084, A085, A086, A087. Priority high. Classification unverified hypothesis. Residual risk remains at the mapped boundary until the listed observations are obtained.

## H022 · Duplicate disclosure

Actor and entry: synthetic caller or independent fixture through registration service/adapter. Asset: Duplicate disclosure. Preconditions and controlled scenario: Current 409 vs generic response. Expected invariants: Approved duplicate disclosure and enumeration policy. Defense and source chain: [Functional discovery](PG-056_FUNCTIONAL_DISCOVERY.md). Historical evidence and missing checks: [Static baseline](PG-056_EXISTING_TEST_BASELINE.md), intended response policy requires decision. Layer Deferred. Trace T022 / A088. Priority normal. Classification contract-deferred. Residual risk remains at the mapped boundary until the listed observations are obtained.

## H023 · Post-commit recovery

Actor and entry: synthetic caller or independent fixture through registration service/adapter. Asset: Post-commit recovery. Preconditions and controlled scenario: Current duplicate rejection vs recoverable registration. Expected invariants: Approved acknowledgement and retry policy after committed user or session. Defense and source chain: [Functional discovery](PG-056_FUNCTIONAL_DISCOVERY.md). Historical evidence and missing checks: [Static baseline](PG-056_EXISTING_TEST_BASELINE.md), intended response policy requires decision. Layer Deferred. Trace T023 / A089. Priority normal. Classification contract-deferred. Residual risk remains at the mapped boundary until the listed observations are obtained.

## Ten-category coverage matrix

### Functional

- T001 Field validation · A001, A002, A003 · Web unit · valid input returns empty errors.
- T002 Server profile helper · A004, A005, A006 · API unit · valid profile accepted.
- T005 Public admission and fixed role · A015, A016, A017, A018, A019 · API · register returns 201.
- T006 Email rules · A020, A021, A022 · API · trimmed lowercased email persisted.
- T007 Server profile rules · A023, A024, A025 · API · trimmed profile stored verbatim.
- T009 Credential and session lifecycle · A028, A029, A030, A031, A032, A033, A034, A035 · API · public DTO contains no hash or stored secret.
- T012 Controls and link · A045, A046, A047, A048 · Chromium · five labelled inputs visible.
- T014 Normalization and boundaries · A052, A053, A054, A055, A056 · Chromium · supported name boundaries submit.
- T017 Stored-session admission · A063, A064, A065, A066, A067 · Chromium · current USER redirects to correct client destination.
- T020 Real browser registration · A077, A078, A079, A080, A081, A082 · Rewrite · real Express POST receipt matches browser correlation.

### Negative

- T003 Password policy · A007, A008, A009, A010, A011 · API · weak input returns 400.
- T004 Malformed JSON · A012, A013, A014, A090, A091 · API · parser returns 400.
- T006 Email rules · A020, A021, A022 · API · trimmed lowercased email persisted.
- T007 Server profile rules · A023, A024, A025 · API · trimmed profile stored verbatim.
- T008 Duplicate identity · A026, A027 · API · returns 409 Email is already registered.
- T011 Session failure integrity · A040, A041, A042, A043, A044 · API · failure returns sanitized 500.
- T013 Focus and form validation · A049, A050, A051 · Chromium · invalid submission focuses first invalid field.
- T015 Pending and recovery · A057, A058, A059, A060 · Chromium · Enter submits once during controlled hold.
- T016 Malformed successful payload · A061, A062 · Chromium · invalid response shape does not establish session.

### Edge-case

- T003 Password policy · A007, A008, A009, A010, A011 · API · weak input returns 400.
- T006 Email rules · A020, A021, A022 · API · trimmed lowercased email persisted.
- T007 Server profile rules · A023, A024, A025 · API · trimmed profile stored verbatim.
- T008 Duplicate identity · A026, A027 · API · returns 409 Email is already registered.
- T014 Normalization and boundaries · A052, A053, A054, A055, A056 · Chromium · supported name boundaries submit.
- T018 Responsive keyboard and language · A068, A069, A070, A071, A072 · Chromium · measured layout fits viewport.
- T019 Stale session and teardown · A073, A074, A075, A076 · Chromium · obsolete session-check response is delivered.

### Security

- T003 Password policy · A007, A008, A009, A010, A011 · API · weak input returns 400.
- T004 Malformed JSON · A012, A013, A014, A090, A091 · API · parser returns 400.
- T005 Public admission and fixed role · A015, A016, A017, A018, A019 · API · register returns 201.
- T008 Duplicate identity · A026, A027 · API · returns 409 Email is already registered.
- T009 Credential and session lifecycle · A028, A029, A030, A031, A032, A033, A034, A035 · API · public DTO contains no hash or stored secret.
- T010 Rate limit · A036, A037, A038, A039 · API · first ten requests enter validator.
- T017 Stored-session admission · A063, A064, A065, A066, A067 · Chromium · current USER redirects to correct client destination.
- T020 Real browser registration · A077, A078, A079, A080, A081, A082 · Rewrite · real Express POST receipt matches browser correlation.

### Abuse-case

- T005 Public admission and fixed role · A015, A016, A017, A018, A019 · API · register returns 201.
- T008 Duplicate identity · A026, A027 · API · returns 409 Email is already registered.
- T010 Rate limit · A036, A037, A038, A039 · API · first ten requests enter validator.
- T015 Pending and recovery · A057, A058, A059, A060 · Chromium · Enter submits once during controlled hold.
- T021 Unique-index contention · A083, A084, A085, A086, A087 · Native · production precheck returns no account.
- T022 Duplicate disclosure · A088 · Deferred · Approved duplicate disclosure and enumeration policy.

### Data-integrity

- T005 Public admission and fixed role · A015, A016, A017, A018, A019 · API · register returns 201.
- T006 Email rules · A020, A021, A022 · API · trimmed lowercased email persisted.
- T007 Server profile rules · A023, A024, A025 · API · trimmed profile stored verbatim.
- T008 Duplicate identity · A026, A027 · API · returns 409 Email is already registered.
- T009 Credential and session lifecycle · A028, A029, A030, A031, A032, A033, A034, A035 · API · public DTO contains no hash or stored secret.
- T011 Session failure integrity · A040, A041, A042, A043, A044 · API · failure returns sanitized 500.
- T020 Real browser registration · A077, A078, A079, A080, A081, A082 · Rewrite · real Express POST receipt matches browser correlation.
- T021 Unique-index contention · A083, A084, A085, A086, A087 · Native · production precheck returns no account.

### Concurrency

- T010 Rate limit · A036, A037, A038, A039 · API · first ten requests enter validator.
- T015 Pending and recovery · A057, A058, A059, A060 · Chromium · Enter submits once during controlled hold.
- T019 Stale session and teardown · A073, A074, A075, A076 · Chromium · obsolete session-check response is delivered.
- T021 Unique-index contention · A083, A084, A085, A086, A087 · Native · production precheck returns no account.

### Recovery

- T011 Session failure integrity · A040, A041, A042, A043, A044 · API · failure returns sanitized 500.
- T015 Pending and recovery · A057, A058, A059, A060 · Chromium · Enter submits once during controlled hold.
- T016 Malformed successful payload · A061, A062 · Chromium · invalid response shape does not establish session.
- T017 Stored-session admission · A063, A064, A065, A066, A067 · Chromium · current USER redirects to correct client destination.
- T019 Stale session and teardown · A073, A074, A075, A076 · Chromium · obsolete session-check response is delivered.
- T023 Post-commit recovery · A089 · Deferred · Approved acknowledgement and retry policy after committed user or session.

### Accessibility

- T012 Controls and link · A045, A046, A047, A048 · Chromium · five labelled inputs visible.
- T013 Focus and form validation · A049, A050, A051 · Chromium · invalid submission focuses first invalid field.
- T018 Responsive keyboard and language · A068, A069, A070, A071, A072 · Chromium · measured layout fits viewport.

### Integration

- T005 Public admission and fixed role · A015, A016, A017, A018, A019 · API · register returns 201.
- T009 Credential and session lifecycle · A028, A029, A030, A031, A032, A033, A034, A035 · API · public DTO contains no hash or stored secret.
- T017 Stored-session admission · A063, A064, A065, A066, A067 · Chromium · current USER redirects to correct client destination.
- T020 Real browser registration · A077, A078, A079, A080, A081, A082 · Rewrite · real Express POST receipt matches browser correlation.
- T021 Unique-index contention · A083, A084, A085, A086, A087 · Native · production precheck returns no account.

Mutation category applicability follows user and nested session writes. Email verification, CAPTCHA and third-party notification test lanes are N/A because the producer has no such call path. Optional geolocation is an isolation concern. Native browser layout checks are N/A because viewport geometry belongs to Chromium.
