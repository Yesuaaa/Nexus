# PG-056 Test Case Specification

Use ephemeral credentials generated per attempt. Use addresses under example.com, a 09-prefixed synthetic mobile, names such as QA Registration and seeded role identities in an isolated database. Session tokens never enter evidence. For state comparisons capture stable-keyed full User, Session, RefreshToken, Employee, Department, role override/grant, audit and notification populations where present. Compare secret-bearing columns via in-memory equality and archive only redacted counts, identifiers and verdicts. Success permits only its explicitly mapped new account and associated session rows. A login compatibility check has a separate baseline that permits the login's session and associated refresh record. Any legitimate /me touch permits only lastActiveAt on its authenticated session.

## T001 Field validation

EXISTING COVERAGE SUFFICIENT. Run original named registration declarations. Record each assertion/variant separately in `<attempt>/T001/<variant>/observation.json` with runner file `auth-validation.test.mjs`.

- [ ] A001 valid input returns empty errors
- [ ] A002 invalid fields produce localized field errors
- [ ] A003 UTF-8 overflow flagged

- V001 · EN valid
- V002 · EN invalid
- V003 · FIL invalid
- V004 · byte overflow

## T002 Server profile helper

EXISTING COVERAGE SUFFICIENT. Run original profile-helper declaration. Record each assertion/variant separately in `<attempt>/T002/<variant>/observation.json` with runner file `features/auth/auth.test.ts`.

- [ ] A004 valid profile accepted
- [ ] A005 invalid name rejected
- [ ] A006 invalid contact rejected

- V005 · Use existing helper inputs

## T003 Password policy

ADDITIONAL ASSERTION REQUIRED. Use one isolated process per case and an independent Prisma observer against the same disposable PGlite adapter. Record each assertion/variant separately in `<attempt>/T003/<variant>/observation.json` with runner file `account-policy.test.ts`.

- [ ] A007 weak input returns 400
- [ ] A008 policy message is exact
- [ ] A009 invalid attempts create zero users
- [ ] A010 valid attempt returns 201
- [ ] A011 related-state delta equals expected success only

- V006 · Existing weak inputs
- V007 · valid
- V008 · null
- V009 · 1024 bytes
- V010 · 1025 bytes

## T004 Malformed JSON

ADDITIONAL ASSERTION REQUIRED. Use one isolated process per case and an independent Prisma observer against the same disposable PGlite adapter. Record each assertion/variant separately in `<attempt>/T004/<variant>/observation.json` with runner file `app.test.ts`.

- [ ] A012 broken JSON returns HTTP 400 with Invalid JSON
- [ ] A013 response safe error projection
- [ ] A014 protected populations unchanged
- [ ] A090 JSON array returns HTTP 400 with Provide a valid email address
- [ ] A091 JSON above the applicable parser limit returns HTTP 413 with Request payload is too large

- V011 · Broken JSON
- V012 · non-object JSON
- V013 · body overflow

## T005 Public admission and fixed role

NEW TEST REQUIRED. Use one isolated process per case and an independent Prisma observer against the same disposable PGlite adapter. Record each assertion/variant separately in `<attempt>/T005/<variant>/observation.json` with runner file `pg056-registration.test.ts`.

- [ ] A015 register returns 201
- [ ] A016 persisted role USER
- [ ] A017 account active and undeleted
- [ ] A018 no foreign linkage or role grants
- [ ] A019 existing actors and sessions unchanged

- V014 · Anonymous
- V015 · USER
- V016 · STAFF
- V017 · ADMIN
- V018 · SUPERADMIN
- V019 · invalid bearer
- V020 · disabled actor
- V021 · deleted actor

## T006 Email rules

NEW TEST REQUIRED. Use one isolated process per case and an independent Prisma observer against the same disposable PGlite adapter. Record each assertion/variant separately in `<attempt>/T006/<variant>/observation.json` with runner file `pg056-registration.test.ts`.

