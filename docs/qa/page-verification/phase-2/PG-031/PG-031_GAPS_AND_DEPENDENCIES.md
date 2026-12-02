# PG-031 Gaps and Dependencies

**Mode:** Static Phase 2.1 design. No runtime behavior is newly verified here.

## High-priority coverage gaps

| Gap                                                                                                                                 | Evidence boundary                                                 | Cases            | Impact / disposition                                                                               | Dependency                                                                                                    |
| ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ---------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Unknown route test checks only absence of a main; it does not assert the Next response status or absence of a detail API request    | superadmin-module-access.spec.ts:372–381                          | T001             | Additional assertions required; retain the existing assertion/title                                | Phase 2.2 browser authorization                                                                               |
| No shipped registry entry currently has implemented=false, so Page.notFound's false-flag branch has no runtime input                | module-registry.json:1–68; page.tsx:12–16                         | T002             | New test required; not N/A and not a product-code change                                           | Isolated scratch Next copy with a copied synthetic registry                                                   |
| The existing unknown/unavailable test uses only unknown-module; it does not exercise staffOnly my-payroll through the dynamic route | superadmin-module-access.spec.ts:372–381                          | T003             | Add actor-specific assertions while preserving the original test                                   | STAFF/SUPERADMIN synthetic sessions                                                                           |
| Existing denied-detail browser test mocks 403 and checks alert plus no title only                                                   | superadmin-module-access.spec.ts:192–211                          | T011             | Add pending, keyboard Retry, bounded second request and recovery assertions; API denial stays T005 | Deterministic deferred UI fixture                                                                             |
| No exact dynamic-entry Browser success covers Project Management, Service Operations, or generic fallback variants                  | module-entry-page.tsx:32–70                                       | T007, T008, T010 | New registrations required                                                                         | Project overview, administrative request, and payroll child API fixture boundaries; do not exercise mutations |
| Existing Payroll variant is mocked and was not included in PG-030's selected Browser cases                                          | superadmin-module-access.spec.ts:213–328; PG-030 execution report | T009             | Existing declaration is sufficient statically; execute its exact two instances later               | Focused one-worker, zero-retry Browser run                                                                    |
| PG-030 actual Next rewrite exercised /api/auth/me; module detail was tested at Express/PGlite but not Browser→Next                  | PG-030 T020 and T013/T014 reports                                 | T014             | New real integration declaration                                                                   | Strict task-owned PGlite/API/Next target preflight                                                            |
| Route-change handling and actual module-detail transport cancellation have no page-specific run                                     | use-async-resource.ts:49–71                                       | T012             | New Browser registration; classify abort/response/no event separately                              | Held fixture with guaranteed finally release                                                                  |
| Exact responsive boundary outcomes for this page are not covered                                                                    | module-entry-page.tsx:34–37; sidebar.tsx:769–828                  | T013             | New nine-width registration set derived from CSS                                                   | Browser viewport only; no production CSS change                                                               |

No current source-only finding establishes a privilege bypass, unauthorized business record exposure, persistence corruption, or confirmed application defect. The backend metadata API has its own authenticated capability check and a narrow projection. The client route gate remains a UI control and must not be represented as server authorization.

## Contract clarification

**PG-031-C001 — malformed successful module metadata.** The backend's normal implementation returns a typed module object, but apiRequest does not validate the JSON at runtime. A synthetic 200 body missing module, with module=null, or with wrong-shaped fields reaches a state where ModuleEntryPage has neither loading nor error and renders a blank named main.

The intended response is not settled. Plausible behaviors include a retryable safe error, an unavailable/not-found state, or another explicit fallback. Do not encode a chosen interpretation as an approved test expectation. T015 is CONTRACT CLARIFICATION REQUIRED and is excluded from the 14 implementable cases while remaining in the 15-case inventory.

No other product contract was inferred from absent runtime evidence. The false registry branch has explicit source behavior and receives a synthetic test fixture; it is not contract-blocked.

## Environmental and layer dependencies

- **No current environment blocker:** Phase 2.1 uses static evidence only. No database or browser environment was required or checked.
- **PGlite later:** Existing API tests use the isolated PGlite harness. Any future run must bind both Prisma configuration/runtime URL variables explicitly and prove resource ownership before connection, per the Unit/API plan.
- **Next rewrite later:** T014 requires an actual same-origin rewrite to the task-owned Express listener. A browser route mock, direct API request, or PG-030 /api/auth/me request alone cannot satisfy it.
- **PostgreSQL:** Provider-specific contention is not justified. The dynamic module service reads JSON and makes no business writes or transaction. Auth/session checks and independent browser response ordering remain applicable without creating a conflicting database mutation.
- **Docker:** The user's Docker availability note does not authorize a database target. This plan does not use or inspect Docker resources.
- **User services:** Preserve running Next, API, or Docker processes. No port scan, process termination, or resource cleanup is part of Phase 2.1.

## Historical and security boundaries

- Preserve the PG-028 external datasource incident as OPEN for responsible-owner review. Do not reconnect, identify the remote target, or infer no effects.
- Preserve PG-030's exact 21/21 result and 21 VERIFIED CONTROL classifications, but retain T019's absent transport event limitation and T020's no-module-list request during selector residency.
- PG-030's actual Browser→Next→Express→PGlite integration is for account bootstrap through /api/auth/me. It does not establish the module-detail rewrite or all module destination permissions.
- Source route IDs and the registry are static repository values. The server page resolves unknown/unimplemented IDs before client account policy; this may disclose registry membership through route status. IDs are also visible in the registry/navigation source. No sensitive record disclosure is established; T001 records the exact status boundary.
- Child components can call separate project, administrative-request, or payroll APIs. Module metadata access does not grant those APIs. Their workflows, record ownership, approval steps, and writes are not folded into PG-031.

## Dependencies to clear before a future Phase 2.2 run

1. Separate Phase 2.2 authorization.
2. Preserve the task-owned scratch-copy strategy for the disabled registry ID; never edit the checked-out production registry.
3. Apply the fail-closed datasource preflight before any API/PGlite or integration process starts.
4. Reuse PG-030 API evidence only if exact source/test/harness/configuration/provider hashes and assertion boundaries remain applicable.
5. Resolve PG-031-C001 before testing T015; keep it outside the implementable denominator until then.
6. Preserve original Browser test titles and assertions; do not skip, weaken, or increase retries.
