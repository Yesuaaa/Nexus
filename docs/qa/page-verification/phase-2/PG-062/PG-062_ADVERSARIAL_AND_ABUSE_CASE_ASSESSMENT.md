# PG-062 adversarial and abuse-case assessment

Status is NOT VERIFIED for planned controls. Contract-only hypotheses are BLOCKED — CONTRACT. Source defensibility is neither fresh execution evidence nor a confirmed defect. Every H maps to the listed assertion IDs and their exact per-variant subsets in the case register. Actor and observer use the legal synthetic fixture for the indexed case. Runtime provenance will live under PG-062/<attempt>/<case>/<variant>. S1–S5 are existing static source evidence only.

## H001 — Independent endpoint admission

NOT VERIFIED · Q2, Q3, Q4, Q5, Q6 · T001 / A001, A002, A003 / V001, V002, V003, V004, V005, V006, V007, V008, V009, V010, V011, V012, V013, V014, V015, V016, V017, V018, V019, V020, V021, V022, V023, V024, V025, V026, V027, V028, V029, V030, V031, V032, V033, V034, V035, V036, V037, V038, V039, V040, V041, V042.

Threat and residual risk: Anonymous or stale-auth request obtains sensitive Settings or operates on sessions. Controlled operation: GET /settings • no bearer; GET /settings • bad bearer; GET /settings • expired access token; GET /settings • expired session row; GET /settings • revoked session; GET /settings • inactive user; GET /settings • soft-deleted user; PATCH /settings • no bearer; PATCH /settings • bad bearer; PATCH /settings • expired access token; PATCH /settings • expired session row; PATCH /settings • revoked session; PATCH /settings • inactive user; PATCH /settings • soft-deleted user; DELETE /sessions/:id • no bearer; DELETE /sessions/:id • bad bearer; DELETE /sessions/:id • expired access token; DELETE /sessions/:id • expired session row; DELETE /sessions/:id • revoked session; DELETE /sessions/:id • inactive user; DELETE /sessions/:id • soft-deleted user; POST /sessions/revoke-others • no bearer; POST /sessions/revoke-others • bad bearer; POST /sessions/revoke-others • expired access token; POST /sessions/revoke-others • expired session row; POST /sessions/revoke-others • revoked session; POST /sessions/revoke-others • inactive user; POST /sessions/revoke-others • soft-deleted user; POST /sessions/revoke-all • no bearer; POST /sessions/revoke-all • bad bearer; POST /sessions/revoke-all • expired access token; POST /sessions/revoke-all • expired session row; POST /sessions/revoke-all • revoked session; POST /sessions/revoke-all • inactive user; POST /sessions/revoke-all • soft-deleted user; POST /change-password • no bearer; POST /change-password • bad bearer; POST /change-password • expired access token; POST /change-password • expired session row; POST /change-password • revoked session; POST /change-password • inactive user; POST /change-password • soft-deleted user. The independent check is scored only after every applicable linked predicate is observed. Priority: high. Dependency: API observer and source defenses documented in Functional Discovery and the execution plan. No fresh verification is inferred.

## H002 — Settings read projection and order

NOT VERIFIED · Q2, Q3, Q6 · T002 / A004, A005, A006, A007, A008, A009, A010 / V043, V044, V045, V046.

Threat and residual risk: Applicant learns foreign session or raw client metadata. Controlled operation: USER; STAFF; ADMIN; SUPERADMIN with three own sessions including two same-createdAt IDs A and B plus expired and foreign sessions. The independent check is scored only after every applicable linked predicate is observed. Priority: high. Dependency: API observer and source defenses documented in Functional Discovery and the execution plan. No fresh verification is inferred.

## H003 — Preference and appearance merge

NOT VERIFIED · Q1, Q2, Q3, Q4, Q5, Q6 · T003 / A011, A012, A013, A014, A015, A016, A017 / V047, V048.

Threat and residual risk: An account write overwrites sibling profile data or foreign preferences. Controlled operation: Full preferences and separate appearance with own profileAbout sentinel and foreign account; exact repeated preferences. The independent check is scored only after every applicable linked predicate is observed. Priority: high. Dependency: API observer and source defenses documented in Functional Discovery and the execution plan. No fresh verification is inferred.

## H004 — Validation and unchanged state

NOT VERIFIED · Q1, Q2, Q3, Q4, Q5 · T004 / A018, A019, A020, A021 / V049, V050, V051, V052, V053, V054, V055, V056, V057, V058, V059, V060, V061, V062.