- [ ] A020 trimmed lowercased email persisted
- [ ] A021 invalid syntax returns 400
- [ ] A022 invalid requests preserve protected state

- V022 · Mixed case and padding
- V023 · dotted non-com domain
- V024 · 254
- V025 · 255
- V026 · blank
- V027 · null
- V028 · number
- V029 · missing

## T007 Server profile rules

NEW TEST REQUIRED. Use one isolated process per case and an independent Prisma observer against the same disposable PGlite adapter. Record each assertion/variant separately in `<attempt>/T007/<variant>/observation.json` with runner file `pg056-registration.test.ts`.

- [ ] A023 trimmed profile stored verbatim
- [ ] A024 unsupported inputs return 400
- [ ] A025 invalid requests preserve protected state

- V030 · Name 2
- V031 · 100
- V032 · 101
- V033 · 1
- V034 · Unicode
- V035 · punctuation
- V036 · generic international contact
- V037 · invalid characters
- V038 · null
- V039 · missing

## T008 Duplicate identity

NEW TEST REQUIRED. Use one isolated process per case and an independent Prisma observer against the same disposable PGlite adapter. Record each assertion/variant separately in `<attempt>/T008/<variant>/observation.json` with runner file `pg056-registration.test.ts`.

- [ ] A026 returns 409 Email is already registered
- [ ] A027 complete protected-state equality

- V040 · Exact
- V041 · case and padding
- V042 · disabled existing
- V043 · soft-deleted existing

## T009 Credential and session lifecycle

NEW TEST REQUIRED. Use one isolated process per case and an independent Prisma observer against the same disposable PGlite adapter. Record each assertion/variant separately in `<attempt>/T009/<variant>/observation.json` with runner file `pg056-registration.test.ts`.

- [ ] A028 public DTO contains no hash or stored secret
- [ ] A029 stored scrypt digest independently matches exact raw password
- [ ] A030 same password for two accounts uses distinct salts
- [ ] A031 exactly one linked session and refresh row per registration
- [ ] A032 refresh digest matches SHA-256 of issued token
- [ ] A033 access token maps to new account
- [ ] A034 correct password logs in
- [ ] A035 wrong password denied

- V044 · Two distinct synthetic users
- V045 · original password
- V046 · trimmed wrong password

## T010 Rate limit

NEW TEST REQUIRED. Use one isolated process per case and an independent Prisma observer against the same disposable PGlite adapter. Record each assertion/variant separately in `<attempt>/T010/<variant>/observation.json` with runner file `pg056-registration.test.ts`.

- [ ] A036 first ten requests enter validator
- [ ] A037 eleventh returns 429 with positive Retry-After
- [ ] A038 no domain writes
- [ ] A039 fresh window permits validation

- V047 · Fresh process
- V048 · one source
- V049 · clock at 0 and 60000ms

## T011 Session failure integrity

NEW TEST REQUIRED. Use one isolated process per case and an independent Prisma observer against the same disposable PGlite adapter. Record each assertion/variant separately in `<attempt>/T011/<variant>/observation.json` with runner file `pg056-registration.test.ts`.

- [ ] A040 failure returns sanitized 500
- [ ] A041 user remains committed
- [ ] A042 session and nested refresh rows absent
- [ ] A043 unrelated state unchanged
- [ ] A044 valid subsequent login establishes its own session

- V050 · Inject refresh INSERT failure inside actual nested write
- V051 · restore hook then authenticate

## T012 Controls and link

EXISTING COVERAGE SUFFICIENT. Use a fresh context, scoped form locators, route gates and a sanitized request counter. Record each assertion/variant separately in `<attempt>/T012/<variant>/observation.json` with runner file `registration-validation.spec.ts`.

- [ ] A045 five labelled inputs visible
- [ ] A046 required attributes present
- [ ] A047 password controls toggle types
- [ ] A048 Login navigation available

- V052 · Retained field and toggle checks

## T013 Focus and form validation

