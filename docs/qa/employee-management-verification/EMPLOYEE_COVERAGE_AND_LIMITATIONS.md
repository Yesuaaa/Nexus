# Coverage, performance and limitations

[EMP-12 final handoff](EMPLOYEE_MANAGEMENT_FINAL_HANDOFF.md) replaces prior status, decision and verifier instructions. Use evidence/emp12/verify.cjs.txt for the current manifest.

## Bounded performance and reliability

volume.txt records Playwright 1.64.1 and Chromium 156.0.8078.4 on the local Windows host, synthetic SUPERADMIN, 900 px high. Each pair is a fresh page context followed by same-context navigation, first / repeat in ms. Playwright routing restricts requests to the local origin and disables browser HTTP caching. Repeat samples reuse process and server state. Neither cold host caches nor a mobile CPU or network were simulated. No percentile, SLA or capacity inference follows from two samples.

| Records | Width | Employee GETs / decoded bytes per run | Render      | Next    | Search    | Sort     | Filter    | Render JS / task ms by round |
| ------: | ----: | ------------------------------------- | ----------- | ------- | --------- | -------- | --------- | ---------------------------- |
|     100 |  1440 | 1 / 53,537                            | 440 / 400   | 89 / 55 | 247 / 235 | 105 / 66 | 361 / 357 | 144 / 326, 121 / 299         |
|     100 |   390 | 1 / 53,537                            | 477 / 422   | 99 / 83 | 241 / 238 | 74 / 80  | 368 / 367 | 155 / 352, 134 / 325         |
|     500 |  1440 | 5 / 265,325                           | 545 / 539   | 52 / 65 | 243 / 236 | 63 / 79  | 347 / 373 | 143 / 344, 119 / 319         |
|     500 |   390 | 5 / 265,325                           | 577 / 534   | 85 / 74 | 246 / 239 | 68 / 78  | 372 / 338 | 151 / 365, 123 / 321         |
|    1000 |  1440 | 10 / 530,091                          | 1024 / 1087 | 66 / 60 | 234 / 237 | 71 / 103 | 362 / 364 | 141 / 353, 143 / 389         |
|    1000 |   390 | 10 / 530,091                          | 1000 / 1024 | 55 / 58 | 233 / 231 | 83 / 65  | 358 / 354 | 139 / 347, 127 / 355         |

Each sample line ends with elapsed, script, task and layout milliseconds, JS heap KiB and DOM node count. Render uses document counters and subsequent steps use duration differences. At 1,000 rows render heap ranged from 10,604 to 18,158 KiB. Directory totals include 997 profiles and three account-only entries at that size. Each run verified unique IDs, exact generated names, second page order, single search match, descending names and active-only sequence. No additional employee reads during local operations. Each size retained its protected digest. pilot.txt sampled outgoing and incoming animated rows together. The final runner waits for settled row equality. Timings measure the target becoming available, separately from the final order assertion.

**P2 · TODO-040 comparison proposal only.** For repeated tests on this setup, use rounded observed maxima at 1,000 as investigation triggers of 1.1 s render, 100 ms pagination, 250 ms search, 110 ms sort and 380 ms filter. Review ten-page fetching and response size before setting a budget on representative devices. No owner-approved latency threshold. Existing Lighthouse 13.9.1 navigation and interaction evidence remains in ../stack.txt and ../closure/measure.txt. First detail and edit openings were 1,321 and 1,198 ms versus repeat 578 and 552 ms. No new Lighthouse score inferred.

### Overview measurements

snapshot.txt recorded nine employee requests and one department request per view. Stable restored results consumed 16,650 decoded bytes including 1,147 department bytes. The first employee response alone was 5,596 bytes, with email, contactNumber, account identifiers, image, dates and placement fields. Only totals are consumed from these lists. The department response includes head, team and service information beyond grouping labels and member counts.

Active + On leave + Inactive must equal current directory total, excluding archive. Unclassified account-only entries mean type counts need not sum to that total. Shares round each department member count divided by the sum of placed members, excluding unplaced records. Independent rounding can differ from 100% in sum. At 1,000, 505 active plus 495 inactive reconciled. Moving Morgan from Alpha to Beta and back during overview retrieval produced 3/2/1 then 4/1/1 of six placed, with shares 50/33/17 then 67/17/17 and matching reloads. During status writes the mixed generations described in EMP-DEF-004 recovered to 8/0/1 and 9/0/0 on refresh.

The browser paused a request before forwarding it. The status and transfer responses were real. This demonstrates application request ordering across committed updates without asserting overlapping SQL writers or native isolation. Prior PostgreSQL 16 evidence remains in ../native.txt and ../paired.txt. No new native lock experiment was needed for this HTTP sequence.

## Coverage boundaries and manual work