Threat and residual risk: Malformed patch is accepted or silently resets retained settings. Controlled operation: null; array; empty object; omit each of four fields; unknown field; non-boolean switch; invalid date enum; invalid time enum; empty timezone; invalid timezone; timezone 101 chars; appearance system; appearance null; mixed appearance with full preferences. The independent check is scored only after every applicable linked predicate is observed. Priority: high. Dependency: API observer and source defenses documented in Functional Discovery and the execution plan. No fresh verification is inferred.

## H005 — Read normalization and devices

NOT VERIFIED · Q3, Q4 · T005 / A022, A023, A024 / V063, V064, V065, V066, V067, V068, V069, V070, V071, V072.

Threat and residual risk: Invalid stored shape produces misleading preference defaults or inaccurate device display. Controlled operation: null and array; empty object; partial valid object; bad enum with dark appearance; profileAbout and dark; unknown stored field; null agent; Windows Chrome; iOS Safari; Edge on Windows. The independent check is scored only after every applicable linked predicate is observed. Priority: high. Dependency: UNIT observer and source defenses documented in Functional Discovery and the execution plan. No fresh verification is inferred.

## H006 — Session revoke scope and cascade

NOT VERIFIED · Q1, Q2, Q3, Q4, Q5, Q6 · T006 / A025, A026, A027, A028, A029, A030, A031, A032 / V073, V074, V075, V076, V077, V078, V079.

Threat and residual risk: Foreign or wrong-session deletion or dangling refresh lineage. Controlled operation: Foreign ID; missing ID; own other ID; own current ID; others with peers; others with only current; all. The independent check is scored only after every applicable linked predicate is observed. Priority: high. Dependency: API observer and source defenses documented in Functional Discovery and the execution plan. No fresh verification is inferred.

## H007 — Credential max and incorrect current

NOT VERIFIED · Q4, Q6 · T007 / A033, A034, A035, A036, A037, A038 / V080, V081.

Threat and residual risk: Overlength or incorrect password silently changes authentication data. Controlled operation: Existing regression first nested subtest wrong current and 1025 bytes; second nested subtest 1024 bytes. The independent check is scored only after every applicable linked predicate is observed. Priority: high. Dependency: API observer and source defenses documented in Functional Discovery and the execution plan. No fresh verification is inferred.

## H008 — Own password change and minimum

NOT VERIFIED · Q2, Q4, Q6 · T008 / A039, A040, A041, A042, A043, A044 / V082, V083, V084, V085, V086.

Threat and residual risk: User-supplied identity changes another user's password. Controlled operation: Existing regression third nested subtest 12 chars with targetUserId; USER exact 12-character self-service; STAFF exact 12-character self-service; ADMIN exact 12-character self-service; SUPERADMIN exact 12-character self-service. The independent check is scored only after every applicable linked predicate is observed. Priority: high. Dependency: API observer and source defenses documented in Functional Discovery and the execution plan. No fresh verification is inferred.

## H009 — Workflow bell toggle consumer

NOT VERIFIED · Q1, Q3 · T009 / A045, A046, A047, A048 / V087.

Threat and residual risk: Hidden notifications are destroyed or foreign records become visible. Controlled operation: Synthetic already stored notification owned by A and unrelated B, turn off then on. The independent check is scored only after every applicable linked predicate is observed. Priority: high. Dependency: API observer and source defenses documented in Functional Discovery and the execution plan. No fresh verification is inferred.

## H010 — Settings shell and retained roles

NOT VERIFIED · Q2, Q6 · T010 / A049, A050, A051, A052, A053 / V088, V089, V090, V091, V092, V093, V094, V095, V096.

Threat and residual risk: Client route or account menu accidentally exposes Settings before validation. Controlled operation: USER original 1440×1000; USER original 390×844; STAFF original 1440×1000; STAFF original 390×844; ADMIN original 1440×1000; ADMIN original 390×844; SUPERADMIN original 1440×1000; SUPERADMIN original 390×844; Anonymous direct route. The independent check is scored only after every applicable linked predicate is observed. Priority: high. Dependency: BROWSER observer and source defenses documented in Functional Discovery and the execution plan. No fresh verification is inferred.

## H011 — Retained appearance

NOT VERIFIED · Q3, Q5 · T011 / A054, A055, A056, A057, A058 / V097, V098, V099, V100, V101, V102, V103, V104, V105.

