# Converyn · Final consolidated assessment

20 December 2026 · Security, performance and reliability · [Management brief](EXECUTIVE_SUMMARY.md)

## 1. Executive summary

**FINAL COMPLETE. Overall PARTIAL — QUALIFIED CONSOLIDATED ASSESSMENT COMPLETE.** Supported session controls and selected authorization decisions held in the retained evidence. The historical messaging defect and incident remain open. Security discovery gaps prevent a general security conclusion. The two-client exercise demonstrates correct scoped responses during a short paired workload. The largest visible performance concerns are attendance layout shifts and workload main-thread cost.

## 2. Assessment scope

Consolidation of existing records only on branch `440-testsec-security-penetration-performance-and-reliability-phases`. No new application, browser, database or scanner execution. The [master plan](MASTER_TEST_PLAN.md) and [threat model](ARCHITECTURE_AND_THREAT_MODEL.md) cover the browser, Next.js same-origin API proxy, Express authorization, Prisma and PostgreSQL boundaries. The [control map](SECURITY_COVERAGE_MATRIX.md) gives standards context. No security or compliance certification.

## 3. Repository and environment baseline

Entry was clean at 47a9922e1076f674eb7008794294435ea7967f8c. Compared with 3d338351, changes were confined to the QA reports and scripts. The Git comparison of apps, certificates, Docker inputs, patches, lockfile, workspace and package definitions with build 38c70b00a20924e01cb4d81001cccb5386acbb13 returned no changes. The retained image source is distinct from runner revisions. Earlier discovery at 4ce0bdb preceded image preparation. Readiness at 65046bcc, session smoke at 3b197ed4, regression at 9476091c and closure at 50887abf and 3d338351 used evolving QA scripts. Intermediate working files were not all committed as executed.

[Build record](SEC01_FULL_STACK_READINESS_REPORT.md) and [pinned stack](../../../scripts/sec01/stack.mjs) identify the local artifacts.

| Role       | SHA-256 image ID                                                 |
| ---------- | ---------------------------------------------------------------- |
| Web        | f8e00f7efd57d9a096b8852ffdf214b1336b2b1c4c4adfdc4afad3e5280fb8cb |
| API        | 98b696417719abc9fbe7b59a8c6938de70290bb81869ae02fe88ebce2108759c |
| Migration  | 4c3d71bb2f9b0826f53bfba8033d610da787fa1c0504b26902bcb9f3ae9db40d |
| Observer   | e0bafa03106d70806133ae45ce92dbba0122ab018aff1e8da4cde85023ecebd8 |
| PostgreSQL | 3950ad7c3148ca2175ef1b6c36c9efbf78957ae8fbe8b3a5d7c35af50500382f |

The full stack used disposable PostgreSQL 16.16 with 197 migrations, owner and cluster identity checks, synthetic sessions and suppressed providers. Nine accounts plus anonymous cover two clients, two ordinary staff, two department heads, HR and payroll admins and superadmin. Two departments and four employees were present. Some cases changed grants or roles temporarily. Native runs used dedicated fixture policies where documented. Earlier isolated PGlite and mock checks do not measure native performance.

## 4. Testing methodology

Reviewed reported outcomes against machine records and matched actor, route, stage and iteration keys. [Counting method and exclusions](FINAL_COVERAGE_AND_LIMITATIONS.md). Offline results were 240 passing and one failing runner records including parent groups. The original matrix had 80 matched responses. The subsequent 53 passing assertion vectors include all 16 final overtime vectors. Repeated and interrupted runs retain separate identities. A vector can cover several fields or repeat an invariant. No overall pass percentage is meaningful.

## 5. Tool inventory

[Inventory and limitations](TOOL_INVENTORY.md). Retained use includes Node, PGlite, Chromium 156.0.8078.80, Playwright 1.64.1, Lighthouse 13.9.1, Docker, native PostgreSQL, EXPLAIN and pg_stat_statements. k6 2.4.0 measured health. Node measured business requests. Semgrep 1.189.0, Trivy 0.77.0 and Gitleaks 8.30.0 supplied only the limited historical evidence below. ZAP 2.17.1 availability did not establish scanner admission. There is no Burp assessment, pnpm advisory report or Prometheus/Grafana time series supporting this conclusion.

## 6. Phase results

