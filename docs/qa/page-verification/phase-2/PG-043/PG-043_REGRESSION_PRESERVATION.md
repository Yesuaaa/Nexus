# PG-043 regression preservation

Entry HEAD f439698b487a0aba1451d9f6f43dcc3ffcb3e8f5, branch 293-test-full-system-audit-for-verifying-recent-changes. Entry already contained the eight untracked Phase 2.1 reports and the tracked ledger modification. No intervening commit. The index was empty.

Six retained declaration sites and seven slots are preserved, including two browser slots not run. Five retained slots ran with eight nested API subtests. The API diff changes only the invalid-query loop to retain each response and add the approved T009 error-object checks. Original fixtures, order, conditions and hooks remain. New declarations are isolated in pg043.test.ts. No production files, schema, shared runners or package scripts changed.

Ledger and adversarial source snapshots were retained under test-results before appending. Existing report text and historical ledger findings were preserved. No Git mutation, browser mirror, native resource or external provider action occurred. Existing ignored API build directories were left in place. The test runner owns and cleans each invocation's build path, and PGlite registers listener/socket/database teardown per test.

## Gate accounting

Direct scoped ESLint on both API test files exited 0. The initial scoped formatting check after a local edit found line-ending style changes, which were formatted in the owned new file. Final scoped checks cover the API tests and Phase 2.2 documentation. The API runner compiled its test tree successfully on attempts 01, 03 and 04. Root pnpm format, pnpm lint and pnpm typecheck wrappers were NOT RUN. Complete write custody for root format/typecheck was not established.

## Continuation preservation and quality

Continuation started and ended at f439698b487a0aba1451d9f6f43dcc3ffcb3e8f5 on 293-test-full-system-audit-for-verifying-recent-changes with an empty index. The eight approved design reports and incomplete checkpoint artifacts were inherited. Pre-continuation documents were stored in the ignored pg043-continuation-custody directory. The progress ledger and original adversarial assessment were appended without changing inherited bytes. The earlier incomplete checkpoint remains historical.

The retained API test diff adds three mandatory evidence repairs and preserves the T009 checks. The acceptance response is captured once so the same original request can supply status and exact server trace. Original test order, hooks, setup, replay and expected predicates remain. No retained browser spec, Web unit test, migration fixture, production module, dependency or Git index was edited. Browser runners are separate from the original selections. The Root ESLint script body and read-only Web TypeScript command passed. The API test compile ran through the scoped runner with the native and embedded selection. Root pnpm format, pnpm lint and pnpm typecheck wrappers were NOT RUN. Whole-root formatter and typecheck write footprints were outside the established recoverable custody. Scoped formatting covers the task-owned test files and reports.

Disposable PostgreSQL containers and anonymous volumes were removed with ownership scoped by container name, full ID and label. The final local Docker check confirmed no PG-043-labeled container and no remaining first-attempt volume. Owned Next processes were terminated by their recorded process trees. The final Express fixture completed guarded shutdown with a passing lifecycle TAP. The final local listener inventory showed no owned port in LISTENING state on 31443, 31444 or 35443. After both archived mirror artifact hashes matched their original files, the two verified dependency junctions were detached and only the owned browser mirror was removed. Inherited dependencies and generated directories were preserved.
