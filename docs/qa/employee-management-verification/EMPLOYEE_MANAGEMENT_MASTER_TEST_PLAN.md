# Employee Management verification plan

## Current verification

EMP-08 through EMP-11 continued the same register at unchanged HEAD. Browser, field, contract and readiness work is complete to the limits in the closure report.

[Verification closure](EMPLOYEE_MANAGEMENT_VERIFICATION_CLOSURE.md) | [Case comparison](EMPLOYEE_OUTSTANDING_CASE_RECONCILIATION.md) | [Decisions](EMPLOYEE_PRODUCT_DECISION_REGISTER.md)

## Original run record

The material below preserves the baseline. Earlier totals, outstanding work and verifier instructions apply only to that snapshot.

28 December 2026 · `440-testsec-security-penetration-performance-and-reliability-phases` at `c241c9f7bef35b588a11efafa52f2d3df0936fb2`

## Baseline and constraints

The branch and HEAD matched before execution. The initial working tree was clean. Comparison with Department baseline `46e97ada7352912650ad86f92e9a2df846e69ca2` found unchanged application sources and changes in pnpm-lock.yaml and pnpm-workspace.yaml. Historical report references survive but the Department raw evidence directory was absent. No inherited runtime pass. Reviewed root and web agent instructions, Nexus platform and CI readiness guidance, docs/rbac.md, docs/features/employee-management.md, Service and Department registers, PG-023/024 finals and docs/qa/testing-toolchain. PG-028 and its datasource excluded.

## Execution design

1. EMP-01 trace the [domain](EMPLOYEE_DOMAIN_INVENTORY.md) and [dependencies](EMPLOYEE_WORKFLOW_AND_DEPENDENCY_MAP.md) from routes to persistence. Prefer current executable contracts when older prose differs. Escalate governance conflicts.
2. EMP-02 split [navigation and API admission](EMPLOYEE_AUTHORIZATION_MATRIX.md). Compare synthetic before and after data independently of response success.
3. EMP-03 use the [register](EMPLOYEE_TEST_CASE_REGISTER.md) as the normalized assertion ledger. Preserve runner failures even when an equivalent assertion succeeds with a current selector.
4. EMP-04 run selected web units, Express with fresh offline PGlite, intercepted Chromium, then same-origin browser requests with a separate Express receipt and database witness. Run PostgreSQL overlaps behind observed lock queues. Never count embedded execution as native.
5. EMP-05 use isolated controls, current advisory metadata and the QA readiness stack. Reject any expanded scanner or business-load scope. No external identities, provider flows, real data, hosted DB, migrations outside disposable databases or application changes.
6. EMP-06 record provided-throttling navigation observations and serial API timings. Check response identities, protected digests and statement totals. Stop for escaped traffic, provenance mismatch, scope rejection or isolation failure. Keep readiness limits and health-only k6 targets unchanged.
7. EMP-07 report [journeys](EMPLOYEE_END_TO_END_VERIFICATION.md) by identity and layer. Track outstanding decisions independently from confirmed defects. Preserve existing files, verify teardown, run format, lint, typecheck and hash final evidence.

Success requires every applicable assertion on every required variant. FAIL indicates demonstrated violation. PARTIAL indicates missing decisive proof. BLOCKED means admission or prerequisite prevented the activity. NOT RUN means no execution. DEFERRED requires a contract decision. An exception in a fixture is execution evidence only. This assignment ends at [handoff](EMPLOYEE_MANAGEMENT_CONSOLIDATED_ACTION_ITEMS.md).