- **EMP-024.** Node requests via Next and Express used GET /api/employees?pageSize=100, linked Alice detail and account-only detail. Default ADMIN, read-only ADMIN and SUPERADMIN received 200. Ordinary STAFF, Head and USER received 403 without protected markers. All protected digests matched. privacy.txt lists exact nested keys. No compensation amount, reason marker, credential, token or grant markers were found. No financial visibility is inferred from employee access.
- docs/features/employee-management.md, employee-table.tsx, employee-details-drawer.tsx and use-employee-table.ts support identity, image, email and contact, role, status, placement, type, date, filtering and archive display. Editors also use updatedAt and linked identifiers for mutation and account workflows. Department and team names support display. Read-only necessity for createdAt, updatedAt, raw accountId, department.code and redundant departmentId/teamId alongside nested IDs remains unspecified, including account-only timestamps. D01 establishes purpose limitation without granting these fields. Compare exact per-projection keys once resolved. No undocumented field alone is called a defect.
- **EMP-049/054.** Escape restored the opener and another menu opened after dismissal. Pointer clicks on empty space closed the menu. BODY then held focus and Tab reached navigation at both widths. Keyboard dismissal restored local focus. Keep the outside-click behavior under accessibility review. Overview at 390, 479, 480, 481, 1023, 1024, 1025, 1279, 1280, 1281 and 1440 showed three department rows, zero internal and page overflow and correct grid and Share visibility in both DOM and accessibility snapshots. Manage employees worked at both extremes.
- **EMP-050 / TODO-028.** No live Narrator or NVDA session was observed. At 390 × 900 use an approved screen reader and synthetic populated card. Record reader, version, browser and width. Read by row and cell, then Tab and Shift+Tab from search through filters and actions. Confirm spoken ID, separate name and role, email or displayed contact, department, position/team, type, start date, status, contextual headings and person-specific action. Verify visible focus, Escape and return order. Capture spoken context for concatenated AliceStaff and standalone Active. Browser AX inspection cannot establish this.
- **EMP-075.** The Burp Desktop 2026.12.4 artifact hash matched ../controls.txt with prior Java 21 help evidence. Follow docs/qa/testing-toolchain/QA_DYNAMIC_SECURITY_TOOLING.md. Verify isolated disposable desktop with no shared data, trusted CA changes, external route or application. The operator personally reviews and accepts terms if appropriate. Confirm Community, exact build and runtime in GUI. Verify empty temporary session and disabled listeners, extensions and integrations. Close, discard temporary home and confirm no processes, listeners or exports. Record operator, time and outcome. No GUI, edition or interception claim.
- **EMP-071.** scripts/qa/ready.mjs lines 204–210 limits k6 2.4.0 to health. No admitted employee load profile with bounded resources, duration, stop criteria, monitored state and database controls. Prior Prometheus 3.5.0 snapshots and Grafana 12.2.0 verification of 11 dashboard queries in ../stack.txt cover a mixed batch. There is no continuous employee series or new k6 workload.
- **EMP-072.** ../retry.txt, ../advisory.txt, ../controls.txt and ../closure/toolcheck.txt retain pinned readiness evidence. Semgrep CE 1.189.0 marker control only, application source blocked. Trivy 0.77.0 synthetic SBOM only, dependency and container assessments blocked. Schema 2 official cache matched the prior SHA-256 on December 28 within the December 28 01:20:46 to December 29 01:20:46 UTC window. Gitleaks 8.30.0 synthetic redaction only, repository assessment blocked. ZAP 2.17.1 version only, target assessment blocked. Burp application assessment also blocked. Each requires independent permitted admission. No restricted assessment was retried. No security clearance.

---

## Archived pre-EMP-12 report

All sections below describe the previous verification and preserve its original decisions and counts.

## Current verification

EMP-068 now has two authenticated Lighthouse interaction traces. EMP-083 completed all three browser variants. Health workloads and scanner controls retain their original limits.

[Verification closure](EMPLOYEE_MANAGEMENT_VERIFICATION_CLOSURE.md) | [Case comparison](EMPLOYEE_OUTSTANDING_CASE_RECONCILIATION.md) | [Decisions](EMPLOYEE_PRODUCT_DECISION_REGISTER.md)

### Dialog timings

Authenticated ADMIN in a six-profile fixture, 1440 × 900, Playwright and Puppeteer Core 24.43.1 on shared Chromium CDP. Lighthouse 13.9.1 timespans used provided conditions on the local host. First and repeat rounds used the same page without reload. Pairs below follow that order. Performance.getMetrics deltas include a 480 ms observation tail beyond the interaction timer. Response counts include chunks and background reads. See measure.txt and measure.cjs.txt.

