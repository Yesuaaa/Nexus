# PG-056 Existing Test Baseline

Static baseline only. Preserve original declarations, hooks and parameter loops.

- `apps/web/test/auth-validation.test.mjs:31,58,71,121` covers field errors, localized validation, password byte cap and lower-case requirement. Language loop registers EN and FIL separately. Prior login-only declaration is adjacent regression.
- `apps/api/tests/features/auth/auth.test.ts:48` exercises the profile helper without importing application services in this phase.
- `apps/api/tests/account-policy.test.ts:96–122` has a registration policy subtest inside the shared policy parent. Invalid attempts assert 400, message and zero users, followed by a real 201. Preserve the parent hook and nested registration; add independent related-state checks without changing original fixture inputs.
- `apps/api/tests/app.test.ts:61` retains parser status coverage. Additional scoped parser-state observations belong in its existing declaration or separately traceable supporting lanes if initialization differs.
- `apps/api/tests/jwt-session.test.ts:40–51` observes registration 201 and no-store before token rotation assertions. It supports design feasibility. Lifecycle case adds independent database evidence.
- `apps/web/e2e/auth/registration-validation.spec.ts:76–717` contains four invalid-field iterations and four password-class iterations, plus standalone controls, formatting, byte cap, correction, failures, repeated Enter and malformed response checks. Retain all matching titles, mocks and loops. `home-redirect.spec.ts:109–114`, `regression.spec.ts:586–714` and `auth-performance.spec.ts:3` provide adjacent baseline. Historical live-fixture regression cannot substitute for an isolated rewrite.

| Case | Primary layer | Disposition                     | Selection file                    |
| ---- | ------------- | ------------------------------- | --------------------------------- |
| T001 | Web unit      | EXISTING COVERAGE SUFFICIENT    | auth-validation.test.mjs          |
| T002 | API unit      | EXISTING COVERAGE SUFFICIENT    | features/auth/auth.test.ts        |
| T003 | API           | ADDITIONAL ASSERTION REQUIRED   | account-policy.test.ts            |
| T004 | API           | ADDITIONAL ASSERTION REQUIRED   | app.test.ts                       |
| T005 | API           | NEW TEST REQUIRED               | pg056-registration.test.ts        |
| T006 | API           | NEW TEST REQUIRED               | pg056-registration.test.ts        |
| T007 | API           | NEW TEST REQUIRED               | pg056-registration.test.ts        |
| T008 | API           | NEW TEST REQUIRED               | pg056-registration.test.ts        |
| T009 | API           | NEW TEST REQUIRED               | pg056-registration.test.ts        |
| T010 | API           | NEW TEST REQUIRED               | pg056-registration.test.ts        |
| T011 | API           | NEW TEST REQUIRED               | pg056-registration.test.ts        |
| T012 | Chromium      | EXISTING COVERAGE SUFFICIENT    | registration-validation.spec.ts   |
| T013 | Chromium      | EXISTING COVERAGE SUFFICIENT    | registration-validation.spec.ts   |
| T014 | Chromium      | EXISTING COVERAGE SUFFICIENT    | registration-validation.spec.ts   |
| T015 | Chromium      | EXISTING COVERAGE SUFFICIENT    | registration-validation.spec.ts   |
| T016 | Chromium      | EXISTING COVERAGE SUFFICIENT    | registration-validation.spec.ts   |
| T017 | Chromium      | NEW TEST REQUIRED               | pg056-registration.spec.ts        |
| T018 | Chromium      | NEW TEST REQUIRED               | pg056-registration.spec.ts        |
| T019 | Chromium      | NEW TEST REQUIRED               | pg056-registration.spec.ts        |
| T020 | Rewrite       | NEW TEST REQUIRED               | pg056-registration.spec.ts        |
| T021 | Native        | NEW TEST REQUIRED               | pg056-registration-native.test.ts |
| T022 | Deferred      | CONTRACT CLARIFICATION REQUIRED | PG-056-C001                       |
| T023 | Deferred      | CONTRACT CLARIFICATION REQUIRED | PG-056-C002                       |

Twenty-one implementable cases and two contract cases. Twelve new declarations and slots are planned (seven Express/PGlite, three mocked Chromium, one rewrite, one native). Additive groups T003 and T004 retain two existing primary slots. The seven existing-sufficient cases map to 31 retained slots: five web unit, one API unit and 25 Chromium. Thus 33 retained plus 12 new yields 45 mapped primary slots, including the T003 nested API slot. Preserve its parent harness and sibling predicates. The Chromium file has 17 standalone declarations and two loop sites expanding to four titles each. T013 maps five slots, T014 maps 13, T015 maps five, and T012/T016 map one each. T001 maps five slots across four declaration sites.
