# PG-063 gaps and dependencies

## Contract decisions required

| Contract / scored assertions | Unsettled behavior                                                                                                                                                                                                 | Owner and independently observable acceptance                                                                                                                                                 | Unaffected required checks                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| PG-063-C001 / A099           | Identical capacity writes can be received more than once or acknowledged late. Product could define latest accepted write and an audit per committed write, or impose deduplication and consecutive before-values. | Workload owner and audit owner. Separate lost acknowledgement from rollback, record receipts, exact final compound-key row and ordered audit records under independent writer timelines.      | Atomic rollback, fresh reads, exact audited actor and actual before-value.                 |
| PG-063-C002 / A100           | Determine when an in-flight permission is frozen and whether former-assignee metadata for an otherwise admitted project needs tighter minimization.                                                                | Authorization and privacy owners. Compare established pre-admission revocation, separate in-flight observation and exact projected keys with synthetic former local and transferred assignee. | Fresh post-revocation denials, foreign-scope exclusion and current allowed projection.     |
| PG-063-C003 / A101           | Confirmed schedule slot source and whether approved leave should adjust manual capacity or stay read-only planning context.                                                                                        | Workforce planning and attendance owners. Define source of truth, DST and partial-day policy and compare independently computed daily and weekly values.                                      | Current source-backed approved leave context, manual capacity and attendance independence. |
| PG-063-C004 / A102–A103      | Malformed 2xx DTO could fail closed and clear stale context, or retain last good data with an explicit failure indication.                                                                                         | Web and API owners. Feed a controlled malformed successful response and observe explicit status, confidential context, retry and restored current population.                                 | Ordinary transport failures, obsolete responses and valid recovery.                        |

## Execution dependencies

The authorized portal, independent middleware, production endpoints, legal fixtures, protected populations, numerical oracles, primary and supporting observers are specified across the other reports. PG-044 administrative scope is a comparison only. Preserve PG-062 T011 and earlier findings, historical wrapper and generated-file custody restrictions. The PG-061 and PG-062 evidence manifests are absent in this checkout. Historical integrity results remain historical and cannot establish fresh raw archive equality.

Docker, browser binaries, database ownership, client generation and ability to instrument the installed adapter remain future runtime preflight checks. Use the actual transaction observer in the plan. A trial that cannot bind the targeted production statement to the observed transaction leaves the relevant native evidence blocked.

### Static custody baseline

- Root: C:/Users/ADMIN/Documents/Thesis/Nexus. Branch: 293-test-full-system-audit-for-verifying-recent-changes. Entry HEAD: 74cfad2937128ef1a3e3ebe474558b7efabb1146.
- Entry staged-entry digest: ec84f65fb12e0c7393938481fde3ed1a17fa0570. Entry index SHA-256: B40615478DB1337793E211CADF3151E23A7CEB7134A09EEE9460B021B9E35FDE.
- Tracked status including untracked paths was empty. Existing generated paths include apps/api/.test-build, apps/api/src/generated and apps/web/.next. Preserve them.
- Commit 74cfad29 updates .gitleaksignore and removes a blank line in the current ledger. The current ledger is authoritative. Retained verified entry backup: %TEMP%/pg063-static-custody-b1fc510538e7464d92aee4e92a87d841/PHASE_2_PROGRESS_LEDGER.md, 367791 bytes, SHA-256 4B17B82B731EBC23042FC44BFA4A20C5D144EC68D7753C7172780E1EF5299014.
- PG-028 OPEN. Phase 2 remains in progress at 62/63. PG-063 Phase 2.2 requires separate authorization. Phase 3 NOT STARTED.

## Static design review

## Quality gate scope

| Planned gate or check                                                                                 | Phase 2.1 disposition                                                                                                                 |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm format`                                                                                         | NOT RUN. Root script writes repository-wide and exceeds the eight-report and ledger write scope.                                      |
| `pnpm lint`                                                                                           | NOT RUN. Root-wide launcher and dependency-store write custody were not established. No current wrapper exit is claimed.              |
| `pnpm typecheck`                                                                                      | NOT RUN. Web runs Next type generation and API runs Prisma generation, both outside Phase 2.1.                                        |
| `pnpm format:check`                                                                                   | NOT RUN. The package launcher store scope was not established. Scoped direct verification is accounted for separately.                |
| Direct root lint/compiler                                                                             | NOT RUN. The report change is Markdown only; no repository-wide lint, build or generated dependency checks are represented as a pass. |
| `node node_modules/prettier/bin/prettier.cjs --write "docs/qa/page-verification/phase-2/PG-063/*.md"` | Scoped direct formatting, exit 0. Only the eight new reports were eligible.                                                           |

The ledger is checked for unchanged historical bytes and whitespace. Existing ledger text is excluded from formatting to preserve exact custody.

## Design reconciliation

| Review                                  | Source of permit-ready design / remaining runtime condition                                                                                                                            |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Atomic completeness                     | Scored assertion register, separate variant register, case checklists and unscored feature aliases. Retained source expressions keep their original semantics.                         |
| Numerical and legal fixture review      | Independent arithmetic and explicit legal FK, unique key, date and range populations in execution plan.                                                                                |
| Change/protection compatibility         | Separate changed records, permitted session activity and protected populations by operation. Successful mutation differences are excluded from full-equality checks only as specified. |
| Original test preservation              | Existing Test Baseline provides original declaration and nested iteration anchors. No test file changed in discovery.                                                                  |
| Interaction precision                   | Test specification and execution plan document scope, geometry, validation and focus; report source-backed mismatches as findings during future execution.                             |
| Native boundaries                       | Three distinct real transaction scenarios with snapshot or contention preconditions, independent identities, separate dispatch/completion and finally release.                         |
| Integration classifications             | Same-origin browser rewrite distinct from portal guard, direct Express, intercepted mocks and client calculations.                                                                     |
| Reachability and evidence               | Preconditions and failure independence are scoped to each variant. Durable per-attempt evidence, archived hash equality and protected-state observers are prelaunch requirements.      |
| Coverage and adversarial reconciliation | F/T/A/V, edge and category mappings plus Q1–Q6. Contract decisions remain deferred.                                                                                                    |
