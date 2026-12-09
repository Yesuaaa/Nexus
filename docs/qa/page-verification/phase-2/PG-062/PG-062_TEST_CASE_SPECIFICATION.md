# PG-062 comprehensive test case specification

All runtime commands and results are **PLANNED — NOT EXECUTED**. F/T/A/V/E/CV/H identifiers carry the PG-062 prefix. T and F families are trace identifiers, outside the scored assertion denominator. No existing assertions are removed. Cases require every mandatory primary/supporting predicate and mapped concrete variant.

| Case | Atomic family                                          | Disposition | Primary  | Selection                                                |
| ---- | ------------------------------------------------------ | ----------- | -------- | -------------------------------------------------------- |
| T001 | F001 Independent endpoint admission                    | NEW         | API      | apps/api/tests/features/auth/pg062-settings.test.ts      |
| T002 | F002 Settings read projection and order                | ADDITIVE    | API      | S1 plus supporting checks                                |
| T003 | F003 Preference and appearance merge                   | ADDITIVE    | API      | S1 plus supporting checks                                |
| T004 | F004 Validation and unchanged state                    | ADDITIVE    | API      | S1 plus supporting checks                                |
| T005 | F005 Read normalization and devices                    | NEW         | UNIT     | apps/api/tests/features/auth/pg062-settings-unit.test.ts |
| T006 | F006 Session revoke scope and cascade                  | ADDITIVE    | API      | S1 plus supporting checks                                |
| T007 | F007 Credential max and incorrect current              | EXISTING    | API      | S2 nested 1–2                                            |
| T008 | F008 Own password change and minimum                   | ADDITIVE    | API      | S2 nested 3 plus supporting checks                       |
| T009 | F009 Workflow bell toggle consumer                     | NEW         | API      | apps/api/tests/features/auth/pg062-settings.test.ts      |
| T010 | F010 Settings shell and retained roles                 | ADDITIVE    | BROWSER  | S3 role loop plus supporting checks                      |
| T011 | F011 Retained appearance                               | EXISTING    | BROWSER  | S3 appearance, replacement and theme loops               |
| T012 | F012 Initial read and preference retry                 | EXISTING    | BROWSER  | S4 declarations 1–2                                      |
| T013 | F013 Revoke and password error recovery                | EXISTING    | BROWSER  | S4 declarations 3–4                                      |
| T014 | F014 Revoked browser and password choice               | EXISTING    | BROWSER  | S5 both declarations                                     |
| T015 | F015 Dirty draft, cancel and downstream dates          | NEW         | BROWSER  | apps/web/e2e/settings/pg062-settings.spec.ts             |
| T016 | F016 Keyboard, focus and geometry                      | NEW         | BROWSER  | apps/web/e2e/settings/pg062-settings.spec.ts             |
| T017 | F017 Password validation and pending                   | NEW         | BROWSER  | apps/web/e2e/settings/pg062-settings.spec.ts             |
| T018 | F018 Async teardown and obsolete delivery              | NEW         | BROWSER  | apps/web/e2e/settings/pg062-settings.spec.ts             |
| T019 | F019 Real auth/settings rewrite                        | NEW         | REWRITE  | apps/web/e2e-integrated/settings/pg062-rewrite.spec.ts   |
| T020 | F020 Concurrent independent JSONB writes               | NEW         | NATIVE   | apps/api/tests/support/pg062-settings-native.ts          |
| T021 | F021 Concurrent current-password snapshot              | NEW         | NATIVE   | apps/api/tests/support/pg062-settings-native.ts          |
| T022 | F022 Preference ordering and uncertain acknowledgement | DEFER       | CONTRACT | Deferred                                                 |
| T023 | F023 Credential race policy                            | DEFER       | CONTRACT | Deferred                                                 |
| T024 | F024 Malformed success and focus restoration           | DEFER       | CONTRACT | Deferred                                                 |
| T025 | F025 Original responsive regression loop               | EXISTING    | BROWSER  | S4 declaration 5                                         |

## Execution checklists

For each variant, arrange only its mapped preconditions, execute the actual operation named below, verify each mapped assertion independently, collect raw redacted evidence and release owned resources. A failed fixture or locator blocks its descendants only. Artifact convention: PG-062/<attempt>/<case>/<variant>/{preflight,receipt,assertions,state,exit}. Use the isolated fixture and observer for its layer in the runner plan. For negative mutations, sample protected state independently even when response verification fails.

### T001 Independent endpoint admission

NEW · API · apps/api/tests/features/auth/pg062-settings.test.ts. Production trace: settings.controller.ts / settings.service.ts / auth.middleware.ts. Edge, coverage and H001 mappings use the IDs below.

| Assertion | Classification       | Acceptance predicate                                                 |
| --------- | -------------------- | -------------------------------------------------------------------- |
| A001      | Mandatory primary    | 401 for each rejected credential                                     |
| A002      | Mandatory primary    | No response fields containing settings, password or session metadata |
| A003      | Mandatory supporting | User and foreign Session/RefreshToken projections unchanged          |

| Variant | Operation and fixture lane                          | Applicable assertions |
| ------- | --------------------------------------------------- | --------------------- |
| V001    | GET /settings • no bearer                           | A001, A002, A003      |
| V002    | GET /settings • bad bearer                          | A001, A002, A003      |
| V003    | GET /settings • expired access token                | A001, A002, A003      |
| V004    | GET /settings • expired session row                 | A001, A002, A003      |
| V005    | GET /settings • revoked session                     | A001, A002, A003      |
| V006    | GET /settings • inactive user                       | A001, A002, A003      |
| V007    | GET /settings • soft-deleted user                   | A001, A002, A003      |
| V008    | PATCH /settings • no bearer                         | A001, A002, A003      |
| V009    | PATCH /settings • bad bearer                        | A001, A002, A003      |
| V010    | PATCH /settings • expired access token              | A001, A002, A003      |
| V011    | PATCH /settings • expired session row               | A001, A002, A003      |
| V012    | PATCH /settings • revoked session                   | A001, A002, A003      |
| V013    | PATCH /settings • inactive user                     | A001, A002, A003      |
| V014    | PATCH /settings • soft-deleted user                 | A001, A002, A003      |
| V015    | DELETE /sessions/:id • no bearer                    | A001, A002, A003      |
| V016    | DELETE /sessions/:id • bad bearer                   | A001, A002, A003      |
| V017    | DELETE /sessions/:id • expired access token         | A001, A002, A003      |
| V018    | DELETE /sessions/:id • expired session row          | A001, A002, A003      |
| V019    | DELETE /sessions/:id • revoked session              | A001, A002, A003      |
| V020    | DELETE /sessions/:id • inactive user                | A001, A002, A003      |
| V021    | DELETE /sessions/:id • soft-deleted user            | A001, A002, A003      |
| V022    | POST /sessions/revoke-others • no bearer            | A001, A002, A003      |
| V023    | POST /sessions/revoke-others • bad bearer           | A001, A002, A003      |
| V024    | POST /sessions/revoke-others • expired access token | A001, A002, A003      |
| V025    | POST /sessions/revoke-others • expired session row  | A001, A002, A003      |
| V026    | POST /sessions/revoke-others • revoked session      | A001, A002, A003      |
| V027    | POST /sessions/revoke-others • inactive user        | A001, A002, A003      |
| V028    | POST /sessions/revoke-others • soft-deleted user    | A001, A002, A003      |
| V029    | POST /sessions/revoke-all • no bearer               | A001, A002, A003      |
| V030    | POST /sessions/revoke-all • bad bearer              | A001, A002, A003      |
| V031    | POST /sessions/revoke-all • expired access token    | A001, A002, A003      |
| V032    | POST /sessions/revoke-all • expired session row     | A001, A002, A003      |
| V033    | POST /sessions/revoke-all • revoked session         | A001, A002, A003      |
| V034    | POST /sessions/revoke-all • inactive user           | A001, A002, A003      |
| V035    | POST /sessions/revoke-all • soft-deleted user       | A001, A002, A003      |
| V036    | POST /change-password • no bearer                   | A001, A002, A003      |
| V037    | POST /change-password • bad bearer                  | A001, A002, A003      |
| V038    | POST /change-password • expired access token        | A001, A002, A003      |
| V039    | POST /change-password • expired session row         | A001, A002, A003      |
| V040    | POST /change-password • revoked session             | A001, A002, A003      |
| V041    | POST /change-password • inactive user               | A001, A002, A003      |
| V042    | POST /change-password • soft-deleted user           | A001, A002, A003      |