EXISTING COVERAGE SUFFICIENT. Use a fresh context, scoped form locators, route gates and a sanitized request counter. Record each assertion/variant separately in `<attempt>/T013/<variant>/observation.json` with runner file `registration-validation.spec.ts`.

- [ ] A049 invalid submission focuses first invalid field
- [ ] A050 field error matches expected copy
- [ ] A051 no registration submission observed

- V053 · Existing field matrix
- V054 · blank and whitespace

## T014 Normalization and boundaries

EXISTING COVERAGE SUFFICIENT. Use a fresh context, scoped form locators, route gates and a sanitized request counter. Record each assertion/variant separately in `<attempt>/T014/<variant>/observation.json` with runner file `registration-validation.spec.ts`.

- [ ] A052 supported name boundaries submit
- [ ] A053 client mobile normalization preserves eligible digits
- [ ] A054 email cap enforced
- [ ] A055 exact password preserved
- [ ] A056 confirmation mismatch corrected

- V055 · Existing name
- V056 · contact
- V057 · email
- V058 · policy and confirmation selections

## T015 Pending and recovery

EXISTING COVERAGE SUFFICIENT. Use a fresh context, scoped form locators, route gates and a sanitized request counter. Record each assertion/variant separately in `<attempt>/T015/<variant>/observation.json` with runner file `registration-validation.spec.ts`.

- [ ] A057 Enter submits once during controlled hold
- [ ] A058 disabled state visible
- [ ] A059 400 or 500 or network failure preserves values and supports corrected retry
- [ ] A060 429 leaves route and session unchanged

- V059 · Existing 400
- V060 · 429
- V061 · 500
- V062 · network
- V063 · repeated Enter

## T016 Malformed successful payload

EXISTING COVERAGE SUFFICIENT. Use a fresh context, scoped form locators, route gates and a sanitized request counter. Record each assertion/variant separately in `<attempt>/T016/<variant>/observation.json` with runner file `registration-validation.spec.ts`.

- [ ] A061 invalid response shape does not establish session
- [ ] A062 route stays register

- V064 · Existing malformed HTTP 200 fixture

## T017 Stored-session admission

NEW TEST REQUIRED. Use a fresh context, scoped form locators, route gates and a sanitized request counter. Record each assertion/variant separately in `<attempt>/T017/<variant>/observation.json` with runner file `pg056-registration.spec.ts`.

- [ ] A063 current USER redirects to correct client destination
- [ ] A064 workforce roles redirect to module
- [ ] A065 401 clears stored session and shows form
- [ ] A066 503 offers retry
- [ ] A067 retry reconciles current actor

- V065 · USER standard
- V066 · USER inquiry
- V067 · STAFF
- V068 · ADMIN
- V069 · SUPERADMIN
- V070 · expired or invalid
- V071 · disabled or deleted via 401
- V072 · 503 then current

## T018 Responsive keyboard and language

NEW TEST REQUIRED. Use a fresh context, scoped form locators, route gates and a sanitized request counter. Record each assertion/variant separately in `<attempt>/T018/<variant>/observation.json` with runner file `pg056-registration.spec.ts`.

- [ ] A068 measured layout fits viewport
- [ ] A069 all required controls reachable by keyboard
- [ ] A070 visibility toggle retains usable keyboard focus
- [ ] A071 language selection localizes form
- [ ] A072 associated errors expose accessible relationship

- V073 · 390
- V074 · 639
- V075 · 640
- V076 · 767
- V077 · 768
- V078 · 1023
- V079 · 1024
- V080 · 1440
- V090 · 849, measure the single-column layout and hidden photo
- V091 · 850, measure the exact split and photo boundary
- V092 · 851, measure the split layout and visible photo

## T019 Stale session and teardown

NEW TEST REQUIRED. Use a fresh context, scoped form locators, route gates and a sanitized request counter. Record each assertion/variant separately in `<attempt>/T019/<variant>/observation.json` with runner file `pg056-registration.spec.ts`.

