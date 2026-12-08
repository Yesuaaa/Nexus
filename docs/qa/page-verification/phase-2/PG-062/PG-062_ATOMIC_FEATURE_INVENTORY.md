# PG-062 atomic feature inventory

Each F family identifies one verification responsibility. The scored atomic predicates and their concrete applicability are enumerated under the corresponding T case in the test case specification. The historical PG-062-F001 remains an unscored registry parent.

| Family | Capability and observable                         | Source boundary                                                         | Case |
| ------ | ------------------------------------------------- | ----------------------------------------------------------------------- | ---- |
| F001   | Independent endpoint admission                    | settings.controller.ts / settings.service.ts / auth.middleware.ts       | T001 |
| F002   | Settings read projection and order                | settings.controller.ts / settings.service.ts / auth.middleware.ts       | T002 |
| F003   | Preference and appearance merge                   | settings.controller.ts / settings.service.ts / auth.middleware.ts       | T003 |
| F004   | Validation and unchanged state                    | settings.controller.ts / settings.service.ts / auth.middleware.ts       | T004 |
| F005   | Read normalization and devices                    | settings.service.ts:13–112                                              | T005 |
| F006   | Session revoke scope and cascade                  | settings.controller.ts / settings.service.ts / auth.middleware.ts       | T006 |
| F007   | Credential max and incorrect current              | settings.controller.ts / settings.service.ts / auth.middleware.ts       | T007 |
| F008   | Own password change and minimum                   | settings.controller.ts / settings.service.ts / auth.middleware.ts       | T008 |
| F009   | Workflow bell toggle consumer                     | settings.controller.ts / settings.service.ts / auth.middleware.ts       | T009 |
| F010   | Settings shell and retained roles                 | settings-page.tsx / preferences-provider.tsx                            | T010 |
| F011   | Retained appearance                               | settings-page.tsx / preferences-provider.tsx                            | T011 |
| F012   | Initial read and preference retry                 | settings-page.tsx / preferences-provider.tsx                            | T012 |
| F013   | Revoke and password error recovery                | settings-page.tsx / preferences-provider.tsx                            | T013 |
| F014   | Revoked browser and password choice               | settings-page.tsx / preferences-provider.tsx                            | T014 |
| F015   | Dirty draft, cancel and downstream dates          | settings-page.tsx / preferences-provider.tsx                            | T015 |
| F016   | Keyboard, focus and geometry                      | settings-page.tsx / preferences-provider.tsx                            | T016 |
| F017   | Password validation and pending                   | settings-page.tsx / preferences-provider.tsx                            | T017 |
| F018   | Async teardown and obsolete delivery              | settings-page.tsx / preferences-provider.tsx                            | T018 |
| F019   | Real auth/settings rewrite                        | next.config.ts / app.ts:159 / settingsRouter                            | T019 |
| F020   | Concurrent independent JSONB writes               | settings.service.ts:updateSettings or auth.repository.ts:updatePassword | T020 |
| F021   | Concurrent current-password snapshot              | settings.service.ts:updateSettings or auth.repository.ts:updatePassword | T021 |
| F022   | Preference ordering and uncertain acknowledgement | Gaps and Dependencies decision register                                 | T022 |
| F023   | Credential race policy                            | Gaps and Dependencies decision register                                 | T023 |
| F024   | Malformed success and focus restoration           | Gaps and Dependencies decision register                                 | T024 |

| F025 | Original responsive Settings loop | page-18-regression.spec.ts:312–end | T025 |

## Scope exclusions

Settings has no email/identity editor, profile-image upload, organization settings, locale editor, reset action, or login/recovery flow ownership. A linked operation enters scope only where needed to demonstrate the Settings effect. Unknown PATCH fields are not persisted. One controller-authenticated user owns the row for settings, password and individual or bulk session deletion. Source-only observations remain unverified.