### T002 Settings read projection and order

ADDITIVE · API · S1. Production trace: settings.controller.ts / settings.service.ts / auth.middleware.ts. Edge, coverage and H002 mappings use the IDs below.

| Assertion | Classification       | Acceptance predicate                                                                    |
| --------- | -------------------- | --------------------------------------------------------------------------------------- |
| A004      | Mandatory primary    | 200                                                                                     |
| A005      | Mandatory primary    | Exact preference fields/timeZone/dateFormat/timeFormat/workflowNotifications/appearance |
| A006      | Mandatory primary    | Exact ordered valid own session IDs                                                     |
| A007      | Mandatory primary    | Exact session keys id/device/location/createdAt/lastActiveAt/current                    |
| A008      | Mandatory primary    | Exactly one current flag matching bearer session                                        |
| A009      | Mandatory primary    | Expired and foreign IDs excluded                                                        |
| A010      | Mandatory supporting | Domain state unchanged allowing only stale current session touch                        |

| Variant | Operation and fixture lane                                                                                    | Applicable assertions                    |
| ------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| V043    | USER                                                                                                          | A004, A005, A006, A007, A008, A009, A010 |
| V044    | STAFF                                                                                                         | A004, A005, A006, A007, A008, A009, A010 |
| V045    | ADMIN                                                                                                         | A004, A005, A006, A007, A008, A009, A010 |
| V046    | SUPERADMIN with three own sessions including two same-createdAt IDs A and B plus expired and foreign sessions | A004, A005, A006, A007, A008, A009, A010 |

### T003 Preference and appearance merge

ADDITIVE · API · S1. Production trace: settings.controller.ts / settings.service.ts / auth.middleware.ts. Edge, coverage and H003 mappings use the IDs below.

| Assertion | Classification       | Acceptance predicate                          |
| --------- | -------------------- | --------------------------------------------- |
| A011      | Mandatory primary    | 200                                           |
| A012      | Mandatory primary    | Exact preference response                     |
| A013      | Mandatory primary    | Preserve appearance on full preference write  |
| A014      | Mandatory primary    | Preserve four preferences on appearance write |
| A015      | Mandatory primary    | Preserve private profileAbout in SQL          |
| A016      | Mandatory primary    | Exclude profileAbout from response            |
| A017      | Mandatory supporting | Foreign settings unchanged                    |

| Variant | Operation and fixture lane                                                                  | Applicable assertions                    |
| ------- | ------------------------------------------------------------------------------------------- | ---------------------------------------- |
| V047    | Full preferences and separate appearance with own profileAbout sentinel and foreign account | A011, A012, A013, A014, A015, A016, A017 |
| V048    | exact repeated preferences                                                                  | A011, A012, A013, A014, A015, A016, A017 |

### T004 Validation and unchanged state

ADDITIVE · API · S1. Production trace: settings.controller.ts / settings.service.ts / auth.middleware.ts. Edge, coverage and H004 mappings use the IDs below.

| Assertion | Classification       | Acceptance predicate                           |
| --------- | -------------------- | ---------------------------------------------- |
| A018      | Mandatory primary    | 400                                            |
| A019      | Mandatory primary    | Exact validation message for applicable branch |
| A020      | Mandatory primary    | No settings/credential/history mutation        |
| A021      | Mandatory supporting | Foreign state unchanged                        |

| Variant | Operation and fixture lane             | Applicable assertions  |
| ------- | -------------------------------------- | ---------------------- |
| V049    | null                                   | A018, A019, A020, A021 |
| V050    | array                                  | A018, A019, A020, A021 |
| V051    | empty object                           | A018, A019, A020, A021 |
| V052    | omit each of four fields               | A018, A019, A020, A021 |
| V053    | unknown field                          | A018, A019, A020, A021 |
| V054    | non-boolean switch                     | A018, A019, A020, A021 |
| V055    | invalid date enum                      | A018, A019, A020, A021 |
| V056    | invalid time enum                      | A018, A019, A020, A021 |
| V057    | empty timezone                         | A018, A019, A020, A021 |
| V058    | invalid timezone                       | A018, A019, A020, A021 |
| V059    | timezone 101 chars                     | A018, A019, A020, A021 |
| V060    | appearance system                      | A018, A019, A020, A021 |
| V061    | appearance null                        | A018, A019, A020, A021 |
| V062    | mixed appearance with full preferences | A018, A019, A020, A021 |

### T005 Read normalization and devices

NEW · UNIT · apps/api/tests/features/auth/pg062-settings-unit.test.ts. Production trace: settings.service.ts:13–112. Edge, coverage and H005 mappings use the IDs below.

| Assertion | Classification    | Acceptance predicate                                       |
| --------- | ----------------- | ---------------------------------------------------------- |
| A022      | Mandatory primary | Exact default tuple or independently specified valid tuple |
| A023      | Mandatory primary | Independent appearance normalization                       |
| A024      | Mandatory primary | Exact device label on agent variants                       |

| Variant | Operation and fixture lane    | Applicable assertions |
| ------- | ----------------------------- | --------------------- |
| V063    | null and array                | A022, A023            |
| V064    | empty object                  | A022, A023            |
| V065    | partial valid object          | A022, A023            |
| V066    | bad enum with dark appearance | A022, A023            |
| V067    | profileAbout and dark         | A022, A023            |
| V068    | unknown stored field          | A022, A023            |
| V069    | null agent                    | A024                  |
| V070    | Windows Chrome                | A024                  |
| V071    | iOS Safari                    | A024                  |
| V072    | Edge on Windows               | A024                  |

### T006 Session revoke scope and cascade

ADDITIVE · API · S1. Production trace: settings.controller.ts / settings.service.ts / auth.middleware.ts. Edge, coverage and H006 mappings use the IDs below.

