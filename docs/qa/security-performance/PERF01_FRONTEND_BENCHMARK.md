# PERF-01 · Landing pages and workflows · PARTIAL

20 December 2026 · 9476091cf0ec66ef14d5616d1cfdeb644b846373. [Individual samples, audit IDs, commands and cluster identities](frontend-9476091c.json) · [Worker](../../../scripts/sec01/frontend.cjs) · [SHA-256](integrity.json).

Lighthouse 13.9.1, Chromium 156.0.8078.80 via Playwright 1.64.1 executable and puppeteer-core. Headless on one CPU, 1536 MiB. Desktop 1350 × 940 DPR 1, mobile 390 × 844 DPR 2. Provided throttling without synthetic network or CPU slowdown. Fresh browser, one page per sample, synthetic login before authenticated navigation. Shared host with overlapping offline and quality checks. Different lab instances and small sample size limit comparisons. These are laboratory timings only.

## Reconciliation

- Run 1 exited 1 after 14 valid observations. Docker exec failed before Settings mobile produced a record. No cause established. Its final traffic witness was not reached. The runner removed its resources.
- Run 2 with process reaping enabled resumed at Settings mobile and exited 0 in 493.181 s before cleanup. It supplied 22 valid samples. Two /attendance entry checks were marked redirect-or-incomplete and excluded. Second iterations on that URL were NOT RUN. The entry component in apps/web/src/features/attendance/pages/attendance-entry-page.tsx redirects personal users.
- Run 3 measured the destination directly, exit 0 in 111.570 s before cleanup. Four samples passed. Across runs, 40 valid navigations with two per row. PASS requires final path matching both in the browser and Lighthouse, metrics present and /api/auth/me returning the fixture identity where authenticated. No score threshold. These checks do not assert every widget rendered correctly.
- Staff and superadmin use /module per apps/web/src/features/auth/model/auth-portal.ts. Separate staff and administrative dashboards remain unverified. The dashboard component at apps/web/src/features/dashboard/pages/dashboard-page.tsx returns null for non-clients. Payroll used empty periods.

## Pair medians

P, A and BP are performance, accessibility and best practices out of 100. Times in ms, CLS unitless. JS and total are transferred bytes. A two-value median is the arithmetic midpoint.

| Path                  | Actor | Profile |   N |    P |   A |  BP |    LCP |   FCP | Speed Index |   TBT |     CLS |     JS |    Total |
| --------------------- | ----- | ------- | --: | ---: | --: | --: | -----: | ----: | ----------: | ----: | ------: | -----: | -------: |
| /login                | anon  | desktop |   2 |   89 | 100 | 100 |  740.6 | 590.4 |         675 | 271.9 |       0 | 260860 |   612895 |
| /login                | anon  | mobile  |   2 | 99.5 | 100 | 100 |  422.3 | 422.3 |         437 |  90.5 |       0 | 260860 | 362062.5 |
| /dashboard            | c1    | desktop |   2 | 77.5 |  96 |  96 | 1510.8 | 453.1 |        1402 | 379.3 | 0.00399 | 356539 |   589113 |
| /dashboard            | c1    | mobile  |   2 |   93 | 100 |  96 | 1061.1 | 310.5 |         967 | 318.2 | 0.01766 | 356539 |   587489 |
| /service-requests     | c1    | desktop |   2 |   75 |  97 |  96 |   1307 | 452.6 |        1356 | 482.3 |       0 | 375007 | 533307.5 |
| /service-requests     | c1    | mobile  |   2 | 90.5 |  97 |  96 | 1116.7 | 412.4 |        1144 | 409.3 | 0.01387 | 375007 |   532490 |
| /settings             | c1    | desktop |   2 | 82.5 |  97 |  96 | 1182.1 | 435.8 |      1196.5 | 335.1 | 0.03899 | 347088 | 506541.5 |
| /settings             | c1    | mobile  |   2 | 96.5 |  96 |  96 |  923.2 | 365.8 |         970 | 189.9 | 0.06099 | 347088 | 503860.5 |
| /staff-workload       | h1    | desktop |   2 |   76 |  97 |  96 | 1212.8 | 356.4 |        1237 | 471.7 | 0.01038 | 387063 | 543486.5 |
| /staff-workload       | h1    | mobile  |   2 | 87.5 |  96 |  96 | 1361.7 | 415.5 |        1366 | 502.6 |  0.0412 | 387063 | 543282.5 |
| /request-inbox        | h1    | desktop |   2 | 71.5 |  97 |  96 | 1363.7 | 404.6 |      1439.5 | 595.3 |       0 | 361760 | 518810.5 |
| /request-inbox        | h1    | mobile  |   2 |   92 |  96 |  96 | 1138.5 | 425.1 |        1192 | 348.9 |       0 | 361760 | 517710.5 |
| /module/payroll/runs  | m2    | desktop |   2 |   82 |  97 | 100 | 1174.1 | 409.1 |        1201 | 337.5 |       0 | 407506 |   626956 |
| /module/payroll/runs  | m2    | mobile  |   2 |   94 |  96 | 100 |    984 | 332.8 |        1002 | 287.5 |       0 | 407506 | 625677.5 |
| /module               | s1    | desktop |   2 |   92 |  96 | 100 | 1021.4 | 462.1 |        1116 | 196.2 |       0 | 336787 |   484716 |
| /module               | s1    | mobile  |   2 |   96 |  96 | 100 |   1001 | 344.7 |        1018 | 233.1 |       0 | 336787 | 485928.5 |
| /module               | r1    | desktop |   2 |   92 |  96 | 100 | 1004.4 | 353.3 |        1067 |   200 |       0 | 336787 | 489062.5 |
| /module               | r1    | mobile  |   2 | 95.5 |  96 | 100 | 1027.2 | 421.4 |      1041.5 | 236.5 |       0 | 336787 |   490243 |
| /attendance/check-ins | s1    | desktop |   2 | 72.5 |  97 | 100 |   1600 | 455.8 |      1310.5 |   473 |       0 | 383612 |   538376 |
| /attendance/check-ins | s1    | mobile  |   2 |   92 |  96 | 100 | 1468.6 | 362.8 |      1275.5 | 356.7 |  0.0233 | 383612 |   538183 |

## Follow-up observations

Desktop Request Inbox had the highest median blocking time (595.3 ms) and lowest performance score (71.5). Desktop attendance had the longest median LCP (1600 ms). Mobile workload had 502.6 ms blocking. Unused JavaScript, render blocking and legacy JavaScript were flagged in all 40 samples. Payroll transferred 407,506 JS bytes. Investigate main-thread work and script cost before assigning causality.

The evidence lists every audit with non-null score below 0.9 under failed. Color contrast was flagged 34 times, label-content-name-mismatch 36 and errors-in-console 20. Console text was excluded to avoid sensitive data. These are triage signals. Manual accessibility verification and console diagnosis remain NOT RUN. No field Core Web Vitals or security verdict.
