# Department Management verification plan

440-testsec-security-penetration-performance-and-reliability-phases · 46e97ada7352912650ad86f92e9a2df846e69ca2 · 22 December 2026, Asia/Singapore

The starting Git status was clean. Root and web AGENTS apply. During execution Next generated dev type imports and the production build regenerated the tracked version. No source, migration or historical evidence changes are part of the handoff. Local work only. Exclude PG-028, hosted data, live providers, deployment, remediation and unrelated modules.

## Scope and method

1. DPT-01 traces PG-021 and PG-022 from the [expanded registry](../page-verification/phase-2/inventory-revalidation/PHASE_2_APPROVED_EXPANDED_PAGE_REGISTRY.md) through App Router, policy, components, Express and Prisma. See [inventory](DEPARTMENT_DOMAIN_INVENTORY.md).
2. DPT-02 checks role and page grants independently of placement, project scope and Head identity. See [permissions](DEPARTMENT_AUTHORIZATION_MATRIX.md) and [relationships](DEPARTMENT_WORKFLOW_AND_DEPENDENCY_MAP.md).
3. DPT-03 groups overlapping page and service tests by outcome in the [register](DEPARTMENT_TEST_CASE_REGISTER.md). The source for the language below is the [Service master plan](../service-management-verification/SERVICE_MANAGEMENT_MASTER_TEST_PLAN.md) and the PG-021/022 specifications.
4. DPT-04 uses isolated units, Express/PGlite, mock Chromium, genuine rewrites and native contention. Continue independent cases after failures. Keep unchanged tests and supplemental diagnostics separately. Preserve persisted identities, sibling snapshots, history, response and browser measurements.
5. DPT-05 follows the same synthetic records through [seven workflows](DEPARTMENT_END_TO_END_VERIFICATION.md). Separate API completion from a visible browser journey.

| Category       | Representative DPT cases |
| -------------- | ------------------------ |
| Functional     | 003, 011, 034            |
| Negative       | 002, 023, 029            |
| Edge-case      | 014, 015, 038            |
| Security       | 027–031, 048–049         |
| Abuse-case     | 016, 018, 040            |
| Data-integrity | 007–008, 021–022         |
| Concurrency    | 004, 013                 |
| Recovery       | 006, 019, 037            |
| Accessibility  | 020, 036, 039, 044       |
| Integration    | 033, 040–043             |

Q1 Legitimate misuse covers replay. Q2 Direct entry checks routes and APIs. Q3 Leakage checks projections. Q4 Concurrent or malformed requests covers conflicting saves and invalid input. Q5 Failure and interruption checks rollback, cancellation and retry. Q6 Relationship or workflow bypass checks current Head, membership and accepted ownership.

PASS requires all mandatory outcomes. FAIL means a contradiction, including an unresolved mismatch with a retained expectation. PARTIAL means some observations remain incomplete. BLOCKED means scope or environment prevents assessment. NOT RUN means no attempt. DEFERRED requires a product decision. Case status and defect attribution are independent. No result inherited from earlier revisions.

## Runtime

Node 24.16.0, pnpm 12.15.0 sandbox fallback after store lock denial, API/web 0.1.0, Express 5.3.0, Prisma 7.10.1, PGlite 0.4.3, Next 16.4.6, React 19.3.1, Playwright 1.64.1, host Chromium 156.0.8078.4 and PostgreSQL 16.16. The installed Next distDir guide and project testing instructions informed the build. No regression credentials were loaded by the dedicated Playwright configuration. API simulations and in-memory targets follow the repository runner. Scope decisions follow the [tool inventory](../testing-toolchain/QA_TOOL_INVENTORY.md) and [profiles](../testing-toolchain/QA_PERFORMANCE_TOOLING.md).