| Assertion | Classification       | Acceptance predicate                           |
| --------- | -------------------- | ---------------------------------------------- |
| A025      | Mandatory primary    | Exact 404 or 204 status                        |
| A026      | Mandatory primary    | Exact surviving own Session IDs                |
| A027      | Mandatory primary    | Exact surviving RefreshToken session IDs       |
| A028      | Mandatory supporting | Foreign sessions and refresh records unchanged |
| A029      | Mandatory supporting | Settings and credentials unchanged             |
| A030      | Mandatory primary    | Revoked session /me returns 401                |
| A031      | Mandatory primary    | Revoked refresh returns 401                    |
| A032      | Mandatory primary    | Retained bearer /me returns 200                |

| Variant | Operation and fixture lane | Applicable assertions                          |
| ------- | -------------------------- | ---------------------------------------------- |
| V073    | Foreign ID                 | A025, A026, A027, A028, A029, A032             |
| V074    | missing ID                 | A025, A026, A027, A028, A029, A032             |
| V075    | own other ID               | A025, A026, A027, A028, A029, A030, A031, A032 |
| V076    | own current ID             | A025, A026, A027, A028, A029, A030, A031       |
| V077    | others with peers          | A025, A026, A027, A028, A029, A030, A031, A032 |
| V078    | others with only current   | A025, A026, A027, A028, A029, A032             |
| V079    | all                        | A025, A026, A027, A028, A029, A030, A031       |

### T007 Credential max and incorrect current

EXISTING · API · S2 nested 1–2. Production trace: settings.controller.ts / settings.service.ts / auth.middleware.ts. Edge, coverage and H007 mappings use the IDs below.

| Assertion | Classification    | Acceptance predicate                                  |
| --------- | ----------------- | ----------------------------------------------------- |
| A033      | Mandatory primary | Original 400 rejection assertions                     |
| A034      | Mandatory primary | Original old-credential verification and login        |
| A035      | Mandatory primary | Original 204 maximum-byte change                      |
| A036      | Mandatory primary | Original new hash verification and old hash rejection |
| A037      | Mandatory primary | Original session count and /me                        |
| A038      | Mandatory primary | Original old/new login and hash omission              |

| Variant | Operation and fixture lane                                            | Applicable assertions  |
| ------- | --------------------------------------------------------------------- | ---------------------- |
| V080    | Existing regression first nested subtest wrong current and 1025 bytes | A033, A034             |
| V081    | second nested subtest 1024 bytes                                      | A035, A036, A037, A038 |

### T008 Own password change and minimum

ADDITIVE · API · S2 nested 3. Production trace: settings.controller.ts / settings.service.ts / auth.middleware.ts. Edge, coverage and H008 mappings use the IDs below.

| Assertion | Classification       | Acceptance predicate                     |
| --------- | -------------------- | ---------------------------------------- |
| A039      | Mandatory primary    | Exact 204 for valid own change           |
| A040      | Mandatory primary    | Old verifier false                       |
| A041      | Mandatory primary    | New verifier true                        |
| A042      | Mandatory supporting | Foreign password and updatedAt unchanged |
| A043      | Mandatory supporting | Actor own sessions and refresh unchanged |
| A044      | Mandatory primary    | Existing old/new login assertions kept   |

| Variant | Operation and fixture lane                                          | Applicable assertions              |
| ------- | ------------------------------------------------------------------- | ---------------------------------- |
| V082    | Existing regression third nested subtest 12 chars with targetUserId | A039, A040, A041, A042, A043, A044 |
| V083    | USER exact 12-character self-service                                | A039, A040, A041, A042, A043, A044 |
| V084    | STAFF exact 12-character self-service                               | A039, A040, A041, A042, A043, A044 |
| V085    | ADMIN exact 12-character self-service                               | A039, A040, A041, A042, A043, A044 |
| V086    | SUPERADMIN exact 12-character self-service                          | A039, A040, A041, A042, A043, A044 |

### T009 Workflow bell toggle consumer

NEW · API · apps/api/tests/features/auth/pg062-settings.test.ts. Production trace: settings.controller.ts / settings.service.ts / auth.middleware.ts. Edge, coverage and H009 mappings use the IDs below.

| Assertion | Classification       | Acceptance predicate                           |
| --------- | -------------------- | ---------------------------------------------- |
| A045      | Mandatory primary    | Disabled GET returns exact empty/count zero    |
| A046      | Mandatory supporting | Stored A notification unchanged while hidden   |
| A047      | Mandatory primary    | Reenabled GET restores exact A ID/unread count |
| A048      | Mandatory supporting | B response unchanged                           |

| Variant | Operation and fixture lane                                                         | Applicable assertions  |
| ------- | ---------------------------------------------------------------------------------- | ---------------------- |
| V087    | Synthetic already stored notification owned by A and unrelated B, turn off then on | A045, A046, A047, A048 |

### T010 Settings shell and retained roles

ADDITIVE · BROWSER · S3 role loop. Production trace: settings-page.tsx / preferences-provider.tsx. Edge, coverage and H010 mappings use the IDs below.

| Assertion | Classification    | Acceptance predicate                                   |
| --------- | ----------------- | ------------------------------------------------------ |
| A049      | Mandatory primary | Settings heading and Security tab                      |
| A050      | Mandatory primary | Role-specific account menu and billing guard preserved |
| A051      | Mandatory primary | Original screenshots captured                          |
| A052      | Mandatory primary | Anonymous login redirect                               |
| A053      | Mandatory primary | No mounted Settings body for anonymous                 |

| Variant | Operation and fixture lane    | Applicable assertions |
| ------- | ----------------------------- | --------------------- |
| V088    | USER original 1440×1000       | A049, A050, A051      |
| V089    | USER original 390×844         | A049, A051            |
| V090    | STAFF original 1440×1000      | A049, A050, A051      |
| V091    | STAFF original 390×844        | A049, A051            |
| V092    | ADMIN original 1440×1000      | A049, A050, A051      |
| V093    | ADMIN original 390×844        | A049, A051            |
| V094    | SUPERADMIN original 1440×1000 | A049, A050, A051      |
| V095    | SUPERADMIN original 390×844   | A049, A051            |
| V096    | Anonymous direct route        | A052, A053            |

### T011 Retained appearance

EXISTING · BROWSER · S3 appearance, replacement and theme loops. Production trace: settings-page.tsx / preferences-provider.tsx. Edge, coverage and H011 mappings use the IDs below.

| Assertion | Classification    | Acceptance predicate                                |
| --------- | ----------------- | --------------------------------------------------- |
| A054      | Mandatory primary | Exact appearance PATCH body and persisted mock read |
| A055      | Mandatory primary | Actual color-scheme                                 |
| A056      | Mandatory primary | Visible failure and optimistic rollback             |
| A057      | Mandatory primary | Original account replacement appearance             |
| A058      | Mandatory primary | Original CSS/focus/screenshot predicates            |