[Phase-by-phase scope and evidence](FINAL_COVERAGE_AND_LIMITATIONS.md) preserve the latest approved dispositions. SEC-01 through SEC-04, SEC-07, PERF-01 and PERF-04 are PARTIAL. SEC-05 is ON HOLD. SEC-06 functional, PERF-02 defined baseline, PERF-03 bounded concurrency and REL-01 bounded recovery are COMPLETE within their named scopes. FINAL reporting is COMPLETE.

## 7. Authentication and authorization

[SEC-06](SEC06_AUTHENTICATION_SESSION_VERIFICATION.md), [SEC-07](SEC07_AUTHORIZATION_BUSINESS_LOGIC_VERIFICATION.md) and [closure vectors](closure-3d338351.json) support these conclusions.

| Control                         | Evidence and boundary                                                                                                                                                                                                                                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Eligibility and identity        | Missing and invalid credentials returned 400 and 401. Nine synthetic logins matched ID, role, active state, department and headship. SQL found nine session owners.                                                                                                                                           |
| Expiry and refresh              | Offline tests covered 900-second access lifetime, 401 expired access, rotation, replay and concurrent refresh. Native C2 refresh changed stored session/token/consumed counts from 1/1/0 to 1/2/1. Forced absolute expiry rejected identity and refresh.                                                      |
| Password, logout and status     | Self-service change returned 204 and preserved two sessions by design. Explicit revoke-all and logout removed their covered rows. Deactivation invalidated old access and blocked login with 403. Reactivation allowed a fresh session.                                                                       |
| Role and grant changes          | Two audited C2 role transitions changed same-session account-list access from 200 to 403 on restoration. Self-role and status edits were denied. M1 needed an explicit workforce grant and lost access on withdrawal.                                                                                         |
| Object and message boundaries   | Both clients resolved their own workflow and received 404 on the other. Only C1 and H1 read the seeded thread among six tested actors. Archived deletion remains a separate open issue.                                                                                                                       |
| Department and assignment       | H1 saw ES1 history. H2 got 404 and S2 got 403. Ineligible cross-department allocation returned 409 without changing the protected project snapshot.                                                                                                                                                           |
| Financial and approval controls | M1 was denied invoice and payroll lists. M2 read drafts and calculated periods. Offline tests covered stale updates, collection idempotency and role restrictions. No live settlement or comprehensive native posting matrix. Head verification and independent admin approval left the expected audit trail. |

Matrix evidence comprises 29 successes, eight unauthorized responses and 43 forbidden responses. Predicates covered selected fields and denial shape. The matrix does not cover every actor on every write.

## 8. Static security limitations

[SEC-02](SEC02_EXECUTION.md) matched three expected registrations. [SEC-03](SEC03_EXECUTION.md) counted 377 CycloneDX components without advisory detection and excluded development and test dependencies. [SEC-04](SEC04_EXECUTION.md) reviewed filenames and two templates. Comprehensive Semgrep vulnerability, dependency advisory and secret content/history assessments remain incomplete. Platform restrictions prevented broader launches. [Consolidated limitations](STATIC_SECURITY_ASSESSMENT_SUMMARY.md). Unknown findings and false-positive counts cannot be treated as zero.

## 9. Dynamic security limitations

[SEC-05](SEC05_PASSIVE_SECURITY_ASSESSMENT.md) remains on hold. No ZAP passive or active traffic and no completed active penetration testing. Independent scanner port isolation and integration suppression evidence are missing. Authenticated role regression cannot resolve those gaps.

## 10. Frontend results

[Original individual observations](frontend-9476091c.json) and [populated observations](populated-ui-3d338351.json) retain scores, LCP, FCP, Speed Index, total blocking time, CLS, transfers and audit IDs by iteration. Series A contains two valid fresh runs per combination. Series B contains three. The runs column lists individual performance scores in execution order. Other columns are separate within-group medians, with midpoint for pairs. P, A11y and BP are scores out of 100. Timing is in ms and transfer sizes in bytes.

Desktop 1350 × 940 DPR 1 and mobile 390 × 844 DPR 2 used provided throttling, one observer CPU and 1536 MiB. Fresh browser sessions do not guarantee cold server caches. No comparable dedicated warm-cache series or field Core Web Vitals. Other jobs shared the host. The staff and superadmin landing page is /module. The client dashboard is separate. [Detailed benchmark](PERF01_FRONTEND_BENCHMARK.md).

