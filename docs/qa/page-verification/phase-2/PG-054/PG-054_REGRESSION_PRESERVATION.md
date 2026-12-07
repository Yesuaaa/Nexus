# PG-054 regression preservation

Entry HEAD ce4ab8cf719090ec0e9441cee80b131e191cfe7f and index fingerprint 3f46f4540040fbaab299f865302c5ec5e315f3a9. The approved design reports and inherited ledger edits were preserved. The two newly added test files reference the existing synthetic fixture and embedded harness without changing their source. The four retained P15 declarations were left intact. PG-028 remains OPEN. PG-053 evidence limitations and PG-054-C001 are unchanged.

Embedded app resources used the existing test-context teardown. This batch provisioned no Docker or browser mirror resources. Root write formatting and recursive typecheck were not run, as the authorized write scope did not cover those scripts' effects.

Scoped ESLint and Prettier passed for the changed test. Four current-attempt logs were hashed in place and independently rechecked. No browser mirror or native Docker resource was provisioned in this continuation. PG-028 remains OPEN.

Scoped ESLint and Prettier and tracked and cached whitespace checks were exercised. Entry HEAD and index remained at ce4ab8cf719090ec0e9441cee80b131e191cfe7f and 3f46f4540040fbaab299f865302c5ec5e315f3a9. No native container or browser mirror was provisioned. No ledger cycle count was advanced. Embedded harness uses independent per-test in-memory resources and teardown.

## Final regression observations

- T010 retains the terminal-group status discrepancy, HTTP 403 for the original 409 oracle. The source evaluates workspace management and group rename eligibility before the active-child lifecycle check, and A099 independently verified scoped immutability.
- T017 retains the approved A181 whole-projection equality failure alongside the independently verified A174 successful rejection and actual expected domain changes. This conflict in acceptance criteria is recorded for review.
- T022 retains an intermittent V132 transport observation. Explicit positive obsolete-response delivery, consumption and rejection used a separate lane. The completed sign-out/in lane preserves the distinction from component or request cancellation.
- T023 and T024 preserve the two original retained Chromium failures. Their separate successful downstream checks do not alter the historical predicates or the failed primary classifications.
- Earlier pages' failed attempts, approved report bodies and historical ledger entries remain in place. No earlier issue or PG-054 application behavior was remediated. PG-054-C001 remains product-owned and PG-028 remains OPEN.

The latest run used the same HEAD as entry, `ce4ab8cf719090ec0e9441cee80b131e191cfe7f`. The staged path list is empty, and the tracked diff is confined to the scoped progress ledger. Test additions, PG-054 reports and ignored workspace evidence remain on disk for review.

## Quality gates and final custody

| Operation                                                   | Final disposition | Scope                                                                                                                                                                                     |
| ----------------------------------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm format`                                               | NOT RUN           | The repository-wide write formatter exceeded recoverable task write scope. Scoped source was formatted. Historical report bytes and the inherited ledger prefix were preserved.           |
| `pnpm lint`                                                 | BLOCKED, exit 1   | The package wrapper could not open the pnpm store operation lock (Windows access denied).                                                                                                 |
| `node node_modules/eslint/bin/eslint.js . --max-warnings 0` | PASS, exit 0      | Direct root script body after all browser mirrors were removed. The preliminary run during a browser mirror lease exited 1 because the root scan included its generated and copied files. |
| `node node_modules/prettier/bin/prettier.cjs --check .`     | PASS, exit 0      | Read-only root formatting check after correcting only appended spacing. The prior direct attempt returned exit 1 on two appended Markdown boundaries.                                     |
| `pnpm typecheck`                                            | NOT RUN           | The recursive wrapper would run Prisma generation and Next type generation across the working repository. Full generated-output custody was unavailable.                                  |
| API direct production and tests TypeScript checks           | PASS, exits 0     | No generation. Production config used `tsc --noEmit --incremental false`; the test check selected `-p tests/tsconfig.json`.                                                               |
| Web direct TypeScript check                                 | PASS, exit 0      | No Next type generation; `tsc --noEmit --incremental false` used the current generated types.                                                                                             |
| Scoped source Prettier/ESLint and Git whitespace            | PASS              | Scoped ESLint used `--max-warnings 0`. Both tracked and cached `git diff --check` returned 0.                                                                                             |

The durable evidence root is `test-results/pg054-phase22/`. The SHA-256 manifest covers current archive files. Browser and rewrite launcher custody files record individual source and archive hashes and compare them before each owned mirror is removed. Root evidence logs written in place were hashed in place. Early T001–T005 numeric commands and results remain in the execution report. The currently retained raw archive begins with T006. The first genuine rewrite attempt has a successful Express reporter and a blank recorded numeric wrapper-exit field. Subsequent Express wrappers record exit 0.

Final Docker and loopback verification found zero labeled PG-054 containers, zero owned Next mirrors and zero listeners on 31854, 31855 and 35854. Source mirrors were removed after verification. The PostgreSQL 16 image was a preexisting local cache and remains. The test-context teardown closed each embedded process. The Git index has no staged paths. The inherited ledger prefix digest was verified before and after the scoped append. There were no commits, staging changes, branch changes or application source edits in this work.
