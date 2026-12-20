# Independent verification program

SEC-01 IN PROGRESS. Historical suites are read-only. [Lab](QA_LAB_SETUP.md) · [architecture](ARCHITECTURE_AND_THREAT_MODEL.md) · [controls](SECURITY_COVERAGE_MATRIX.md) · [performance](PERFORMANCE_TEST_PLAN.md) · [tools](TOOL_INVENTORY.md) · [ledger](PROGRESS_LEDGER.md).

## Common gate for every row

Require recorded authorization for the phase, immutable revision, clean input inventory and local evidence directory. Runtime work additionally requires verified application lab and synthetic actors. No external targets, inherited credentials, provider delivery, live migrations, uncontrolled automation or production changes. Stop on identity drift, unexpected network or sensitive output, unexplained state change, missing telemetry or budget breach. Preserve sanitized observations and verify cleanup even on failure.

Record phase-case-variant ID, UTC, revision, actor alias, fixture version, tool/image digest, command without credentials, expected versus observed assertion, exit, duration, resource IDs, evidence SHA-256 and disposition. Allowlist aggregate fields. Exclude raw traces, headers, bodies, SQL literals, credentials, private URLs and customer data. Require independent review, teardown proof and explicit PASS, FAIL, PARTIAL, BLOCKED or NOT RUN for each assertion. A phase closes only with its row criterion and all mandatory assertions resolved. Contract gaps remain blocked. Findings are recorded separately with no remediation here.

| Phase   | Prerequisite and case                                                                        | Assertion and evidence required for closure                                       | Additional exclusion or stop                                           |
| ------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| SEC-01  | Source inventory and local engine. Verify DB, builds, integration isolation and readiness    | Match owner, cluster, network, revision, health and cleanup inventories           | No scans, stop at missing provenance                                   |
| SEC-02  | Approved offline rules. Review S1–S8 control implementation                                  | Record rule coverage, paths and human dispositions for all applicable results     | No cloud rules or fixes, stop on skipped required source               |
| SEC-03  | Frozen lock, image digests and dated advisory DB. Inventory packages and image layers        | Reconcile direct and transitive versions, triage advisories and config exceptions | No registry submissions, stale DB blocks clearance                     |
| SEC-04  | Authorized local snapshot. Check accidental credential inclusion                             | Redacted counts by rule and file, owner disposition for each match                | No credential validation or unapproved history, stop on raw disclosure |
| SEC-05  | Approved passive scope. Observe approved synthetic navigation S1/S8                          | Reconcile expected status and header policy with sanitized observation counts     | No crawling or active requests, stop on redirect                       |
| SEC-06  | Separate written scope and independent reviewer. Assess authenticated session controls S1–S3 | Review controlled session lifecycle assertions and denial evidence per actor      | No active procedure enabled here, stop on scope ambiguity              |
| SEC-07  | Approved role fixtures and state contracts. Check S2–S7 decisions                            | Compare authorized result, denial, database and audit deltas for each pair        | No real transfers or account changes, stop on unexpected commit        |
| PERF-01 | Pinned Chromium and built web. P1                                                            | Three comparable runs per cache state and report distributions                    | No external assets, stop on missing render                             |
| PERF-02 | Stable P1 and API fixture. P2                                                                | Reconcile request counts, latency, status and resource samples                    | No mutations, stop on any smoke error                                  |
| PERF-03 | Separate budget approval and P2. P3                                                          | Capture each authorized profile and return to baseline                            | No uncapped load, stop on saturation                                   |
| PERF-04 | Native fixture and stats. P4                                                                 | Prove committed invariants with independent readback and wait metrics             | No hosted SQL or PGlite timing claims, stop on lock timeout            |
| REL-01  | Approved disposable recovery fixture. R1                                                     | Correlate readiness, recovery time and reconciled state                           | No host failure injection, stop on data loss                           |
| FINAL   | Reviewed results for every row. Reconcile coverage and residual risk                         | Signed disposition index, evidence hashes and empty owned inventory               | No inferred passes, unresolved mandatory evidence blocks sign-off      |

## Continuation decision at 4ce0bdb

[Full-stack readiness](SEC01_FULL_STACK_READINESS_REPORT.md) controls admission. The offline cache comparison failed. Block all application and observer starts. Database-only results remain scoped to the prior run. SEC-02 requires approved Semgrep rules and provenance, SEC-03 requires frozen advisory data, SEC-04 requires independent Gitleaks verification and SEC-05 requires approved passive tooling. A manual review using Burp requires installer and license review before SEC-06. PERF-01 needs a pinned browser and Lighthouse. Before PERF-02 require verified k6 and resource telemetry. Require approved Prometheus and Grafana or independently validated equivalent metrics before PERF-03 and REL-01. No phase transition authorized.

## Owner-approved schedule revision · 20 December 2026

This supersedes the earlier demand for SEC-01 sign-off before independent local work. SEC-02 through SEC-04 may separately record bounded defensive verification when their own source, tool and handling prerequisites hold. All three have partial [execution records](SECURITY_FINDINGS.md). No runtime permission follows. Burp Community may wait for SEC-06. Prometheus and Grafana images are provisioned but dashboards and collection must be verified before their dependent performance and recovery work. No optional tool blocks the current application check.

SEC-01 remains IN PROGRESS. The new gate permits only synthetic readiness. Require independently enforced observer port restrictions and integration evidence before dynamic admission. Proposed SEC-05 scope is passive review of sanitized, approved synthetic traffic for response headers, caching and content types. No scanner target configuration, crawling, active testing, increased load or remediation approved by this result.

## 65046bcc · independent status gates

Separate infrastructure readiness, fixture readiness and scanner admission. A successful browser run cannot grant scan permission. SEC-01 now has isolated browser evidence and client request list fixtures. Direct object workflows, hourly maintenance effects and scanner admission remain unverified. Keep SEC-01 IN PROGRESS. SEC-02 through SEC-04 retain their previous partial scope. SEC-05 is [not started](SEC05_PASSIVE_SECURITY_ASSESSMENT.md). No later activity inherits a pass.

Record dispositions as CONFIRMED VULNERABILITY, CONFIRMED SECURITY CONTROL FAILURE, AFFECTED DEPENDENCY, POTENTIAL VULNERABILITY, FALSE POSITIVE, SECURITY HARDENING OPPORTUNITY, NOT VERIFIED or HISTORICAL FINDING. Do not score a setup failure as a security defect.