| Series | Page and actor           | View    | Runs       |    P | A11y |  BP |    LCP |   FCP |     SI |   TBT |    CLS |     JS |    Total |
| ------ | ------------------------ | ------- | ---------- | ---: | ---: | --: | -----: | ----: | -----: | ----: | -----: | -----: | -------: |
| A      | /login anon              | desktop | 82, 96     |   89 |  100 | 100 |  740.6 | 590.4 |    675 | 271.9 |      0 | 260860 |   612895 |
| A      | /login anon              | mobile  | 99, 100    | 99.5 |  100 | 100 |  422.3 | 422.3 |    437 |  90.5 |      0 | 260860 | 362062.5 |
| A      | /dashboard c1            | desktop | 78, 77     | 77.5 |   96 |  96 | 1510.8 | 453.1 |   1402 | 379.3 |  0.004 | 356539 |   589113 |
| A      | /dashboard c1            | mobile  | 94, 92     |   93 |  100 |  96 | 1061.1 | 310.5 |    967 | 318.2 | 0.0177 | 356539 |   587489 |
| A      | /service-requests c1     | desktop | 75, 75     |   75 |   97 |  96 |   1307 | 452.6 |   1356 | 482.3 |      0 | 375007 | 533307.5 |
| A      | /service-requests c1     | mobile  | 88, 93     | 90.5 |   97 |  96 | 1116.7 | 412.4 |   1144 | 409.3 | 0.0139 | 375007 |   532490 |
| A      | /settings c1             | desktop | 85, 80     | 82.5 |   97 |  96 | 1182.1 | 435.8 | 1196.5 | 335.1 |  0.039 | 347088 | 506541.5 |
| A      | /settings c1             | mobile  | 97, 96     | 96.5 |   96 |  96 |  923.2 | 365.8 |    970 | 189.9 |  0.061 | 347088 | 503860.5 |
| A      | /staff-workload h1       | desktop | 77, 75     |   76 |   97 |  96 | 1212.8 | 356.4 |   1237 | 471.7 | 0.0104 | 387063 | 543486.5 |
| A      | /staff-workload h1       | mobile  | 85, 90     | 87.5 |   96 |  96 | 1361.7 | 415.5 |   1366 | 502.6 | 0.0412 | 387063 | 543282.5 |
| A      | /request-inbox h1        | desktop | 75, 68     | 71.5 |   97 |  96 | 1363.7 | 404.6 | 1439.5 | 595.3 |      0 | 361760 | 518810.5 |
| A      | /request-inbox h1        | mobile  | 92, 92     |   92 |   96 |  96 | 1138.5 | 425.1 |   1192 | 348.9 |      0 | 361760 | 517710.5 |
| A      | /module/payroll/runs m2  | desktop | 83, 81     |   82 |   97 | 100 | 1174.1 | 409.1 |   1201 | 337.5 |      0 | 407506 |   626956 |
| A      | /module/payroll/runs m2  | mobile  | 95, 93     |   94 |   96 | 100 |    984 | 332.8 |   1002 | 287.5 |      0 | 407506 | 625677.5 |
| A      | /module s1               | desktop | 94, 90     |   92 |   96 | 100 | 1021.4 | 462.1 |   1116 | 196.2 |      0 | 336787 |   484716 |
| A      | /module s1               | mobile  | 99, 93     |   96 |   96 | 100 |   1001 | 344.7 |   1018 | 233.1 |      0 | 336787 | 485928.5 |
| A      | /module r1               | desktop | 93, 91     |   92 |   96 | 100 | 1004.4 | 353.3 |   1067 |   200 |      0 | 336787 | 489062.5 |
| A      | /module r1               | mobile  | 93, 98     | 95.5 |   96 | 100 | 1027.2 | 421.4 | 1041.5 | 236.5 |      0 | 336787 |   490243 |
| A      | /attendance/check-ins s1 | desktop | 71, 74     | 72.5 |   97 | 100 |   1600 | 455.8 | 1310.5 |   473 |      0 | 383612 |   538376 |
| A      | /attendance/check-ins s1 | mobile  | 91, 93     |   92 |   96 | 100 | 1468.6 | 362.8 | 1275.5 | 356.7 | 0.0233 | 383612 |   538183 |
| B      | /staff-workload h1       | desktop | 69, 58, 72 |   69 |   97 |  96 | 1372.5 | 460.8 |   1466 | 700.8 | 0.0104 | 387063 |   544208 |
| B      | /staff-workload h1       | mobile  | 81, 75, 87 |   81 |   96 |  96 | 1548.4 |   430 |   1562 | 772.9 | 0.0412 | 387063 |   544933 |
| B      | /request-inbox h1        | desktop | 68, 68, 76 |   68 |   97 |  96 | 1577.9 |   574 |   1612 | 527.6 |      0 | 361760 |   519927 |
| B      | /request-inbox h1        | mobile  | 90, 93, 90 |   90 |   96 |  96 |   1385 | 368.6 |   1246 | 399.8 |      0 | 361760 |   521380 |
| B      | /attendance/check-ins s1 | desktop | 64, 78, 75 |   75 |   97 | 100 | 1408.3 | 456.5 |   1209 | 405.7 | 0.0917 | 383612 |   540760 |
| B      | /attendance/check-ins s1 | mobile  | 74, 74, 74 |   74 |   96 | 100 | 1164.6 | 369.1 |   1180 | 405.6 | 0.3243 | 383612 |   540952 |

