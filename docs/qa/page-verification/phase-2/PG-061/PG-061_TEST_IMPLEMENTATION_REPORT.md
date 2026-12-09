# PG-061 Phase 2.2 test implementation

Services Overview at `/services/overview` uses an independently authorized global management read at `GET /api/services`. The approved [case-to-runner manifest](PG-061_PHASE_2_2_EVIDENCE/approved-manifest.json) was created before test edits. It accounts for 21 cases, 19 implementable cases, 20 primary selections, 114 scored assertions and 80 variants including the contract entries.

| Layer           | Cases           | New selections | Retained selections |
| --------------- | --------------- | -------------: | ------------------: |
| Express/PGlite  | T002–T006       |              5 |                   0 |
| Mocked Chromium | T001, T007–T017 |              9 |                   4 |
| Genuine rewrite | T018            |              1 |                   0 |
| PostgreSQL 16   | T019            |              1 |                   0 |
| Deferred        | T020–T021       |              0 |                   0 |

The four retained browser selections come from three declarations, including the existing ADMIN and SUPERADMIN loop. T007 and T009 receive additive checks. T008 retains the original empty-catalog body. The test-only rewrite fixture mounts the real Express application and captures correlated receipts and independent PGlite snapshots. The native fixture wraps the original Prisma adapter root `queryRaw` and records actual pool client query submission and completion. The writer and observer use independent connections.

No unit selection was specified. The approved numerical cases exercise page-local transforms through Chromium. The [final register](PG-061_FINAL_VERIFICATION.md) records remaining implementation and evidence limitations separately from selection counts.