| Variant | Operation and fixture lane                               | Applicable assertions |
| ------- | -------------------------------------------------------- | --------------------- |
| V097    | USER original appearance save/reload/reject/logout       | A054, A055, A056      |
| V098    | STAFF original appearance save/reload/reject/logout      | A054, A055, A056      |
| V099    | ADMIN original appearance save/reload/reject/logout      | A054, A055, A056      |
| V100    | SUPERADMIN original appearance save/reload/reject/logout | A054, A055, A056      |
| V101    | Original USER A → USER B                                 | A057                  |
| V102    | light original CSS/focus lane 1440×900                   | A058                  |
| V103    | light original CSS/focus lane 390×844                    | A058                  |
| V104    | dark original CSS/focus lane 1440×900                    | A058                  |
| V105    | dark original CSS/focus lane 390×844                     | A058                  |

### T012 Initial read and preference retry

EXISTING · BROWSER · S4 declarations 1–2. Production trace: settings-page.tsx / preferences-provider.tsx. Edge, coverage and H012 mappings use the IDs below.

| Assertion | Classification    | Acceptance predicate                      |
| --------- | ----------------- | ----------------------------------------- |
| A059      | Mandatory primary | Initial error visible                     |
| A060      | Mandatory primary | Successful retry displays recovered state |
| A061      | Mandatory primary | Failed save preserves draft               |
| A062      | Mandatory primary | Retry sends original intended payload     |
| A063      | Mandatory primary | Successful retry renders saved state      |

| Variant | Operation and fixture lane       | Applicable assertions |
| ------- | -------------------------------- | --------------------- |
| V106    | Initial failure and Try again    | A059, A060            |
| V107    | Failed preference save and retry | A061, A062, A063      |

### T013 Revoke and password error recovery

EXISTING · BROWSER · S4 declarations 3–4. Production trace: settings-page.tsx / preferences-provider.tsx. Edge, coverage and H013 mappings use the IDs below.

| Assertion | Classification    | Acceptance predicate                      |
| --------- | ----------------- | ----------------------------------------- |
| A064      | Mandatory primary | Failed revoke leaves target visible       |
| A065      | Mandatory primary | Retry removes only target                 |
| A066      | Mandatory primary | Password rejection preserves inputs       |
| A067      | Mandatory primary | Password success advances optional logout |
| A068      | Mandatory primary | No implicit revoke-all                    |

| Variant | Operation and fixture lane            | Applicable assertions |
| ------- | ------------------------------------- | --------------------- |
| V108    | Individual revoke fails then succeeds | A064, A065            |
| V109    | Password fails then succeeds          | A066, A067, A068      |

### T014 Revoked browser and password choice

EXISTING · BROWSER · S5 both declarations. Production trace: settings-page.tsx / preferences-provider.tsx. Edge, coverage and H014 mappings use the IDs below.

| Assertion | Classification    | Acceptance predicate                                                                          |
| --------- | ----------------- | --------------------------------------------------------------------------------------------- |
| A069      | Mandatory primary | Transient original response guards retain portal                                              |
| A070      | Mandatory primary | Confirmed original transition removes expected sessions and returns affected browser to login |
| A071      | Mandatory primary | Retained optional logout guards preserved                                                     |

| Variant | Operation and fixture lane                    | Applicable assertions |
| ------- | --------------------------------------------- | --------------------- |
| V110    | Password no, then confirmed all-device logout | A070, A071            |
| V111    | Individual revoke after transient 503         | A069, A070, A071      |
| V112    | Individual revoke after transient 403         | A069, A070, A071      |

### T015 Dirty draft, cancel and downstream dates

NEW · BROWSER · apps/web/e2e/settings/pg062-settings.spec.ts. Production trace: settings-page.tsx / preferences-provider.tsx. Edge, coverage and H015 mappings use the IDs below.

| Assertion | Classification    | Acceptance predicate                                                    |
| --------- | ----------------- | ----------------------------------------------------------------------- |
| A072      | Mandatory primary | Save initially disabled                                                 |
| A073      | Mandatory primary | Draft edits enable Save                                                 |
| A074      | Mandatory primary | No PATCH until Save                                                     |
| A075      | Mandatory primary | Cancel restores exact original values                                   |
| A076      | Mandatory primary | Tab crossing retains shared unsaved draft                               |
| A077      | Mandatory primary | Exact PATCH strips appearance                                           |
| A078      | Mandatory primary | Last active presentation equals independent date/time oracle after save |

| Variant | Operation and fixture lane                                  | Applicable assertions                    |
| ------- | ----------------------------------------------------------- | ---------------------------------------- |
| V113    | Preferences UTC and Asia/Manila, epoch 2026-01-01T23:15:00Z | A072, A073, A074, A075, A076, A077, A078 |
| V114    | switch Notifications then back                              | A072, A073, A074, A075, A076, A077, A078 |
| V115    | Cancel                                                      | A072, A073, A074, A075, A076, A077, A078 |
| V116    | independent save and return to Security                     | A072, A073, A074, A075, A076, A077, A078 |

### T016 Keyboard, focus and geometry

NEW · BROWSER · apps/web/e2e/settings/pg062-settings.spec.ts. Production trace: settings-page.tsx / preferences-provider.tsx. Edge, coverage and H016 mappings use the IDs below.

| Assertion | Classification    | Acceptance predicate                                  |
| --------- | ----------------- | ----------------------------------------------------- |
| A079      | Mandatory primary | Tablist arrow changes active tab                      |
| A080      | Mandatory primary | Tab enters enabled select                             |
| A081      | Mandatory primary | Keyboard switch toggles                               |
| A082      | Mandatory primary | Sidebar focus equals exact destination ID             |
| A083      | Mandatory primary | Escape dismisses password dialog                      |
| A084      | Mandatory primary | Cancel returns to exact surviving session opener      |
| A085      | Mandatory primary | Non-surviving opener yields continued keyboard access |
| A086      | Mandatory primary | No document overflow                                  |
| A087      | Mandatory primary | Exact icon boundary                                   |
| A088      | Mandatory primary | Exact grid topology                                   |
| A089      | Mandatory primary | Confirmation feedback visible                         |

| Variant | Operation and fixture lane                 | Applicable assertions                                            |
| ------- | ------------------------------------------ | ---------------------------------------------------------------- |
| V117    | 399x844                                    | A079, A080, A081, A082, A083, A084, A085, A086, A087, A088, A089 |
| V118    | 400x844                                    | A079, A080, A081, A082, A083, A084, A085, A086, A087, A088, A089 |
| V119    | 639x900                                    | A079, A080, A081, A082, A083, A084, A085, A086, A087, A088, A089 |
| V120    | 640x900                                    | A079, A080, A081, A082, A083, A084, A085, A086, A087, A088, A089 |
| V121    | 1023x900                                   | A079, A080, A081, A082, A083, A084, A085, A086, A087, A088, A089 |
| V122    | 1024x900                                   | A079, A080, A081, A082, A083, A084, A085, A086, A087, A088, A089 |
| V123    | original 390x844 and 1440x900 supplemental | A079, A080, A081, A082, A083, A084, A085, A086, A087, A088, A089 |

### T017 Password validation and pending

NEW · BROWSER · apps/web/e2e/settings/pg062-settings.spec.ts. Production trace: settings-page.tsx / preferences-provider.tsx. Edge, coverage and H017 mappings use the IDs below.