In B the workload page used median 1,086.6 ms script time and 2,048.2 ms main-thread time on mobile. Inbox had 559 measured DOM elements. Mobile attendance CLS reached 0.3243 at the median. Repeated requests include an identity check from the harness. Data density, host load and timing differ between series. None of these observations isolates a component as the root cause.

## 11. API results

The separate [k6 health smoke](SESSION_AND_PERFORMANCE_REGRESSION.md) had five valid 200 responses with minimum, median and maximum 2.148, 2.469 and 4.039 ms. Exclude them from business reads.

[A](functional-9476091c.json) used 242 requests, 121 per client, two departments and four employees. Attendance, billing and payroll reads had empty results. [B and C](closure-3d338351.json) used 119 closed sessions and workdays, one approved leave with three decisions, a seeded verified adjustment, 11 monthly periods and calculated runs with 44 payroll items, PHP 836,000 net, and 48 draft invoices worth PHP 60,000. No approved payroll net or issued invoice revenue. The allocation and messaging fixtures in run 6 were separate from the timed dataset.

A and B were serial with pauses of 260 and 350 ms. C paired two users. Each row uses minimum, sample median and maximum measured from fetch through JSON parsing. Elapsed includes pacing and excludes authentication. Rates are observed completions per second. All retained samples returned 200 with accepted predicates, zero observed response errors. No defensible p95 or p99 at 6–12 samples per row. [Endpoint assertions](PERF02_API_BENCHMARK.md).

| Series | Actor | GET under /api/                                      |   N | Min ms | Median ms | Max ms | Elapsed ms | Reads/s |
| ------ | ----- | ---------------------------------------------------- | --: | -----: | --------: | -----: | ---------: | ------: |
| A      | c1    | auth/me                                              |   8 | 21.409 |    24.043 | 36.446 |       2296 |    3.48 |
| A      | c1    | client/service-requests                              |   8 | 30.219 |    35.056 | 48.466 |    2368.72 |    3.38 |
| A      | c1    | client/service-requests?page=2&search=Series         |   8 | 24.975 |    27.553 | 43.615 |    2321.23 |    3.45 |
| A      | h1    | request-inbox?view=all&page=2&search=Synthetic       |   8 | 28.429 |    33.207 | 55.356 |    2368.28 |    3.38 |
| A      | h1    | workload?week=2026-12-14                             |   8 |  31.26 |    37.343 |  76.16 |    2416.19 |    3.31 |
| A      | s1    | attendance/me/overview                               |   8 | 20.949 |    22.370 | 30.197 |     2268.3 |    3.53 |
| A      | m2    | payroll/overview                                     |   8 | 18.969 |    21.851 |  38.27 |    2284.43 |    3.50 |
| A      | m2    | billing/overview                                     |   8 | 21.488 |    33.778 | 48.292 |    2354.52 |    3.40 |
| B      | c1    | client/service-requests?page=2&search=Series         |   6 |  26.05 |    28.075 |  84.75 |    2326.98 |    2.58 |
| B      | h1    | request-inbox?view=all&page=2&search=Synthetic       |   6 |  29.57 |    31.300 |  41.28 |    2297.36 |    2.61 |
| B      | h1    | workload?week=2026-12-07                             |   6 |  26.61 |    32.745 |  46.13 |    2310.86 |    2.60 |
| B      | s1    | attendance/me/history?from=2026-11-02&to=2026-12-11  |   6 |  24.15 |    28.350 |  45.14 |    2294.88 |    2.61 |
| B      | s1    | attendance/me/overview?from=2026-11-02&to=2026-12-11 |   6 |  22.81 |    24.275 |  31.55 |    2253.39 |    2.66 |
| B      | m2    | payroll/periods?year=2026&page=2                     |   6 |   16.2 |    18.005 |  28.09 |    2220.62 |    2.70 |
| B      | m2    | payroll/overview?periods=12                          |   6 |  15.31 |    17.820 |  22.93 |    2211.64 |    2.71 |
| B      | m2    | billing/invoices?status=DRAFT&clientId=c1&page=2     |   6 |  23.75 |    24.935 |  33.57 |     2261.9 |    2.65 |
| B      | m2    | billing/overview                                     |   6 |  19.45 |    21.355 |  30.29 |    2235.38 |    2.68 |
| B      | r1    | users                                                |   6 |  15.95 |    16.950 |  21.59 |    2208.71 |    2.72 |
| C      | c1+c2 | client/service-requests?page=2&search=Series         |  12 |  20.21 |    24.825 |  74.89 |    4404.67 |    2.72 |

