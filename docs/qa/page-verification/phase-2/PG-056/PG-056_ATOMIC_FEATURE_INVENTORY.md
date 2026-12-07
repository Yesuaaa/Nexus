# PG-056 Atomic Feature Inventory

91 scored assertions comprise 74 mandatory primary, 15 mandatory supporting and two deferred. The specification records 90 required runtime variant families and two deferred policy variant entries. Alias PG-056-F001 is unscored and points to all case families.

## T001 Field validation

- A001 · Mandatory primary · valid input returns empty errors
- A002 · Mandatory primary · invalid fields produce localized field errors
- A003 · Mandatory primary · UTF-8 overflow flagged

## T002 Server profile helper

- A004 · Mandatory primary · valid profile accepted
- A005 · Mandatory primary · invalid name rejected
- A006 · Mandatory primary · invalid contact rejected

## T003 Password policy

- A007 · Mandatory primary · weak input returns 400
- A008 · Mandatory primary · policy message is exact
- A009 · Mandatory primary · invalid attempts create zero users
- A010 · Mandatory primary · valid attempt returns 201
- A011 · Mandatory supporting · related-state delta equals expected success only

## T004 Malformed JSON

- A012 · Mandatory primary · broken JSON returns HTTP 400 with Invalid JSON
- A013 · Mandatory primary · response safe error projection
- A014 · Mandatory supporting · protected populations unchanged
- A090 · Mandatory primary · JSON array returns HTTP 400 with Provide a valid email address
- A091 · Mandatory primary · JSON above the applicable parser limit returns HTTP 413 with Request payload is too large

## T005 Public admission and fixed role

- A015 · Mandatory primary · register returns 201
- A016 · Mandatory supporting · persisted role USER
- A017 · Mandatory primary · account active and undeleted
- A018 · Mandatory primary · no foreign linkage or role grants
- A019 · Mandatory supporting · existing actors and sessions unchanged

## T006 Email rules

- A020 · Mandatory supporting · trimmed lowercased email persisted
- A021 · Mandatory primary · invalid syntax returns 400
- A022 · Mandatory supporting · invalid requests preserve protected state

## T007 Server profile rules

- A023 · Mandatory primary · trimmed profile stored verbatim
- A024 · Mandatory primary · unsupported inputs return 400
- A025 · Mandatory supporting · invalid requests preserve protected state

## T008 Duplicate identity

- A026 · Mandatory primary · returns 409 Email is already registered
- A027 · Mandatory supporting · complete protected-state equality

## T009 Credential and session lifecycle

- A028 · Mandatory primary · public DTO contains no hash or stored secret
- A029 · Mandatory supporting · stored scrypt digest independently matches exact raw password
- A030 · Mandatory primary · same password for two accounts uses distinct salts
- A031 · Mandatory supporting · exactly one linked session and refresh row per registration
- A032 · Mandatory supporting · refresh digest matches SHA-256 of issued token
- A033 · Mandatory primary · access token maps to new account
- A034 · Mandatory primary · correct password logs in
- A035 · Mandatory primary · wrong password denied

## T010 Rate limit

- A036 · Mandatory primary · first ten requests enter validator
- A037 · Mandatory primary · eleventh returns 429 with positive Retry-After
- A038 · Mandatory primary · no domain writes
- A039 · Mandatory primary · fresh window permits validation

## T011 Session failure integrity

- A040 · Mandatory primary · failure returns sanitized 500
- A041 · Mandatory primary · user remains committed
- A042 · Mandatory primary · session and nested refresh rows absent
- A043 · Mandatory supporting · unrelated state unchanged
- A044 · Mandatory primary · valid subsequent login establishes its own session

## T012 Controls and link

- A045 · Mandatory primary · five labelled inputs visible
- A046 · Mandatory primary · required attributes present
- A047 · Mandatory primary · password controls toggle types
- A048 · Mandatory primary · Login navigation available

## T013 Focus and form validation

- A049 · Mandatory primary · invalid submission focuses first invalid field
- A050 · Mandatory primary · field error matches expected copy
- A051 · Mandatory primary · no registration submission observed

## T014 Normalization and boundaries

- A052 · Mandatory primary · supported name boundaries submit
- A053 · Mandatory primary · client mobile normalization preserves eligible digits
- A054 · Mandatory primary · email cap enforced
- A055 · Mandatory primary · exact password preserved
- A056 · Mandatory primary · confirmation mismatch corrected

## T015 Pending and recovery

- A057 · Mandatory primary · Enter submits once during controlled hold
- A058 · Mandatory primary · disabled state visible
- A059 · Mandatory primary · 400 or 500 or network failure preserves values and supports corrected retry
- A060 · Mandatory supporting · 429 leaves route and session unchanged

## T016 Malformed successful payload

- A061 · Mandatory primary · invalid response shape does not establish session
- A062 · Mandatory primary · route stays register

## T017 Stored-session admission

- A063 · Mandatory primary · current USER redirects to correct client destination
- A064 · Mandatory primary · workforce roles redirect to module
- A065 · Mandatory primary · 401 clears stored session and shows form
- A066 · Mandatory primary · 503 offers retry
- A067 · Mandatory primary · retry reconciles current actor

## T018 Responsive keyboard and language

- A068 · Mandatory primary · measured layout fits viewport
- A069 · Mandatory primary · all required controls reachable by keyboard
- A070 · Mandatory primary · visibility toggle retains usable keyboard focus
- A071 · Mandatory primary · language selection localizes form
- A072 · Mandatory primary · associated errors expose accessible relationship

## T019 Stale session and teardown

- A073 · Mandatory primary · obsolete session-check response is delivered
- A074 · Mandatory primary · departed registration page does not redirect from obsolete result
- A075 · Mandatory primary · registration request lifecycle separately observed
- A076 · Mandatory primary · superseded registration response cannot replace current tokens

## T020 Real browser registration

- A077 · Mandatory primary · real Express POST receipt matches browser correlation
- A078 · Mandatory primary · 201 yields intended route
- A079 · Mandatory primary · independent User Session RefreshToken rows linked
- A080 · Mandatory supporting · sessionStorage-only persistence
- A081 · Mandatory primary · duplicate retry rejected without writes
- A082 · Mandatory primary · current account resolves through actual rewrite

## T021 Unique-index contention

- A083 · Mandatory primary · production precheck returns no account
- A084 · Mandatory primary · production INSERT actually waits on independent writer
- A085 · Mandatory primary · commit yields HTTP 409 and one writer account
- A086 · Mandatory primary · rollback releases insert and yields 201 with one session and refresh row
- A087 · Mandatory supporting · protected state remains unchanged outside intended deltas

## T022 Duplicate disclosure

- A088 · Contract-deferred · Approved duplicate disclosure and enumeration policy

## T023 Post-commit recovery

- A089 · Contract-deferred · Approved acknowledgement and retry policy after committed user or session