| Assertion | Classification    | Acceptance predicate                                  |
| --------- | ----------------- | ----------------------------------------------------- |
| A090      | Mandatory primary | Native invalid focus is first invalid native control  |
| A091      | Mandatory primary | Native invalid sends zero POST                        |
| A092      | Mandatory primary | Exact mismatch feedback and no POST                   |
| A093      | Mandatory primary | Exact weak feedback and no POST                       |
| A094      | Mandatory primary | Pending submit disables controls                      |
| A095      | Mandatory primary | Escape preserves pending dialog                       |
| A096      | Mandatory primary | Failed response shows error and preserves inputs      |
| A097      | Mandatory primary | Valid retry posts exactly currentPassword/newPassword |

| Variant | Operation and fixture lane           | Applicable assertions  |
| ------- | ------------------------------------ | ---------------------- |
| V124    | Empty current                        | A090, A091             |
| V125    | short new                            | A090, A091             |
| V126    | empty confirmation                   | A090, A091             |
| V127    | mismatch with otherwise valid inputs | A092                   |
| V128    | matched weak                         | A093                   |
| V129    | valid held then 400 and retry        | A094, A095, A096, A097 |

### T018 Async teardown and obsolete delivery

NEW · BROWSER · apps/web/e2e/settings/pg062-settings.spec.ts. Production trace: settings-page.tsx / preferences-provider.tsx. Edge, coverage and H018 mappings use the IDs below.

| Assertion | Classification    | Acceptance predicate                           |
| --------- | ----------------- | ---------------------------------------------- |
| A098      | Mandatory primary | Upstream saw exact GET                         |
| A099      | Mandatory primary | Browser failure records transport abort        |
| A100      | Mandatory primary | Old HTTP body consumed in signal-ignoring lane |
| A101      | Mandatory primary | B fields/sessions remain exact                 |
| A102      | Mandatory primary | Old error absent in B                          |
| A103      | Mandatory primary | B bearer/settings scope never mixed with A     |

| Variant | Operation and fixture lane                                              | Applicable assertions  |
| ------- | ----------------------------------------------------------------------- | ---------------------- |
| V130    | Owned browser transport held after baseline                             | A098, A099             |
| V131    | separate signal-ignoring 200 lane                                       | A100, A101, A103       |
| V132    | separate signal-ignoring 503 lane                                       | A100, A101, A102, A103 |
| V133    | Same context A logout → B login → A reauthentication; disjoint fixtures | A101, A103             |

### T019 Real auth/settings rewrite

NEW · REWRITE · apps/web/e2e-integrated/settings/pg062-rewrite.spec.ts. Production trace: next.config.ts / app.ts:159 / settingsRouter. Edge, coverage and H019 mappings use the IDs below.

| Assertion | Classification       | Acceptance predicate                                  |
| --------- | -------------------- | ----------------------------------------------------- |
| A104      | Mandatory primary    | Matching browser/Express correlation for actual route |
| A105      | Mandatory primary    | Exact PATCH body                                      |
| A106      | Mandatory primary    | Browser remount reflects same persisted A preferences |
| A107      | Mandatory supporting | Independent SQL verifies A patch and unchanged B      |
| A108      | Mandatory primary    | Direct anonymous 401                                  |
| A109      | Mandatory primary    | Foreign session DELETE 404                            |
| A110      | Mandatory primary    | No synthetic auth material appears in archive         |

| Variant | Operation and fixture lane                                                      | Applicable assertions  |
| ------- | ------------------------------------------------------------------------------- | ---------------------- |
| V134    | ADMIN A actual same-origin initial GET and PATCH UTC / YYYY-MM-DD / 24h / false | A104, A105, A107, A110 |
| V135    | ADMIN remount after durable save with fresh GET                                 | A104, A106, A107, A110 |
| V136    | Direct anonymous GET /api/auth/settings                                         | A108, A110             |
| V137    | A authenticated direct DELETE of B session                                      | A109, A110             |

### T020 Concurrent independent JSONB writes

NEW · NATIVE · apps/api/tests/support/pg062-settings-native.ts. Production trace: settings.service.ts:updateSettings or auth.repository.ts:updatePassword. Edge, coverage and H020 mappings use the IDs below.

| Assertion | Classification       | Acceptance predicate                             |
| --------- | -------------------- | ------------------------------------------------ |
| A111      | Mandatory primary    | Original UPDATE dispatch and completion distinct |
| A112      | Mandatory primary    | Actual reader/writer PID and writer xid distinct |
| A113      | Mandatory primary    | Actual waiting lock observed                     |
| A114      | Mandatory primary    | Exact response after independent commit          |
| A115      | Mandatory primary    | Committed final JSON includes both patches       |
| A116      | Mandatory primary    | Rollback excludes writer patch                   |
| A117      | Mandatory supporting | Foreign and protected tables unchanged           |

| Variant | Operation and fixture lane                                                                               | Applicable assertions              |
| ------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| V138    | Independent appearance writer holds A, commits dark before original hydrated preference UPDATE completes | A111, A112, A113, A114, A115, A117 |
| V139    | Independent writer holds A's dark change, rolls back before original preference UPDATE completes         | A111, A112, A113, A116, A117       |

### T021 Concurrent current-password snapshot

NEW · NATIVE · apps/api/tests/support/pg062-settings-native.ts. Production trace: settings.service.ts:updateSettings or auth.repository.ts:updatePassword. Edge, coverage and H021 mappings use the IDs below.

| Assertion | Classification       | Acceptance predicate                                              |
| --------- | -------------------- | ----------------------------------------------------------------- |
| A118      | Mandatory primary    | Actual auth reads of same original hash characterized as booleans |
| A119      | Mandatory primary    | Genuine conditionality or unconditional user update recorded      |
| A120      | Mandatory primary    | Observed row-lock wait                                            |
| A121      | Mandatory primary    | Exact status pair for recorded schedule                           |
| A122      | Mandatory supporting | Independently verified winning credential and unchanged sessions  |
| A123      | Mandatory primary    | Rollback preserves expected surviving credential                  |
| A124      | Mandatory supporting | Foreign state unchanged                                           |

| Variant | Operation and fixture lane                                                                                              | Applicable assertions        |
| ------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| V140    | Two authorized old-hash reads settle before either password update; release and commit first production change          | A118, A119, A124             |
| V141    | Release second original production update after first commit; both return 204; second credential verifies               | A119, A121, A122, A124       |
| V142    | Independent User lock holder rolls back while original production password UPDATE waits; sole real mutation returns 204 | A119, A120, A122, A123, A124 |

### T022 Preference ordering and uncertain acknowledgement

DEFER · CONTRACT · Decision owner review only. Production trace: Gaps and Dependencies decision register. Edge, coverage and H022 mappings use the IDs below.

| Assertion | Classification | Acceptance predicate                                                                                      |
| --------- | -------------- | --------------------------------------------------------------------------------------------------------- |
| A125      | Deferred       | Decide whether last writer and re-read suffice or if version conflict/explicit reconciliation is required |

| Variant | Operation and fixture lane                                                          | Applicable assertions |
| ------- | ----------------------------------------------------------------------------------- | --------------------- |
| V143    | Simultaneous full preference writes, or successful commit with lost acknowledgement | A125                  |