Stage-wide Docker snapshots, five for A and thirteen across B/C, include idle periods. No endpoint-level resource attribution. Each service had one CPU. Memory limits were API 1 GiB, database 768 MiB and web 2 GiB.

| Series | API CPU and MiB          | DB CPU and MiB           | Web CPU and MiB         | App connections including idle |
| ------ | ------------------------ | ------------------------ | ----------------------- | ------------------------------ |
| A      | 3.78–13.95%, 186.9–231.3 | 5.46–12.95%, 129.5–137.9 | 0.72–1.39%, 56.96–70.44 | 5–9                            |
| B/C    | 0–16.43%, 176.1–212      | 0.04–11.99%, 129–158.9   | 0–1.17%, 56.58–60.91    | 5–9                            |

## 12. Database results

[Native SQL report](PERF04_DATABASE_BENCHMARK.md). A used owner queries. B used qa_app on a different cluster with scoped policies. Each is one EXPLAIN ANALYZE observation per query. SQL times exclude HTTP and ORM work. The statement counts are cumulative, including setup. A reported 1,574 calls and 767.981 ms. B reported 2,093 calls and 518.681 ms. Neither supplies query-level deltas.

| Series and query      | Result or shape               | Key plan feature                                         | Planning ms | Execution ms |
| --------------------- | ----------------------------- | -------------------------------------------------------- | ----------: | -----------: |
| A client page         | 10 of 121                     | Index-only scan under limit                              |       0.498 |        0.070 |
| A roster              | 2 of 4                        | Sequential scan                                          |       0.439 |        0.029 |
| A attendance          | Empty aggregate input         | Bitmap heap                                              |       0.282 |        0.052 |
| A payroll             | Empty aggregate input         | Sequential scan                                          |       0.291 |        0.044 |
| A invoices            | Empty aggregate input         | Client index                                             |       0.430 |        0.042 |
| B attendance range    | 29 sessions, 14,460 minutes   | Workday index and session bitmap join                    |       0.648 |        0.174 |
| B employee periods    | 11 items, PHP 209,000 net     | Employee index and calculation, run and period key joins |       1.192 |        0.196 |
| B drafts              | 24 totaling PHP 30,000        | Invoice client index                                     |       0.533 |        0.088 |
| B department activity | 2 employees, 59 sessions      | Department index and session bitmap join                 |       0.540 |        0.163 |
| B ownership page      | 10 C1 records after offset 10 | Client index, sort and limit                             |       0.574 |        0.278 |

The initial five summaries are in workflow.output. The populated plans in run 5 include actual cardinalities, buffers and index names. The observed small sort does not establish a need for an index change.

## 13. Concurrent workload

[Bounded concurrency](PERF03_CONCURRENCY_ASSESSMENT.md) followed 60 validated serial responses on ten routes. Six pairs of C1 and C2 searches with 700 ms pacing yielded 12 correct results in 4.405 s. Each owner saw ten matching titles on page two of 120. Both identities, readiness and protected digest matched after each stage. No proof of simultaneous SQL execution, maximum users or sustained throughput. Stress, spike, endurance and financial concurrency assessments remain deferred.

