# PG-031 Unit, API, Browser, and Integration Plan

**Status:** Planning only — Phase 2.2 requires separate authorization.  
**No commands below were executed.** No tests, probes, database operations, builds, servers, or runtime fixtures were started for this report.

## Primary layer allocation

| Primary layer | Cases                                                            | Reason                                                                                                                                                                                                                          |
| ------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Browser       | T001, T002, T003, T006, T007, T008, T009, T010, T011, T012, T013 | Next notFound, client role gate, component dispatch, accessible pending/error/retry states, actual page geometry and route-change behavior                                                                                      |
| API/PGlite    | T004, T005                                                       | Actual Express middleware, current actor/session checks, module service projection and independent persisted-state observations                                                                                                 |
| Integration   | T014                                                             | Actual Browser → Next rewrite → Express → disposable PGlite module-detail read                                                                                                                                                  |
| Unit          | 0 primary cases                                                  | Existing registry/policy tests are supporting evidence; they do not prove App Router notFound, API authorization, or persistence                                                                                                |
| PostgreSQL    | 0 primary cases                                                  | The module service reads imported JSON and has no domain transaction or conflicting writes. Auth session resolution uses isolated PGlite. Browser request ordering remains applicable but does not require provider contention. |

Mocks remain limited to UI dispatch and failure-state cases. They cannot prove Express authorization, current persisted session state, or domain no-write behavior. API/PGlite does not substitute for the actual Next rewrite in T014. T014 is one scoped end-to-end path and is not a universal destination-authorization test.

## Planned focused selections

All are PLANNED — NOT EXECUTED:

1. **Supporting web unit selection:** from apps/web, run node --experimental-strip-types --test test/module-registry.test.mjs when a relevant changed dependency or concrete evidence gap requires it. The existing pure model test is not a new primary case.
2. **Retained API selection:** from the repository root, pnpm --filter @nexus/api exec node scripts/run-tests.mjs tests/features/auth/module-access.test.ts tests/features/auth/pg030-modules.test.ts. The PG-030 result was 3/3 runner instances in A1. Reuse T004/T005 outcomes only while route, service, middleware, helpers, fixtures, provider, and assertions remain unchanged.
3. **Focused Browser selections:** run only mapped titles/PG-031 stable IDs from e2e/superadmin-module-access.spec.ts and the new PG-031 browser declarations. Use one worker and zero retries. Exact new declaration names must be committed in Phase 2.2 before command selection; do not guess test-title grep strings now.
4. **Disabled registry branch:** launch a task-owned scratch copy with a test-only registry override before Next starts. Verify the copied app root and its isolated dependencies. Do not edit the checked-out registry or source.
5. **Actual rewrite Integration:** add a dedicated PG-031 integration selection following the existing PG-030 harness boundary. Use Chromium, the actual Next rewrite, Express, and disposable PGlite. No API route interception for the module-detail request. Use one worker and zero retries.

Keep declarations, Playwright registrations, in-test actor loops, viewport iterations, unique cases, and reused historical executions as separate counts. Planned NEW registrations are 18: T002 (1), T007 (1), T008 (1), T010 (4 IDs), T012 (1), T013 (9 viewport instances), and T014 (1). Three additional-assertion groups extend existing declarations. No declaration restoration is planned.

## Deterministic assertion design

- Use role-based locators for the Administrative workspace main, exact heading, role=status, role=alert, and named Retry control.
- Hold responses with deferred gates and release them in finally. Synchronize on request/response/state events, not time sleeps.
- Preserve the existing 403 body and absent Project Management heading before exercising retry. The retry response then uses the existing API DTO shape and a separate child overview fixture.
- Use exact expected module IDs, metadata, actor roles, and detail endpoints. Assert no list request from an entry page.
- Separate browser mocks from backend authorization and actual persistence assertions.
- For T012, record request started, abort/request-failure event, response event, fixture release, and visible final route independently. A fulfilled route fixture is not proof that a browser response was delivered.
- For T013, use the nine widths derived from the page's clamp and sidebar source. Assert CSS padding against the formula with an explicit 0.05px rounding tolerance. No unrelated viewport matrix is copied.
- For T014, record exact browser origin, same-origin URL, rewrite destination, Express receipt, PGlite provider/resource identity, actor, response status/body, and independent snapshots.

## Independent state evidence

For the actual detail read and denied direct request:

1. Create only synthetic actors and sessions in the disposable PGlite fixture.
2. Capture independent before-state for scoped users, employees, departments, projects, and service requests after fixture setup and before the page GET.
3. Observe exact module response and Express receipt separately.
4. Capture the same scoped domain state after the GET and compare each entity set independently.
5. Observe session lastActiveAt in a separate field; requireAuth is allowed to update it after its documented five-minute threshold.
6. Do not infer absence of every system effect, atomic snapshots, or PostgreSQL behavior from the selected scope.

For API denials preserve status/body and independently assert no module DTO or domain-state change. Existing PG-030 PGlite results are retained only for their exact current fixtures and projections. The UI mock denial remains separate from the real API denial.

## Mandatory datasource preflight for any later connection-capable run

No database operation is authorized in Phase 2.1. If Phase 2.2 later authorizes T004/T005/T014 execution:

- Inspect the actual Prisma config, adapter selection, inherited environment, dotenv precedence, working directory, spawned process environment, and fallback. The current Prisma config imports dotenv and exposes DIRECT_URL; apps/api/src/lib/db.ts prefers DATABASE_URL and then DIRECT_URL.
- Resolve targets locally without connecting. Never print URL values or secrets. Enumerate DATABASE_URL, DIRECT_URL, and any shadow/migration/provider alternatives actually consumed. Fail closed on unknown destinations.
- Bind both DATABASE_URL and DIRECT_URL in every launched process to the same verified task-owned disposable PGlite resource. Explicitly set API_PROXY_TARGET to the task-owned Express listener. Do not rely on an unset value or localhost repository fallback.
- Verify the provider, exact PGlite in-memory/socket resource, host/port, database identity, and actor/session scope separately for Prisma tooling, Express runtime, writer, observer, and browser rewrite. Loopback alone is insufficient.
- Ensure no production/repository dotenv file or external credential enters the scratch process. Set only synthetic authentication secrets and controlled fixture flags.
- Add or preserve a test-only preflight guard that rejects missing, mismatched, or external targets before network I/O. Revalidate after any config change and before teardown.
- Stop before connection if identity is ambiguous, external, or task ownership is not provable. No migration, seed, Docker container, PostgreSQL provider, or user service is necessary for this page.
- Use reliable teardown and remove only the verified task-owned PGlite resource and listeners. Never stop the user's Docker service or Next process.

The PG-028 external datasource incident remains OPEN for responsible-owner review. PG-030's safe PGlite runs do not close or resolve it.

## Commands not authorized in this phase

No test, browser, API runtime, PGlite, PostgreSQL, Docker, database, migration, seed, Next server, Express server, build, or probe command was run. Only the five quality gates listed in the authorized prompt are run after documentation edits. Their actual attempts and exits are recorded in the progress ledger.
