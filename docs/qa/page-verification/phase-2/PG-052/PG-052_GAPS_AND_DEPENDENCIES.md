# PG-052 gaps, dependencies, and gate accounting

| Contract           | Scope                                           | Question and evidence boundary                                                                                                                                                                                                                                               |
| ------------------ | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PG-052-C001 / T027 | Current-file provenance, related to PG-051-C004 | Can an otherwise legal FK reference point at another workflow/request file while satisfying current child visibility? Schema and current query do not express an independent same-request policy. Require policy and ownership approval before framing an acceptance oracle. |
| PG-052-C002 / T028 | Version pinning                                 | Metadata, file GET and review use independent operations and can observe different current files. Decide expected pinning, update handling and response semantics. Keep current-file transaction verification executable.                                                    |
| PG-052-C003 / T029 | Review selection and acknowledgement            | Latest own review timestamps can tie. A committed write may be followed by a failed response read. No tie order or idempotent acknowledgement oracle approved. Preserve duplicate 409 as implemented.                                                                        |

No fresh runtime evidence exists. PG-051 inherited native availability and browser findings remain as recorded. Architecture dependencies are portal auth/preferences and reusable dialogs, Next API rewrite, Express auth and project routes, Prisma and PostgreSQL or PGlite, and Chromium. PG-028 external datasource incident remains OPEN.

Before any future connection-capable action, resolve effective datasource from inherited process env, dotenv files, Prisma/Next config and harness, compare redacted scheme/host/port/database/source with verified owned fixture lineage, fail closed on missing or differing settings or external providers, and verify that provider/emails/storage callbacks cannot reach live destinations. No secrets in evidence. Copy and hash evidence on both sides before source removal; retain artifacts or precise limitations. Archive effective commands, exits and retry count even on failure; teardown only exact task-owned resources. Keep original tests and inherited incidents/contracts untouched.

## Phase 2.1 gate accounting

- `pnpm lint` ran the root ESLint body and exited 0.
- `pnpm format:check` first exited 1 before dispatch because the pnpm store lock was unavailable. Direct Prettier check initially exited 1 for seven new markdown files. See the final custody entry for post-format results.
- `pnpm format` NOT RUN. Its write scope is the whole checkout. Only the eight authorized reports were scoped for Prettier writes, and the ledger was appended with byte-for-byte prefix preservation.
- `pnpm typecheck` NOT RUN. Recursive package typecheck invokes Prisma generation via dotenv-configured tooling and Next typegen; no generated-file writes, build, datasource initialization or comprehensive package mirror authorized. Neither package-wrapper nor generation body ran.
- `git diff --check` and staged `git diff --cached --check` are read-only. Check new files separately because untracked paths are excluded from those commands.

## Static closeout and custody

The eight design reports and scoped append to PHASE_2_PROGRESS_LEDGER.md are the only changed paths. Entry and final HEAD are 3c7cc7020669a4c33fb203d23a350d4f8c77a321 and the tree is bc0f97c5c2eff52a1139cba1f0cc1404f69779f0. Staged listing fingerprint is d3c694ad5eac3a6ff3e398c25ff4c1c2844a1c8f. The original 338,931-byte ledger prefix exactly matches the recoverable backup in the local temp directory, pg052-ledger-0768cea4-e798-4aaf-ad76-762405329436.md (SHA-256 29c204bd08972f0ae5d614a9ee939606a5a9e88597a0f37935e3617445e54748). Historical findings, contracts and earlier checkpoints remain in that prefix.

The retry of the package format-check wrapper exited 1 before dispatch with the same store lock. A root direct check observed the ledger append spacing before correction. The corrected nine-path direct Prettier check exited 0. The final root direct Prettier check also exited 0. Tracked and cached git whitespace checks exited 0, and separate new-report scanning found no trailing whitespace. No staging, application state, test registration, runtime process, database/socket operation, generated output, Docker activity, live provider or external storage work occurred in PG-052.

The matrix has 202 applicable and 88 scoped N/A rows. A deferred row is policy-dependent wherever applicable, and unsupported single-hop navigation does not invalidate the separately planned real parent-list transition. Current-file version policy, latest review tie handling and failure after a committed review remain explicit. The page cycle remains open pending implementation authorization.