### T023 Credential race policy

DEFER · CONTRACT · Decision owner review only. Production trace: Gaps and Dependencies decision register. Edge, coverage and H023 mappings use the IDs below.

| Assertion | Classification | Acceptance predicate                                                         |
| --------- | -------------- | ---------------------------------------------------------------------------- |
| A126      | Deferred       | Decide whether the second writer must revalidate current password atomically |

| Variant | Operation and fixture lane                                           | Applicable assertions |
| ------- | -------------------------------------------------------------------- | --------------------- |
| V144    | Two legitimate requests both authenticated against same old password | A126                  |

### T024 Malformed success and focus restoration

DEFER · CONTRACT · Decision owner review only. Production trace: Gaps and Dependencies decision register. Edge, coverage and H024 mappings use the IDs below.

| Assertion | Classification | Acceptance predicate                                                      |
| --------- | -------------- | ------------------------------------------------------------------------- |
| A127      | Deferred       | Decide consumer fallback for malformed successful settings DTO.           |
| A129      | Deferred       | Decide exact surviving opener restoration for controlled password dialog. |

| Variant | Operation and fixture lane                                 | Applicable assertions |
| ------- | ---------------------------------------------------------- | --------------------- |
| V145    | Malformed successful settings DTO                          | A127                  |
| V146    | controlled password dialog dismissal with surviving opener | A129                  |

### T025 Original responsive regression loop

Retain page-18-regression.spec.ts:312–end. Four iterations in one runner selection. Only the 390 lane visits the modal and captures the screenshot. Use the original browser fixture and attach measured width and original screenshot per iteration.

- A130 Mandatory primary. Security tab visible at each declared viewport.
- A131 Mandatory primary. Document scrollWidth at most window.innerWidth.
- A132 Mandatory primary. 390px screenshot generated.
- A133 Mandatory primary. 390px password dialog opens and Escape removes it.

- V147 1440×900. A130, A131.
- V148 1280×850. A130, A131.
- V149 768×1024. A130, A131.
- V150 390×844. A130, A131, A132, A133.

## Independent expected values and lane prerequisites

- T001. Build a fresh owned admin actor and target session for each denial and route; invalidate mechanisms separately. A revoked session row is removed before the request, an expired persisted session exists with an otherwise eligible JWT, and inactive/deleted accounts retain legal rows. For expired access JWT observe ACCESS_TOKEN_EXPIRED; a persisted session failure may instead emit no code. Missing bearer reports Authentication required. No rejected lane may mutate settings, sessions or credential state.
- T002/T006. Use own IDs S-current, S-A, S-B, S-expired and B-current. Order eligible rows by own S-current newest, then S-A and S-B tied on the earlier createdAt. Give S-current synthetic Windows Chrome and approximate location Synthetic City, and S-B null UA/location. Force lastActiveAt stale only in its separate allowed-touch lane. Fresh observers compare all own and foreign sessions and their refresh children, including expired rows for bulk deletion. A can delete A-current through the direct route. A failed foreign/unknown DELETE preserves all rows; others leaves only the authenticating current session, and all leaves none. Keep revocation proof independent of the browser list.
- T003/T004. A initially holds light and profileAbout = Synthetic biography. B holds its own default object. Save UTC, YYYY-MM-DD, 24h, false and match the exact normalized tuple with light. A singleton dark PATCH changes only appearance, and another full PATCH back to defaults leaves dark. SQL preserves biography while response omits it. Invalid input lanes use otherwise legal tuples except for the named field; malformed shape and enum/type failures get Provide valid preferences, a bogus or empty timezone gets Choose a valid time zone, and invalid singleton appearance gets Choose light or dark appearance.
- T005. Default tuple D is Asia/Manila, MM/DD/YYYY, 12h, true, light. Null, array, empty and unknown stored field return D. Partial UTC returns D with UTC. Invalid enum plus dark returns D with dark. profileAbout plus dark returns D with dark and no profileAbout key. Null agent yields Unknown device; Windows Chrome yields Windows · Chrome, iOS Safari yields iOS · Safari, Windows Chromium with Edg/ yields Windows · Edge. Those fixture strings are synthetic and the labels are fixed independently.
- T007/T008. Existing nested cases already construct the exact ASCII minimum and Unicode byte-cap boundaries with scrypt. Additional role lanes create one same-owner password/session plus separate foreign credential/hash baseline. Confirm every role receives the common change-password permission through actual auth. Inspect output hash with a boolean-only verifier and compare session/refresh IDs individually before any verification login creates new records.
- T009. A and B each get one independent unread WorkflowNotification record. Only userId is required by the schema; optional workflow, event, leave and adjustment links can be null, with synthetic summary/type. Use IDs notification-a and notification-b. A enabled returns only notification-a/count 1; disabled returns []/0; re-enabled returns notification-a/count 1. B independently retains notification-b/count 1 and SQL confirms both stored records unchanged.
- T015. Start with a given stable session timestamp 2026-01-01T23:15:00.000Z. Save UTC/YYYY-MM-DD/24h and return to Security to see 2026-01-01, 23:15. Save Asia/Manila/DD/MM/YYYY/12h on an independent lane to see 02/01/2026, 7:15 AM. Compare downstream bell or Settings session using an actual consumer, normalizing Intl nonbreaking space where needed. A failed request is distinct from lost acknowledgement. Before Save the sidebar uses draft and persisted context remains unchanged.
- T017. Native current-field, new-field and confirmation-field failures have separate variants so a first invalid control never hides a later predicate. For mismatch compare The new passwords do not match. For matched weak values compare the shared password-policy message. On a legal request hold its 400 reply, verify Updating… and pending dismissal controls, then retry only after the alert and inspect the two allowed payload keys.
- T019/T020. Rewrite uses the actual persisted tuple UTC/YYYY-MM-DD/24h/false, including own remount and exact A/B independent row comparison. Native starts A light with defaults and B dark with an unrelated preference. Independent writer commits dark; actual PATCH returns the new four values with dark and SQL shows both operations. Rollback equivalent returns the four values with light and SQL excludes the tentative dark setting. Keep profileAbout and foreign rows intact.
- T021. Both authenticated sessions initially share known credential P0. Admit both and hold real updates after validation. Sequential releases return 204/204 on current source; verifier matches the second legal credential and rejects P0 and the first. For independent writer rollback the lock holder writes a disposable synthetic hash and rolls back; only the real production password update persists. Test verifier before any optional revoke or new login operation. Do not claim policy compliance for the concurrent winner before C002.

## Comprehensive Testing Coverage Matrix

Each row imports the exact independent oracles, setup and reachability from its case and variant register. Evidence provenance is the corresponding S entry where retained; otherwise new static plan. Test method, protected population and isolation dependency come from the layer plan. Cases with category applicability omitted have no separate invariant in that category: server-only mutations own no responsive interaction; pure normalization owns no transport, database, identity or asynchronous behavior; UI-only in-place controls do not grant server permission. Cases involving pending cross-layer effects explicitly include the categories listed below.