- [ ] A073 obsolete session-check response is delivered
- [ ] A074 departed registration page does not redirect from obsolete result
- [ ] A075 registration request lifecycle separately observed
- [ ] A076 superseded registration response cannot replace current tokens

- V081 · Deferred GET with route departure
- V082 · deferred POST then newer session epoch

## T020 Real browser registration

NEW TEST REQUIRED. Use real browser network events, Express receipts and an independent PGlite observer. Record each assertion/variant separately in `<attempt>/T020/<variant>/observation.json` with runner file `pg056-registration.spec.ts`.

- [ ] A077 real Express POST receipt matches browser correlation
- [ ] A078 201 yields intended route
- [ ] A079 independent User Session RefreshToken rows linked
- [ ] A080 sessionStorage-only persistence
- [ ] A081 duplicate retry rejected without writes
- [ ] A082 current account resolves through actual rewrite

- V083 · First account plain route
- V084 · second with legal inquiry
- V085 · duplicate in fresh anonymous context

## T021 Unique-index contention

NEW TEST REQUIRED. Use independent Prisma/SQL connections plus lock and persisted-state observers. Record each assertion/variant separately in `<attempt>/T021/<variant>/observation.json` with runner file `pg056-registration-native.test.ts`.

- [ ] A083 production precheck returns no account
- [ ] A084 production INSERT actually waits on independent writer
- [ ] A085 commit yields HTTP 409 and one writer account
- [ ] A086 rollback releases insert and yields 201 with one session and refresh row
- [ ] A087 protected state remains unchanged outside intended deltas

- V086 · Commit exact normalized identity
- V087 · rollback equivalent input

## T022 Duplicate disclosure

CONTRACT CLARIFICATION REQUIRED. Retain competing interpretations until product decision. Record each assertion/variant separately in `<attempt>/T022/<variant>/observation.json` with runner file `PG-056-C001`.

- [ ] A088 Approved duplicate disclosure and enumeration policy

- V088 · Current 409 vs generic response

## T023 Post-commit recovery

CONTRACT CLARIFICATION REQUIRED. Retain competing interpretations until product decision. Record each assertion/variant separately in `<attempt>/T023/<variant>/observation.json` with runner file `PG-056-C002`.

- [ ] A089 Approved acknowledgement and retry policy after committed user or session

- V089 · Current duplicate rejection vs recoverable registration

## Variant applicability and fail-fast boundaries

The two deferred variant entries track policy alternatives and do not count toward the 90 required runtime variant families. Apply the case checklist to every required variant unless the predicate describes a mutually exclusive branch. Use these branch rules before running the corresponding lane.

- T003 · Use A007–A009 for invalid passwords and A010 for the legal boundary. Apply A011 to both with the corresponding zero-write or success delta.
- T004 · Apply A012 to broken JSON, A090 to an array against a functioning disposable database, and A091 to payload overflow. Apply A013/A014 to all. Preserve the original no-database malformed JSON check and run the populated fixture as a supporting lane.
- T006 · Apply normalization to legal email lanes and rejection plus state equality to invalid lanes.
- T007 · Apply profile storage to legal lanes and rejection plus state equality to invalid lanes.
- T009 · Apply credential checks to both accounts, cross-salt only to the pair, and login results only to their respective login lanes.
- T017 · Match role destination only on authenticated successes. Apply clear/show form to 401, retry to 503 and final destination to retry success.
- T019 · Apply GET delivery and obsolete redirect predicate only to its GET lane. Apply POST lifecycle and epoch token comparison only to POST.
- T020 · Apply 201 account and initial token/persistence oracles to both success contexts. Apply duplicate status and protected equality to duplicate context.
- T021 · Apply precheck, contention and protected comparisons to both lanes. Apply winner and session predicates only to the matching transaction outcome.

If a prerequisite fails, record its predicate and retain each dependent assertion as unreached. Run safe, independent observations in their own lanes, including protected-state comparisons after an HTTP mismatch. No runtime assertion is currently verified by this work.