| Interaction      | Elapsed ms |    JS ms | Main task ms | Layout ms | Responses |
| ---------------- | ---------: | -------: | -----------: | --------: | --------: |
| Open detail      | 1321 / 578 | 122 / 83 |    365 / 244 |     8 / 3 |     2 / 2 |
| Escape           |  221 / 224 |  18 / 18 |      75 / 69 |     0 / 0 |     1 / 0 |
| Reopen edit      | 1198 / 552 | 132 / 80 |    444 / 235 |    15 / 9 |     3 / 2 |
| Invalid position |   124 / 84 |  21 / 14 |    115 / 127 |     2 / 1 |     0 / 0 |
| Correct and save |  415 / 357 | 119 / 97 |    422 / 347 |   17 / 11 |     3 / 2 |

Combined round TBT 70.882 / 6.881 ms, CLS 0.004441 / 0.001305, main thread 1443.742 / 1037.957 ms, boot time 448.283 / 321.021 ms and INP 150.825 / 62.407 ms. The compressed traces retain 22,723 and 19,395 selected complete events with name, timestamp, duration, process and thread. No navigation score or dialog LCP inferred. Two PUT 200 responses persisted Lead Architect then Architect. Escape restored the action control and validation focused position. Focus was BODY after save at the observation point. Check the next Tab stop on repeat. First openings exceeded one second and included chunk requests. Two rounds cannot establish a budget or cause.

### Overview and directory accessibility

At height 900 the viewport → container/table widths in pixels were 390 → 344/310, 479 → 433/399, 480 → 434/400, 481 → 435/401, 1023 → 890/856, 1024 → 891/857, 1025 → 892/858, 1279 → 967/933, 1280 → 968/604, 1281 → 969/604 and 1440 → 1122/706. One grid track through 1279 and two thereafter. Zero page and internal overflow. Department and Employees with three department rows remained visible. Share appeared visually and in the accessibility representation from 480. Compact directory inspection exposed an employee-specific action and tab focus, concatenated AliceStaff and an isolated Active value. No screen reader session was observed. Browser snapshots alone leave spoken associations unresolved.

## Original run record

The material below preserves the baseline. Earlier totals, outstanding work and verifier instructions apply only to that snapshot.

## Feature-to-tool coverage

| Feature or assessment         | Tool and evidence                                                                                       | Actual scope and result                                                                                                        |
| ----------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Identity, transfer, lifecycle | Playwright 1.64.1 / Chromium 156.0.8078.4 [visible](evidence/visible.txt), [read](evidence/journey.txt) | Same-origin real pages, synthetic Express and PGlite state. Mock directory, overview, validation and focus reported separately |
| Directory and overview        | Lighthouse 13.9.1 [stack](evidence/stack.txt)                                                           | Authenticated 8 navigations. No independent drawer or edit Lighthouse score                                                    |
| Conflicting writes, rollback  | PostgreSQL 16 [native](evidence/native.txt), [paired](evidence/paired.txt)                              | Four fresh loopback instances, 197 migrations each. Also isolated 16.16 with pg_stat_statements 1.10 for measured reads        |
| Employee GETs                 | QA observer [stack](evidence/stack.txt)                                                                 | Six serial functional timings. Employee-specific k6 BLOCKED                                                                    |
| Health                        | Grafana k6 2.4.0 [stack](evidence/stack.txt)                                                            | Fixed health profile only, no business load or capacity inference                                                              |
| Mixed measurements            | Prometheus 3.5.0 and Grafana 12.2.0 [stack](evidence/stack.txt)                                         | Isolated datasource and dashboard, 11 panel queries, no continuous sampling attribution                                        |
| Employee source               | Semgrep CE 1.189.0 [retry](evidence/retry.txt)                                                          | Isolated marker control PASS. Application assessment BLOCKED                                                                   |
| Dependencies and images       | Trivy 0.77.0 [retry](evidence/retry.txt), [advisory](evidence/advisory.txt), [pin](evidence/db.json)    | Synthetic SBOM and offline compatibility PASS. Application dependency and image assessment BLOCKED                             |
| Credential exposure           | Gitleaks 8.30.0 [retry](evidence/retry.txt)                                                             | Invented marker and redaction only PASS. Repository assessment BLOCKED                                                         |
| Dynamic assessment            | OWASP ZAP 2.17.1 [retry](evidence/retry.txt)                                                            | Isolated version only. No independent target admission, application BLOCKED                                                    |
| Manual assessment             | Burp Desktop 2026.12.4 [controls](evidence/controls.txt)                                                | Checksum and Java 21 help PASS. Community GUI and edition unverified. Interception and application assessment BLOCKED          |

[Provenance](evidence/provenance.txt) records Docker identities and build revisions. Tool versions use the centralized inventory matched to image IDs, with runtime checks where recorded. No security clearance follows from controls or normal authorization tests. The first three synthetic workers initially returned nonzero while Docker was starting. The repeat reached expected exits and absence checks. [Five profile tests](evidence/profiles.txt) verified control contracts. No scanner was given application content or an endpoint.