| Coverage | Category       | Case | Hypothesis | Assertion IDs                                                    | Variant range | Layer    |
| -------- | -------------- | ---- | ---------- | ---------------------------------------------------------------- | ------------- | -------- |
| CV001    | Negative       | T001 | H001       | A001, A002, A003                                                 | V001–V042     | API      |
| CV002    | Edge case      | T001 | H001       | A001, A002, A003                                                 | V001–V042     | API      |
| CV003    | Security       | T001 | H001       | A001, A002, A003                                                 | V001–V042     | API      |
| CV004    | Abuse case     | T001 | H001       | A001, A002, A003                                                 | V001–V042     | API      |
| CV005    | Data integrity | T001 | H001       | A001, A002, A003                                                 | V001–V042     | API      |
| CV006    | Functional     | T002 | H002       | A004, A005, A006, A007, A008, A009, A010                         | V043–V046     | API      |
| CV007    | Edge case      | T002 | H002       | A004, A005, A006, A007, A008, A009, A010                         | V043–V046     | API      |
| CV008    | Security       | T002 | H002       | A004, A005, A006, A007, A008, A009, A010                         | V043–V046     | API      |
| CV009    | Data integrity | T002 | H002       | A004, A005, A006, A007, A008, A009, A010                         | V043–V046     | API      |
| CV010    | Integration    | T002 | H002       | A004, A005, A006, A007, A008, A009, A010                         | V043–V046     | API      |
| CV011    | Functional     | T003 | H003       | A011, A012, A013, A014, A015, A016, A017                         | V047–V048     | API      |
| CV012    | Edge case      | T003 | H003       | A011, A012, A013, A014, A015, A016, A017                         | V047–V048     | API      |
| CV013    | Abuse case     | T003 | H003       | A011, A012, A013, A014, A015, A016, A017                         | V047–V048     | API      |
| CV014    | Data integrity | T003 | H003       | A011, A012, A013, A014, A015, A016, A017                         | V047–V048     | API      |
| CV015    | Concurrency    | T003 | H003       | A011, A012, A013, A014, A015, A016, A017                         | V047–V048     | API      |
| CV016    | Negative       | T004 | H004       | A018, A019, A020, A021                                           | V049–V062     | API      |
| CV017    | Edge case      | T004 | H004       | A018, A019, A020, A021                                           | V049–V062     | API      |
| CV018    | Abuse case     | T004 | H004       | A018, A019, A020, A021                                           | V049–V062     | API      |
| CV019    | Data integrity | T004 | H004       | A018, A019, A020, A021                                           | V049–V062     | API      |
| CV020    | Functional     | T005 | H005       | A022, A023, A024                                                 | V063–V072     | UNIT     |
| CV021    | Edge case      | T005 | H005       | A022, A023, A024                                                 | V063–V072     | UNIT     |
| CV022    | Data integrity | T005 | H005       | A022, A023, A024                                                 | V063–V072     | UNIT     |
| CV023    | Functional     | T006 | H006       | A025, A026, A027, A028, A029, A030, A031, A032                   | V073–V079     | API      |
| CV024    | Negative       | T006 | H006       | A025, A026, A027, A028, A029, A030, A031, A032                   | V073–V079     | API      |
| CV025    | Edge case      | T006 | H006       | A025, A026, A027, A028, A029, A030, A031, A032                   | V073–V079     | API      |
| CV026    | Security       | T006 | H006       | A025, A026, A027, A028, A029, A030, A031, A032                   | V073–V079     | API      |
| CV027    | Abuse case     | T006 | H006       | A025, A026, A027, A028, A029, A030, A031, A032                   | V073–V079     | API      |
| CV028    | Data integrity | T006 | H006       | A025, A026, A027, A028, A029, A030, A031, A032                   | V073–V079     | API      |
| CV029    | Integration    | T006 | H006       | A025, A026, A027, A028, A029, A030, A031, A032                   | V073–V079     | API      |
| CV030    | Functional     | T007 | H007       | A033, A034, A035, A036, A037, A038                               | V080–V081     | API      |
| CV031    | Negative       | T007 | H007       | A033, A034, A035, A036, A037, A038                               | V080–V081     | API      |
| CV032    | Edge case      | T007 | H007       | A033, A034, A035, A036, A037, A038                               | V080–V081     | API      |
| CV033    | Security       | T007 | H007       | A033, A034, A035, A036, A037, A038                               | V080–V081     | API      |
| CV034    | Data integrity | T007 | H007       | A033, A034, A035, A036, A037, A038                               | V080–V081     | API      |
| CV035    | Functional     | T008 | H008       | A039, A040, A041, A042, A043, A044                               | V082–V086     | API      |
| CV036    | Edge case      | T008 | H008       | A039, A040, A041, A042, A043, A044                               | V082–V086     | API      |
| CV037    | Security       | T008 | H008       | A039, A040, A041, A042, A043, A044                               | V082–V086     | API      |
| CV038    | Abuse case     | T008 | H008       | A039, A040, A041, A042, A043, A044                               | V082–V086     | API      |
| CV039    | Data integrity | T008 | H008       | A039, A040, A041, A042, A043, A044                               | V082–V086     | API      |
| CV040    | Functional     | T009 | H009       | A045, A046, A047, A048                                           | V087–V087     | API      |
| CV041    | Security       | T009 | H009       | A045, A046, A047, A048                                           | V087–V087     | API      |
| CV042    | Data integrity | T009 | H009       | A045, A046, A047, A048                                           | V087–V087     | API      |
| CV043    | Integration    | T009 | H009       | A045, A046, A047, A048                                           | V087–V087     | API      |
| CV044    | Functional     | T010 | H010       | A049, A050, A051, A052, A053                                     | V088–V096     | BROWSER  |
| CV045    | Negative       | T010 | H010       | A049, A050, A051, A052, A053                                     | V088–V096     | BROWSER  |
| CV046    | Security       | T010 | H010       | A049, A050, A051, A052, A053                                     | V088–V096     | BROWSER  |
| CV047    | Accessibility  | T010 | H010       | A049, A050, A051, A052, A053                                     | V088–V096     | BROWSER  |
| CV048    | Integration    | T010 | H010       | A049, A050, A051, A052, A053                                     | V088–V096     | BROWSER  |
| CV049    | Functional     | T011 | H011       | A054, A055, A056, A057, A058                                     | V097–V105     | BROWSER  |
| CV050    | Edge case      | T011 | H011       | A054, A055, A056, A057, A058                                     | V097–V105     | BROWSER  |
| CV051    | Data integrity | T011 | H011       | A054, A055, A056, A057, A058                                     | V097–V105     | BROWSER  |
| CV052    | Recovery       | T011 | H011       | A054, A055, A056, A057, A058                                     | V097–V105     | BROWSER  |
| CV053    | Accessibility  | T011 | H011       | A054, A055, A056, A057, A058                                     | V097–V105     | BROWSER  |
| CV054    | Integration    | T011 | H011       | A054, A055, A056, A057, A058                                     | V097–V105     | BROWSER  |
| CV055    | Functional     | T012 | H012       | A059, A060, A061, A062, A063                                     | V106–V107     | BROWSER  |
| CV056    | Negative       | T012 | H012       | A059, A060, A061, A062, A063                                     | V106–V107     | BROWSER  |
| CV057    | Recovery       | T012 | H012       | A059, A060, A061, A062, A063                                     | V106–V107     | BROWSER  |
| CV058    | Accessibility  | T012 | H012       | A059, A060, A061, A062, A063                                     | V106–V107     | BROWSER  |
| CV059    | Functional     | T013 | H013       | A064, A065, A066, A067, A068                                     | V108–V109     | BROWSER  |
| CV060    | Negative       | T013 | H013       | A064, A065, A066, A067, A068                                     | V108–V109     | BROWSER  |
| CV061    | Security       | T013 | H013       | A064, A065, A066, A067, A068                                     | V108–V109     | BROWSER  |
| CV062    | Recovery       | T013 | H013       | A064, A065, A066, A067, A068                                     | V108–V109     | BROWSER  |
| CV063    | Accessibility  | T013 | H013       | A064, A065, A066, A067, A068                                     | V108–V109     | BROWSER  |
| CV064    | Functional     | T014 | H014       | A069, A070, A071                                                 | V110–V112     | BROWSER  |
| CV065    | Security       | T014 | H014       | A069, A070, A071                                                 | V110–V112     | BROWSER  |
| CV066    | Data integrity | T014 | H014       | A069, A070, A071                                                 | V110–V112     | BROWSER  |
| CV067    | Recovery       | T014 | H014       | A069, A070, A071                                                 | V110–V112     | BROWSER  |
| CV068    | Integration    | T014 | H014       | A069, A070, A071                                                 | V110–V112     | BROWSER  |
| CV069    | Functional     | T015 | H015       | A072, A073, A074, A075, A076, A077, A078                         | V113–V116     | BROWSER  |
| CV070    | Edge case      | T015 | H015       | A072, A073, A074, A075, A076, A077, A078                         | V113–V116     | BROWSER  |
| CV071    | Data integrity | T015 | H015       | A072, A073, A074, A075, A076, A077, A078                         | V113–V116     | BROWSER  |
| CV072    | Recovery       | T015 | H015       | A072, A073, A074, A075, A076, A077, A078                         | V113–V116     | BROWSER  |
| CV073    | Integration    | T015 | H015       | A072, A073, A074, A075, A076, A077, A078                         | V113–V116     | BROWSER  |
| CV074    | Functional     | T016 | H016       | A079, A080, A081, A082, A083, A084, A085, A086, A087, A088, A089 | V117–V123     | BROWSER  |
| CV075    | Edge case      | T016 | H016       | A079, A080, A081, A082, A083, A084, A085, A086, A087, A088, A089 | V117–V123     | BROWSER  |
| CV076    | Accessibility  | T016 | H016       | A079, A080, A081, A082, A083, A084, A085, A086, A087, A088, A089 | V117–V123     | BROWSER  |
| CV077    | Functional     | T017 | H017       | A090, A091, A092, A093, A094, A095, A096, A097                   | V124–V129     | BROWSER  |
| CV078    | Negative       | T017 | H017       | A090, A091, A092, A093, A094, A095, A096, A097                   | V124–V129     | BROWSER  |
| CV079    | Edge case      | T017 | H017       | A090, A091, A092, A093, A094, A095, A096, A097                   | V124–V129     | BROWSER  |
| CV080    | Recovery       | T017 | H017       | A090, A091, A092, A093, A094, A095, A096, A097                   | V124–V129     | BROWSER  |
| CV081    | Accessibility  | T017 | H017       | A090, A091, A092, A093, A094, A095, A096, A097                   | V124–V129     | BROWSER  |
| CV082    | Security       | T018 | H018       | A098, A099, A100, A101, A102, A103                               | V130–V133     | BROWSER  |
| CV083    | Data integrity | T018 | H018       | A098, A099, A100, A101, A102, A103                               | V130–V133     | BROWSER  |
| CV084    | Concurrency    | T018 | H018       | A098, A099, A100, A101, A102, A103                               | V130–V133     | BROWSER  |
| CV085    | Recovery       | T018 | H018       | A098, A099, A100, A101, A102, A103                               | V130–V133     | BROWSER  |
| CV086    | Security       | T019 | H019       | A104, A105, A106, A107, A108, A109, A110                         | V134–V137     | REWRITE  |
| CV087    | Concurrency    | T019 | H019       | A104, A105, A106, A107, A108, A109, A110                         | V134–V137     | REWRITE  |
| CV088    | Recovery       | T019 | H019       | A104, A105, A106, A107, A108, A109, A110                         | V134–V137     | REWRITE  |
| CV089    | Integration    | T019 | H019       | A104, A105, A106, A107, A108, A109, A110                         | V134–V137     | REWRITE  |
| CV090    | Functional     | T020 | H020       | A111, A112, A113, A114, A115, A116, A117                         | V138–V139     | NATIVE   |
| CV091    | Security       | T020 | H020       | A111, A112, A113, A114, A115, A116, A117                         | V138–V139     | NATIVE   |
| CV092    | Data integrity | T020 | H020       | A111, A112, A113, A114, A115, A116, A117                         | V138–V139     | NATIVE   |
| CV093    | Integration    | T020 | H020       | A111, A112, A113, A114, A115, A116, A117                         | V138–V139     | NATIVE   |
| CV094    | Security       | T021 | H021       | A118, A119, A120, A121, A122, A123, A124                         | V140–V142     | NATIVE   |
| CV095    | Abuse case     | T021 | H021       | A118, A119, A120, A121, A122, A123, A124                         | V140–V142     | NATIVE   |
| CV096    | Data integrity | T021 | H021       | A118, A119, A120, A121, A122, A123, A124                         | V140–V142     | NATIVE   |
| CV097    | Concurrency    | T021 | H021       | A118, A119, A120, A121, A122, A123, A124                         | V140–V142     | NATIVE   |
| CV098    | Data integrity | T022 | H022       | A125                                                             | V143–V143     | CONTRACT |
| CV099    | Concurrency    | T022 | H022       | A125                                                             | V143–V143     | CONTRACT |
| CV100    | Recovery       | T022 | H022       | A125                                                             | V143–V143     | CONTRACT |
| CV101    | Security       | T023 | H023       | A126                                                             | V144–V144     | CONTRACT |
| CV102    | Abuse case     | T023 | H023       | A126                                                             | V144–V144     | CONTRACT |
| CV103    | Concurrency    | T023 | H023       | A126                                                             | V144–V144     | CONTRACT |
| CV104    | Negative       | T024 | H024       | A127, A129                                                       | V145–V146     | CONTRACT |
| CV105    | Recovery       | T024 | H024       | A127, A129                                                       | V145–V146     | CONTRACT |
| CV106    | Accessibility  | T024 | H024       | A127, A129                                                       | V145–V146     | CONTRACT |

| CV107 | Functional | T025 | H025 | A130, A131, A132, A133 | V147–V150 | BROWSER |
| CV108 | Edge case | T025 | H025 | A130, A131, A132, A133 | V147–V150 | BROWSER |
| CV109 | Accessibility | T025 | H025 | A130, A131, A132, A133 | V147–V150 | BROWSER |