Threat and residual risk: Browser theme leaks across account identity or failed write. Controlled operation: USER original appearance save/reload/reject/logout; STAFF original appearance save/reload/reject/logout; ADMIN original appearance save/reload/reject/logout; SUPERADMIN original appearance save/reload/reject/logout; Original USER A → USER B; light original CSS/focus lane 1440×900; light original CSS/focus lane 390×844; dark original CSS/focus lane 1440×900; dark original CSS/focus lane 390×844. The independent check is scored only after every applicable linked predicate is observed. Priority: high. Dependency: BROWSER observer and source defenses documented in Functional Discovery and the execution plan. No fresh verification is inferred.

## H012 — Initial read and preference retry

NOT VERIFIED · Q5 · T012 / A059, A060, A061, A062, A063 / V106, V107.

Threat and residual risk: Failed Save loses intended changes or mutates saved context prematurely. Controlled operation: Initial failure and Try again; Failed preference save and retry. The independent check is scored only after every applicable linked predicate is observed. Priority: normal. Dependency: BROWSER observer and source defenses documented in Functional Discovery and the execution plan. No fresh verification is inferred.

## H013 — Revoke and password error recovery

NOT VERIFIED · Q5, Q6 · T013 / A064, A065, A066, A067, A068 / V108, V109.

Threat and residual risk: Failed destructive action hides a still-valid session. Controlled operation: Individual revoke fails then succeeds; Password fails then succeeds. The independent check is scored only after every applicable linked predicate is observed. Priority: high. Dependency: BROWSER observer and source defenses documented in Functional Discovery and the execution plan. No fresh verification is inferred.

## H014 — Revoked browser and password choice

NOT VERIFIED · Q5, Q6 · T014 / A069, A070, A071 / V110, V111, V112.

Threat and residual risk: Transient validation outage is confused with revoked session or password change silently signs out peers. Controlled operation: Password no, then confirmed all-device logout; Individual revoke after transient 503; Individual revoke after transient 403. The independent check is scored only after every applicable linked predicate is observed. Priority: high. Dependency: BROWSER observer and source defenses documented in Functional Discovery and the execution plan. No fresh verification is inferred.

## H015 — Dirty draft, cancel and downstream dates

NOT VERIFIED · Q4, Q5 · T015 / A072, A073, A074, A075, A076, A077, A078 / V113, V114, V115, V116.

Threat and residual risk: Cross-tab unsaved draft mutates shared context or dates use wrong zone. Controlled operation: Preferences UTC and Asia/Manila, epoch 2026-01-01T23:15:00Z; switch Notifications then back; Cancel; independent save and return to Security. The independent check is scored only after every applicable linked predicate is observed. Priority: normal. Dependency: BROWSER observer and source defenses documented in Functional Discovery and the execution plan. No fresh verification is inferred.

## H016 — Keyboard, focus and geometry

NOT VERIFIED · Q5, Q6 · T016 / A079, A080, A081, A082, A083, A084, A085, A086, A087, A088, A089 / V117, V118, V119, V120, V121, V122, V123.

Threat and residual risk: Responsive or keyboard navigation prevents safe review and dismissal. Controlled operation: 399x844; 400x844; 639x900; 640x900; 1023x900; 1024x900; original 390x844 and 1440x900 supplemental. The independent check is scored only after every applicable linked predicate is observed. Priority: high. Dependency: BROWSER observer and source defenses documented in Functional Discovery and the execution plan. No fresh verification is inferred.

## H017 — Password validation and pending

NOT VERIFIED · Q4, Q5, Q6 · T017 / A090, A091, A092, A093, A094, A095, A096, A097 / V124, V125, V126, V127, V128, V129.

Threat and residual risk: Native/app validation order leads to unnecessary credential request or repeat submission. Controlled operation: Empty current; short new; empty confirmation; mismatch with otherwise valid inputs; matched weak; valid held then 400 and retry. The independent check is scored only after every applicable linked predicate is observed. Priority: high. Dependency: BROWSER observer and source defenses documented in Functional Discovery and the execution plan. No fresh verification is inferred.

## H018 — Async teardown and obsolete delivery

NOT VERIFIED · Q3, Q4, Q5, Q6 · T018 / A098, A099, A100, A101, A102, A103 / V130, V131, V132, V133.

Threat and residual risk: Aborted or obsolete response contaminates replacement account. Controlled operation: Owned browser transport held after baseline; separate signal-ignoring 200 lane; separate signal-ignoring 503 lane; account A to B isolated settings. The independent check is scored only after every applicable linked predicate is observed. Priority: high. Dependency: BROWSER observer and source defenses documented in Functional Discovery and the execution plan. No fresh verification is inferred.

## H019 — Real auth/settings rewrite

