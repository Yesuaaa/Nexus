# Service Management and Operations verification plan

## Mandate and custody

Verify configuration, public discovery, intake, operational decisions, handoff, settlement, delivery and reporting on the owner-approved checkout only. Stop at verification. Preserve historical failures and user changes. Exclude remediation, hosted or external data, live delivery, unrelated administration, general security work and performance benchmarking.

Baseline on 21 December 2026 in Asia/Singapore before execution was a clean working tree on `440-testsec-security-penetration-performance-and-reliability-phases`, HEAD `cb9003a0ff39b5dc6f96eee35b70aeafb69fb88b`. The owner confirmed this branch. Local development at `19dd5d03db6845524d58c880e19b5ba39e9968db` contains HEAD via merge #441. Both trees resolve to `6cdd707557ed3c2fe6c74fb888d8f4f72c65a21b`. No remote status inferred. No branch change, deployment, merge or push.

Root AGENTS.md requires strict TypeScript, offline PGlite tests under apps/api/tests, protected roles, same-origin browser traffic, sessionStorage bearer tokens and the format, lint and typecheck gate. apps/web/AGENTS.md requires installed Next guidance before Next code changes. No Next application code changed. The Nexus platform and CI readiness instructions apply. The added API test imports createWorkflowContext, which starts tests/support/pglite-app.ts. No schema or production source edit.

## Environment

Node 24.16.0, pnpm pin 12.7.0, sandbox fallback 12.15.0 after a package manager lock denial. API and web 0.1.0, Express 5.3.0, Prisma client 7.10.1, PGlite 0.4.3, Next 16.4.6, React 19.3.1, TypeScript 5.9.3 and Playwright 1.64.1 with installed Chromium revision 1248. Python 3.14.7 orchestrates disposable copies. Docker Desktop Linux uses the local named pipe and cached postgres:16 image 3950ad7c3148. Native scripts require random labels, owner and database checks, loopback-only ports and a catalog marker before applying migrations. No download of a database image. Android host tests use cached Gradle 9.5.1 in offline mode.

## Verification sequence

1. SVC-01 reconciles the Phase 1 route inventory and Phase 2 approved expanded registry with the current App Router, Express mounts, shared helpers, schema and migrations. Inventory IDs group user outcomes, independently of the number of endpoints.
2. SVC-02 traces authoritative access and state guards. The workflow map distinguishes fixed requirements, documented behavior, current implementation and policy choices. The matrix separates portal admission from record authorization.
3. SVC-03 binds unique cases to existing executable checks and adds missing same-record lifecycle probes. Only explicit mandatory observations are scored. Every mandatory variant must pass. Common setup, retries and child tests are never counted again as additional cases.
4. SVC-04 uses web units, Express and offline SQL, Chromium with synthetic routes, dedicated real rewrites and controlled PostgreSQL interleavings. Compare status, body, row identity, count, protected siblings, audit cardinality and rollback where specified. One failed selector cannot establish a server defect. Isolated negative tests use synthetic actors.
5. SVC-05 reconciles the linked API paths separately from browser segments. Treat received but unverified payloads and unvisited steps as open. Recheck identities after every handoff. Sufficient cases are not repeated for a different label.

## Test language

The ten categories are Functional, Negative, Edge-case, Security, Abuse-case, Data-integrity, Concurrency, Recovery, Accessibility and Integration. The source is the Phase 2 page specifications and PG-034_EXISTING_TEST_BASELINE.md. The question definitions below follow PG-063_ADVERSARIAL_AND_ABUSE_CASE_ASSESSMENT.md and their catalog application in PG-060_ADVERSARIAL_AND_ABUSE_CASE_ASSESSMENT.md.

| Question | Meaning                          | Service check                                                                 |
| -------- | -------------------------------- | ----------------------------------------------------------------------------- |
| Q1       | Legitimate misuse                | Bound repeated submissions, decisions and delegated effects                   |
| Q2       | Direct entry                     | Separate portal admission from direct Express access                          |
| Q3       | Leakage                          | Exclude unrelated rows, fields, counts and private context                    |
| Q4       | Concurrent or malformed requests | Validate inputs and observe transaction ordering, retry and stored changes    |
| Q5       | Failure and interruption         | Check rollback, stale responses, interruption, recovery and focus             |
| Q6       | Relationship or workflow bypass  | Verify ownership, headship, assignment, stage and prerequisites independently |

PASS requires every listed assertion and variant. FAIL means at least one required observation contradicted the expected result. PARTIAL means incomplete evidence after some valid observations. BLOCKED means a technical prerequisite prevented a usable observation. NOT RUN means no execution. DEFERRED requires a policy choice. Failure of a historical assertion can indicate a changed contract, test data or tooling. Application defects require separate attribution.

## Sources and reuse

Consulted docs/qa/page-verification/PHASE_1_COMPLETE_ROUTE_INVENTORY.md, PHASE_2_PROGRESS_LEDGER.md and phase-2/inventory-revalidation/PHASE_2_APPROVED_EXPANDED_PAGE_REGISTRY.md. The evidence index preserves page specifications, execution results, coverage exceptions, deferred contracts and final reports by path and digest. Also see docs/qa/service-operations, docs/qa/security-performance/FINAL_CONSOLIDATED_ASSESSMENT.md, FINAL_FINDINGS_REGISTER.md and CONVERYN_CONSOLIDATED_ACTION_ITEMS.md. The prior assessment was qualified. TODO-019 and TODO-035 through TODO-039 inform the access and workload checks. TODO-023, TODO-025 and TODO-034 remain separate performance work. PG-028 remains open regardless of any register edit. No historical datasource was used. Historical outcome credit is zero because this run establishes fresh observations without assuming revision, fixture or variant equivalence.