The prior advisory cache was expired and excluded. The official ghcr.io/aquasecurity/trivy-db:2 transfer completed at 07:34:48 UTC on 28 December. Verified schema 2, exact metadata and SHA-256 2e52cee480f30e779bab9da1c2a079249e6e3d59289169dab046385ceb34df09 against a fresh run-local pin before fixture parsing. Updated 28 December 01:20:46 UTC, next update 29 December 01:20:46 UTC. This is a local integrity check, without an independent publisher signature claim. The tracked toolchain pin was untouched.

## Measurement record

Authenticated Lighthouse 13.9.1 with QA observer Chromium and HR m1, two fresh browser launches per profile and page, provided throttling, desktop 1350×940 DPR 1 and mobile 390×844 DPR 2. Storage reset disabled to preserve session. No controlled warm-cache comparison. Windows Docker Desktop shared with other verification. Nine synthetic accounts, four HR rows and two departments, six visible directory identities. Times in ms, paired in execution order.

| Page      | Profile | Performance | Accessibility | LCP         | TBT       | CLS               | JavaScript bytes |
| --------- | ------- | ----------- | ------------- | ----------- | --------- | ----------------- | ---------------- |
| Directory | Desktop | 69 / 77     | 97 / 97       | 1515 / 1165 | 621 / 455 | 0 / 0             | 372786           |
| Directory | Mobile  | 85 / 83     | 96 / 96       | 1089 / 1065 | 412 / 464 | 0.138 / 0.144     | 372786           |
| Overview  | Desktop | 85 / 85     | 96 / 96       | 1164 / 1054 | 290 / 315 | 0.010 / 0.010     | 347095           |
| Overview  | Mobile  | 89 / 90     | 96 / 96       | 970 / 881   | 362 / 336 | 0.10023 / 0.10023 | 347095           |

Each overview issued nine employee reads, each directory one, plus a department read per navigation. Employee reads returned 200. The directory used 517 DOM elements and roughly 1214–1738 ms main-thread time. Overview used 340 and 1061–1260 ms. Recurring flags included unused and legacy JS, blocking work, contrast and visible label versus accessible name. Mobile layout shifts repeated. Neither an isolated cause nor a production budget breach is established.

Serial same-origin GET observations, one each including JSON consumption, all 200. List 35.1 ms (six), search Person s1 34.0 (es1), department d1 79.7 (eh1 and es1), detail es1 19.2, team options 18.0 (teams key), active 72.6 (six). Login plus reads added 145 SQL calls and 27.89 ms execution. Employee, User, Team, Department and both management-history digests matched across reads and navigations. Session churn excluded. The mixed readiness batch recorded 4707 calls, 821.53 ms and two connections. No per-endpoint SQL attribution.

Only health used k6, 1/2/1 VUs × four requests each, zero errors, p95 2.80/4.48/2.30 ms. Prometheus and Grafana verified 11 panels from batch data. DB/API/web/observer memory 128221184/290033664/104341504/904097792 bytes and interval CPU 8.36/0.87/2.49/5.76%. CPU interval covers the health sample window. These are snapshots without continuous employee-specific monitoring. See [stack](evidence/stack.txt).

## Concurrency and reliability

Independent PostgreSQL 16 instances used a pinned image, random loopback ports, tmpfs and a checked cluster ID. The paired tests held a SHARE table lock until two distinct application backends were observed in the blocker chain. Duplicate creation returned 201/409, title and transfer 200/409 each. The winner retained one linked employee and synchronized identity. Create wrote two workforce subjects plus one account event, edit one workforce event, transfer two workforce subjects with the new team and membership. Each winning workforce group shared one operation and actor. The separate attachment race returned 201/500, detailed under T032. Seventeen deactivation subcases passed including both orderings of attendance in/out, stale link checks, competing disables and five rollback injections. See [paired](evidence/paired.txt) and [native](evidence/native.txt).

**Coverage still open.** EMP-024 full personal and pay field policy, EMP-046 removed opener, EMP-049 modal switching, EMP-050 compact headers, EMP-054 grid expectations and EMP-075 Burp readiness remain partial. EMP-068 drawer and edit Lighthouse interaction traces and EMP-083 continuous browser leadership, attendance/leave and workload journeys were not run. The app has no standalone edit or drawer URL and the admitted Lighthouse runner measures navigation. Coverage excludes real provider effects, non-Chromium engines, assistive technology sessions, full combination testing of delegated grants, long-lived background tabs, continuous production monitoring, high volume and unconstrained load. No historical PG-028 datasource access.

[Cases](EMPLOYEE_TEST_CASE_REGISTER.md) and [action items](EMPLOYEE_MANAGEMENT_CONSOLIDATED_ACTION_ITEMS.md) keep controls, product decisions and coverage debt separate.
