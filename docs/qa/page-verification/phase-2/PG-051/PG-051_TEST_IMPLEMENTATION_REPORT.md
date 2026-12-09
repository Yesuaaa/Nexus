# PG-051 test implementation report

PG-051 is Client Project Details at `/projects/[id]`, dispatched by `ProjectAccessPage`. The verified read is `GET /api/projects/:id`. The page owns brief PATCH, change and cancellation POST, change and cancellation review PATCH, and milestone completion PATCH. The file GET is a bounded related-resource lane. The deliverable review route remains outside the selected page mutation scenario.

Entry branch `293-test-full-system-audit-for-verifying-recent-changes`, HEAD `0f1c3debd8e99f46e0ce2bd58214b5b612331d38`, tree `2c922aac42d61c59ff1bf8e4598bfe4755503d17`. The previously inherited cross-spawn override and workspace lock metadata were already in this commit. Runner dependencies were taken from installed local packages. No package resolution or lock rewrite was required. The current API client was generated in an owned mirror with paired inert sentinels, exercised by the compiled API runner and compared against the current schema. This establishes the tested mirror baseline. The shared generated-client limitation remains historical evidence.

## Reconciled manifest

The initial census was performed before editing tests. The approved matrix contains 35 case identifiers, 420 assertion rows, 262 variant entries, 191 coverage mappings, 35 edges and 35 hypotheses. T025 and T026 have additional atomic IDs in the atomic inventory beyond the shorter spans printed in the case table. This report uses the complete atomic inventory, including A025.19–A025.24 and A026.16–A026.19. All approved report bytes remain intact except the appended adversarial execution addendum.

| Primary slots | Declaration path                                                                        | Runtime boundary                                                                                 |
| ------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| R001          | apps/api/tests/pg051-record-id.test.ts                                                  | Existing production ID helper, independently specified boundaries                                |
| R002–R014     | apps/api/tests/pg051-project-details.test.ts                                            | Guarded in-memory PGlite, real Express, independently observed state and history                 |
| R015–R025     | apps/web/e2e/projects/pg051-project-details.spec.ts                                     | Chromium with owned Next mirror and controlled synthetic API handlers                            |
| R026          | apps/web/e2e-integrated/pg051-project-details.spec.ts                                   | Chromium, Next rewrite, Express and guarded PGlite, independent receipt and persistence observer |
| R027–R029     | apps/web/e2e/projects/project-details-regression.spec.ts                                | Unchanged P13-001 through P13-003                                                                |
| R030–R031     | apps/api/tests/features/project-workspace/pg051-project-details.postgres.integration.ts | Native PostgreSQL 16 only, actual adapter statements and independent observer                    |
| T032–T035     | No registration                                                                         | PG-051-C001 through C004                                                                         |

28 new declarations and three retained declarations produce 31 primary selections. The isolated Express provisioner runs in fixture mode and does not add a primary selection. The native tests are compiled and connection-guarded. The launcher records deterministic hold points, transaction identity and snapshot diagnostics, writer blocking, independent readback, rollback injection and post-commit read failure. Its provider availability and execution are separately reported.

## Fixture and observer construction

The test graph extends the inherited synthetic PG-050 fixture in a dedicated helper. Owner A selects p2, B owns p9, the assigned STAFF employee and accepted Department Head independently enter p2, and unrelated actors exercise denials. The derived milestone and file fixtures contain project-distinct identities, ordered notes, a foreign review, visible/sent and private/unsent states, exact five-byte text and a fixed synthetic PNG. Independent Prisma snapshots include projects, related records, file bytes, logs, workflows, notifications and sessions. No production source or behavior changed.

The API tests independently observe business outcomes for all six writes. Frontend recovery, focus and navigation have separate lanes. The actual rewrite records HTTP ingress path and method, response status, authenticated actor and correlation ID before comparing against independent readback. The single approved producer is the owner’s brief update. No destination workflow, provider or financial action was added.