## 14. Reliability and recovery

[Recovery register](REL01_RECOVERY_VERIFICATION.md). The synthetic counter rollback and waiting commit left one in 4.930 ms. The native request-row exercise observed the blocker, rolled back the temporary change and restored the original title in 19.048 ms. Timing includes coordination and excludes connection setup. Neither represents financial contention.

DB role connection refusal after pool drain produced 200, 503, then 200 on db-check with readiness and login restored. No isolated DB recovery time retained. With API stopped the proxy returned 500. After restart readiness returned in 1,264 ms with the same C1 identity and session count. Same-key overtime replay returned 201 with one persisted request. Offline helpers rejected stale responses and shared refresh with one retry. The native observer saw AbortError after 36.23 ms and identity 200 in 560 ms including process startup and pacing. This does not demonstrate database cancellation. Role changes were reflected in the same session. Selected project, thread, time, leave and financial snapshots held. No disaster recovery, uptime guarantee, failover or recovery objective established.

## 15. Defect and discrepancy reconciliation

[Final register](FINAL_FINDINGS_REGISTER.md). Preserve PG-028-D-001 and the external datasource incident as OPEN, the T011 failure and deferred contracts, the staged payroll fixture failure QA-65046-01 and all three QA-94760-01 failures. The later overtime evidence explains the implemented rejection order and does not settle contradictory product guidance. The lab notification row-policy error and earlier migration readiness failure do not establish production defects. No new confirmed application defect emerged from this reconciliation.

## 16. Optimization recommendations

Start with mobile attendance layout stability, workload script profiling, Inbox rendering and accessibility. Then examine retry scheduling, measured blocking resources and query variability. The [optimization register](PERFORMANCE_OPTIMIZATION_ROADMAP.md) separates observations from proposed causes, measurable targets and dependencies. No change implemented.

## 17. Remaining verification gaps

[Coverage and limitations](FINAL_COVERAGE_AND_LIMITATIONS.md) and [future plan](REMEDIATION_AND_REGRESSION_PLAN.md) distinguish unavailable evidence from failed assertions. Outstanding priorities include independent incident review, archive deletion visibility, leave continuation, staged payroll, financial workflows, comprehensive static and dynamic assessments and comparable warm-cache data.

## 18. Evidence integrity

The incoming manifest at 47a9922e matched 50 paths. Git 50887abf matched 39 baseline paths. The checkpoint matched the original manifest digest and ten embedded payloads. All 39 baseline paths recur among the 50. The [updated manifest](integrity.json) includes six new reports and the appended ledger. Hashes verify bytes under the stated normalization, not the completeness of executed scenarios. The prior final runner refactoring had static checks only. No later full runtime execution substantiates the revised runner. Earlier runtime outcomes apply to their recorded revisions.

## 19. Resource safety and teardown

[Custody ledger](PROGRESS_LEDGER.md). The 9476091c exit inventory had seven containers versus five at entry. Two unlabeled containers b523647a0656 and 13f26d3f8c52 accounted for the difference. Excluding only those IDs from the comparison reproduced the original digest. Both were absent at the next entry. Closure entry and exit matched exactly at five containers, five networks, ten volumes and 25 images. Inventory SHA-256 was 842DE6D6DBD14CFFC6A65D16AE4BF65B3BC3E03DB07164CD85D5A654BD383F8E. All nine closure stacks recorded owned resources absent. Independent ownership filters returned zero.

The independent 3d338351 commit changed only .gitleaksignore. It interrupted the populated UI run and blocked one launch. The change remains preserved. Final traffic checks were unavailable for the interrupted UI runs. Later witnesses cannot reconstruct those intervals. FINAL reviewed retained records without starting Docker, accessing any datasource, sending provider requests or changing application code.

## 20. Qualified conclusion

The evidence supports the defined functional and bounded performance decisions. Treat this as a basis for prioritized follow-up. The overall program remains PARTIAL pending independent closure of mandatory gaps.

**Revision note.** Reporting finished at a40f310edac55b358a2622cdeccf52f30b0eebeb. The independent commit after 47a9922e added four lines only to .gitleaksignore. The application, earlier evidence and runners were unchanged. Workspace formatting, lint and typechecking exited 0. Only the six reports, ledger and reporting manifest belong to FINAL.
