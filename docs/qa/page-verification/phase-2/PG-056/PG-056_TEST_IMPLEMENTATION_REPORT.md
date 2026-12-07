# PG-056 Implementation Report

## Entry manifest

Entry HEAD 536075797a9d062e81869b4d176baed5b87c0e3f, index digest bffd0009ec79a687c0ea4fbc2be44c8b003a4507. Commit 53607579 incorporates the inherited PG-055 scanner exclusion. The worktree carries the PG-056 design reports and ledger entry. The scanner exclusion is outside the task write footprint.

| Cases     | Layer             | Registry and slot mapping                                                                                                  |
| --------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------- |
| T001      | Web unit          | auth-validation.test.mjs lines 31, 58, 71 (EN and FIL), 121. Five retained.                                                |
| T002      | API unit          | features/auth/auth.test.ts line 48. One retained.                                                                          |
| T003      | PGlite            | account-policy.test.ts line 96. One retained nested slot with additive assertions.                                         |
| T004      | Express           | app.test.ts line 11 containing parser assertion at line 61. One retained slot with additive supporting fixture lane.       |
| T005–T011 | Express/PGlite    | pg056-registration.test.ts. Seven new slots.                                                                               |
| T012      | Mocked Chromium   | registration-validation.spec.ts line 114. One retained.                                                                    |
| T013      | Mocked Chromium   | registration-validation.spec.ts lines 76 (four expanded) and 163. Five retained.                                           |
| T014      | Mocked Chromium   | registration-validation.spec.ts lines 223, 246, 278, 319, 336, 349, 366, 421 (four expanded), 440, 481. Thirteen retained. |
| T015      | Mocked Chromium   | registration-validation.spec.ts lines 505, 543, 576, 603, 641. Five retained.                                              |
| T016      | Mocked Chromium   | registration-validation.spec.ts line 679. One retained.                                                                    |
| T017–T019 | Mocked Chromium   | pg056-registration.spec.ts. Three new slots.                                                                               |
| T020      | Actual rewrite    | e2e-integrated/pg056-registration.spec.ts. One new slot.                                                                   |
| T021      | Native PostgreSQL | pg056-registration-native.test.ts. One new slot.                                                                           |
| T022–T023 | Deferred          | PG-056-C001/C002. No slots.                                                                                                |

This maps 21 implementable cases to 45 planned slots, comprising 33 retained and 12 new. T003's parent and supporting lanes do not add primary slots. The specification supplies the exact assertion IDs and required variants for these case groups.

## Implemented selections and observers

| Layer              | Unique cases | Primary selections |
| ------------------ | -----------: | -----------------: |
| Unit (web and API) |            2 |                  6 |
| Express/PGlite     |            9 |                  9 |
| Mocked Chromium    |            8 |                 28 |
| Genuine rewrite    |            1 |                  1 |
| Native PostgreSQL  |            1 |                  1 |

All 12 new declarations are present. The two additive groups attach to their original registrations. The express suite uses the migrated PGlite fixture and an independent SQL observer. Shared registration-limiter state is isolated by distinct synthetic source addresses behind the owned trusted loopback listener. T010 uses one source in a fresh process or an isolated per-case source in the grouped suite. The status and 60-second window assertions remain unchanged.

The browser configuration selects only the approved files, sets retries to zero and writes generated assets into the owned mirror. The native declaration is in `apps/api/tests/pg056-registration.postgres.integration.ts`, explicitly selected by `scripts/tests/run-pg056-native.ps1`. Its dedicated filename avoids registration in the default offline API glob. The observer wraps both adapter query dispatch and transaction-scoped dispatch. The writer and persistence observer use independent connections, and the test requires PostgreSQL's blocking observation before permitting writer release.

The rewrite observer records status, method, route, correlation ID and actor only. All applicable existing rows in 102 tables are compared by keyed signatures within the fixture boundary and the only activity exclusion is Session.lastActiveAt. The evidence records the boolean protected-state verdict, synthetic row IDs and exact allowed additions. Raw signing keys, password hashes, passwords and raw tokens stay out of the archive.