NOT VERIFIED · Q2, Q3, Q5, Q6 · T019 / A104, A105, A106, A107, A108, A109, A110 / V134, V135, V136, V137.

Threat and residual risk: Mock-only success conceals actual rewrite/auth/persistence failure. Controlled operation: Authorized A browser transport abort on teardown; Obsolete 200 fulfilled with signal deliberately ignored; Obsolete 503 fulfilled with signal deliberately ignored; A to B and A return with disjoint fixtures. The independent check is scored only after every applicable linked predicate is observed. Priority: high. Dependency: REWRITE observer and source defenses documented in Functional Discovery and the execution plan. No fresh verification is inferred.

## H020 — Concurrent independent JSONB writes

NOT VERIFIED · Q4, Q5 · T020 / A111, A112, A113, A114, A115, A116, A117 / V138, V139.

Threat and residual risk: Concurrent distinct-key writes lose independent settings or corrupt sibling JSON. Controlled operation: Own appearance vs full preference update, same user; independent writer transaction commit and rollback. The independent check is scored only after every applicable linked predicate is observed. Priority: normal. Dependency: NATIVE observer and source defenses documented in Functional Discovery and the execution plan. No fresh verification is inferred.

## H021 — Concurrent current-password snapshot

NOT VERIFIED · Q4, Q6 · T021 / A118, A119, A120, A121, A122, A123, A124 / V140, V141, V142.

Threat and residual risk: Concurrent credential updates may both pass a stale verification. Controlled operation: ADMIN A real same-origin GET/PATCH/remount; Anonymous direct GET; A direct DELETE of B ID. The independent check is scored only after every applicable linked predicate is observed. Priority: high. Dependency: NATIVE observer and source defenses documented in Functional Discovery and the execution plan. No fresh verification is inferred.

## H022 — Preference ordering and uncertain acknowledgement

BLOCKED — CONTRACT · Q4, Q5 · T022 / A125 / V143.

Threat and residual risk: Two full updates or lost acknowledgement leave ambiguous state. Controlled operation: Simultaneous full preference writes, or successful commit with lost acknowledgement. Product decision protects the unresolved invariant. Priority: normal. Dependency: CONTRACT observer and source defenses documented in Functional Discovery and the execution plan. No fresh verification is inferred.

## H023 — Credential race policy

BLOCKED — CONTRACT · Q4, Q6 · T023 / A126 / V144.

Threat and residual risk: Concurrent credential semantics lack product decision. Controlled operation: Two legitimate requests both authenticated against same old password. Product decision protects the unresolved invariant. Priority: high. Dependency: CONTRACT observer and source defenses documented in Functional Discovery and the execution plan. No fresh verification is inferred.

## H024 — Malformed success and focus restoration

BLOCKED — CONTRACT · Q4, Q5 · T024 / A127, A129 / V145, V146.

Threat and residual risk: Malformed response and controlled opener behavior have unresolved requirements. Controlled operation: Malformed successful settings DTO; controlled password dialog dismissal with surviving opener. Product decision protects the unresolved invariant. Priority: normal. Dependency: CONTRACT observer and source defenses documented in Functional Discovery and the execution plan. No fresh verification is inferred.

## H025 — Original responsive regression loop

NOT VERIFIED · Q5 · T025 / A130, A131, A132, A133 / V147, V148, V149, V150.

Threat and residual risk: Mobile Settings hides reachable controls or overflows. Controlled operation: 1440×900; 1280×850; 768×1024; 390×844. The independent check is scored only after every applicable linked predicate is observed. Priority: normal. Dependency: BROWSER observer and source defenses documented in Functional Discovery and the execution plan. No fresh verification is inferred.

## Required question crosswalk

- Q1. Authorized actor misuse. H003, H004, H006, H009.
- Q2. Direct API and manipulated target inputs. H001, H002, H003, H004, H006, H008, H010, H019.
- Q3. Confidential fields and cross-account leakage. H001, H002, H003, H004, H005, H006, H009, H011, H018, H019.
- Q4. Malformed/concurrent writes and persisted integrity. H001, H003, H004, H005, H006, H007, H008, H015, H017, H018, H020, H021, H022, H023, H024.
- Q5. Recovery, obsolete responses and account teardown. H001, H003, H004, H006, H011, H012, H013, H014, H015, H016, H017, H018, H019, H020, H022, H024, H025.
- Q6. Ownership, credential, session and confirmation boundaries. H001, H002, H003, H006, H007, H008, H010, H013, H014, H016, H017, H018, H019, H021, H023.
