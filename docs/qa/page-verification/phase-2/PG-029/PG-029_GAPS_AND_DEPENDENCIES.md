# PG-029 — Gaps and Dependencies

Phase 2.1 static design at `8185626a84ee51e070db6bb6a69ced8ab3e87924`. All scenarios are **PLANNED — NOT EXECUTED**.

No new product-contract deferral identified. Explicit GET-only scope, projections and permissions establish covered expectations. Operational archive decisions PG-028-C001/T026, C002/T027 and C003/T030 remain outside the oversight design. See [comprehensive matrix](PG-029_TEST_CASE_SPECIFICATION.md) and [assessment](PG-029_ADVERSARIAL_AND_ABUSE_CASE_ASSESSMENT.md).

High-priority unverified boundaries are expiration/revocation at the actual metadata endpoint, escaped search and exact DTO validation limits, recovery at the endpoint, real Next rewrite and RepeatableRead overlap, independent no-domain-write comparisons, and availability of isolated fixtures. Browser empty/retry/stale response ordering and natural keyboard reachability remain unverified. Preserve existing attachment and participant assertions. Synthetic text fixture establishes literal rendering only within the observed JSX paths. A missing environment in design alone does not establish a blocker.

PG-028 P1 historical incident (2026-11-28 session; exact timestamp unavailable) ran `node node_modules/prisma/build/index.js migrate deploy` from apps/api with DIRECT_URL unset. Prisma config loaded the repository-configured external PostgreSQL pooler (Supabase-style managed hostname, redacted; environment classification unknown). It printed 92 migrations found, no pending migrations, exit 0 and reported applying none. The next test hit only its empty task-owned loopback database and failed 42P01. Corrected P2/P3 independently pinned DIRECT_URL and DATABASE_URL to scratch loopback and applied 92 migrations. No independent external effects review or clearance exists. Responsible datasource owner review is requested through the user. Do not reconnect, rotate credentials or remediate in this phase.

The [isolation plan](PG-029_UNIT_API_E2E_PLAN.md) must pass fail-closed before future connection activity. Incident owner review is separate from verification and remains open.
