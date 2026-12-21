# Module integration

Each row inherits Express/PGlite, Playwright/Chromium, SQL state checks, desktop and mobile Lighthouse, k6 baseline/concurrent/recovery and Prometheus/Grafana snapshots. Require correct status and shape, authorized visibility, protected-state invariance for denied actions, thresholds and complete teardown. Save sanitized browser/API observations, SQL deltas, timing summaries and panel values. Share dependency inventory only at matching revision and scope. Static fixtures are tool controls. ZAP and Burp assessments remain blocked across all rows.

| Module and profile                           | Candidate actors | Additional evidence and acceptance             |
| -------------------------------------------- | ---------------- | ---------------------------------------------- |
| Service Management, service                  | c1/c2            | Own requests visible, peer rows absent         |
| Department Management, department            | r1/c1            | Membership counts agree with permitted scope   |
| Employee Management, employee                | m1/c1            | HR fields visible only with applicable grant   |
| Account and Permission Management, account   | r1/s1            | Role and active state preserved on self edits  |
| Project Management, project                  | s1/c1            | Workspace rows agree with assignments          |
| Attendance, Leave and Scheduling, attendance | s1/c1            | Calendar dates and balances reconcile          |
| Payroll Management, payroll                  | m2/m1            | Payroll scope and synthetic totals reconcile   |
| Billing and Financial Management, billing    | r1/c1            | Ledger balances match without provider calls   |
| Shared system features, shared               | anonymous/c1     | Login renders, session and health checks agree |
| Cross-module integration, integration        | h1/s1            | Request and downstream status changes agree    |

These are integration candidates. Verify entitlements and expected responses for each feature before execution. Only shared readiness and existing fixture controls were selected here.
