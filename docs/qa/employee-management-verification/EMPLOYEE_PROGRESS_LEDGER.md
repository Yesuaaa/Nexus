# Progress ledger

[EMP-12 final handoff](EMPLOYEE_MANAGEMENT_FINAL_HANDOFF.md) replaces prior status, decision and verifier instructions. Use evidence/emp12/verify.cjs.txt for the current manifest.

**28 December 2026 · EMP-12** on `440-testsec-security-penetration-performance-and-reliability-phases` at `c241c9f7bef35b588a11efafa52f2d3df0936fb2`. HEAD and application sources match the prior verification. The only working tree entry on arrival was this untracked report directory. The owner approved decisions 01–10 in the EMP-12 assignment. They change the verification contract only. No implementation or governance changes were made.

**82 passed, seven failed, three partial and two blocked.** Six cases newly failed against approved requirements. One prior failure remains. The eight distinct findings below include two independently actionable defects in EMP-076. Neither retries nor measurements add defects. EMP-046, 068, 077 and 083 retain their prior passes.

| Unit                  | Stage  | PASS | FAIL | PARTIAL | BLOCKED | NOT RUN | DEFERRED | Total |
| --------------------- | ------ | ---: | ---: | ------: | ------: | ------: | -------: | ----: |
| Cases                 | Before |   79 |    1 |       5 |       2 |       0 |        7 |    94 |
| Cases                 | Final  |   82 |    7 |       3 |       2 |       0 |        0 |    94 |
| Assertion definitions | Before |  155 |    1 |       5 |       2 |       0 |        7 |   170 |
| Assertion definitions | Final  |  158 |    7 |       3 |       2 |       0 |        0 |   170 |
| Required variants     | Before |  343 |    1 |      11 |       6 |       0 |       10 |   371 |
| Required variants     | Final  |  351 |   10 |       4 |       6 |       0 |        0 |   371 |
| Assertion × variant   | Before |  788 |    1 |      11 |       6 |       0 |       10 |   816 |
| Assertion × variant   | Final  |  796 |   10 |       4 |       6 |       0 |        0 |   816 |

---

## Archived pre-EMP-12 report

All sections below describe the previous verification and preserve its original decisions and counts.

## Current verification

Both previously unrun cases completed. EMP-046 and EMP-077 also passed. Five partial, two blocked and seven deferred cases remain alongside the historical failure.

[Verification closure](EMPLOYEE_MANAGEMENT_VERIFICATION_CLOSURE.md) | [Case comparison](EMPLOYEE_OUTSTANDING_CASE_RECONCILIATION.md) | [Decisions](EMPLOYEE_PRODUCT_DECISION_REGISTER.md)

| Unit                  | Stage  | PASS | FAIL | PARTIAL | BLOCKED | NOT RUN | DEFERRED | Total |
| --------------------- | ------ | ---: | ---: | ------: | ------: | ------: | -------: | ----: |
| Cases                 | Before |   75 |    1 |       6 |       2 |       2 |        8 |    94 |
| Cases                 | After  |   79 |    1 |       5 |       2 |       0 |        7 |    94 |
| Assertion definitions | Before |  151 |    1 |       6 |       2 |       2 |        8 |   170 |
| Assertion definitions | After  |  155 |    1 |       5 |       2 |       0 |        7 |   170 |
| Required variants     | Before |  336 |    1 |      12 |       6 |       5 |       11 |   371 |
| Required variants     | After  |  343 |    1 |      11 |       6 |       0 |       10 |   371 |
| Assertion × variant   | Before |  781 |    1 |      12 |       6 |       5 |       11 |   816 |
| Assertion × variant   | After  |  788 |    1 |      11 |       6 |       0 |       10 |   816 |

## Original run record

The material below preserves the baseline. Earlier totals, outstanding work and verifier instructions apply only to that snapshot.

28 December 2026 · `440-testsec-security-penetration-performance-and-reliability-phases` at `c241c9f7bef35b588a11efafa52f2d3df0936fb2`

| Stage          | Result and evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Preflight      | Clean tree, pinned HEAD, baseline delta and tool identities in [provenance](evidence/provenance.txt). Archived tracked Docker inputs at HEAD. Rebuilt migrate, API and web targets and verified OCI revision. Web proxy targets loopback in shared network namespace.                                                                                                                                                                                                                                                                                                |
| EMP-01 and 02  | [Discovery](EMPLOYEE_DOMAIN_INVENTORY.md), [relationships](EMPLOYEE_WORKFLOW_AND_DEPENDENCY_MAP.md), [authorization](EMPLOYEE_AUTHORIZATION_MATRIX.md). Administrative reset governance unresolved.                                                                                                                                                                                                                                                                                                                                                                  |
| EMP-03         | [Register](EMPLOYEE_TEST_CASE_REGISTER.md) reconciled at case, assertion and variant levels.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| EMP-04         | [Results](EMPLOYEE_TEST_EXECUTION_RESULTS.md) preserve unsuccessful attempts, corrected fixtures and independent witnesses. One historical concurrency defect.                                                                                                                                                                                                                                                                                                                                                                                                       |
| EMP-05         | Disposable scripts/qa and scripts/sec01 copies used current revision, lock and image pins. No changes to tracked runners. [Adapter](evidence/adapt.cjs.txt) describes the employee reads and paired page samples. Readiness admitted, ten invalid scopes rejected. No scanner or business workload admission.                                                                                                                                                                                                                                                        |
| EMP-06         | [Coverage](EMPLOYEE_COVERAGE_AND_LIMITATIONS.md) includes native contention, health-only load, eight navigations and eleven dashboard queries.                                                                                                                                                                                                                                                                                                                                                                                                                       |
| EMP-07         | [Journeys](EMPLOYEE_END_TO_END_VERIFICATION.md) separate visible actions and API work. [Handoff](EMPLOYEE_MANAGEMENT_CONSOLIDATED_ACTION_ITEMS.md) retains decisions and gaps.                                                                                                                                                                                                                                                                                                                                                                                       |
| Teardown       | Native runner removed its labelled tmpfs containers. Stack logged owned resources absent. [Docker and port checks](evidence/teardown.txt) confirmed zero matching containers, networks, volumes and six listeners. Removed the three untagged QA images. [Fixture cleanup](evidence/build-cleanup.txt) and [final recheck](evidence/final-cleanup.txt) removed five owned test build folders and scratch workspace. Existing unrelated builds and original cache were preserved. The refreshed advisory snapshot is available for its recorded validity window only. |
| Handoff checks | See [quality gate exits](evidence/quality.txt). The manifest covers all delivered files except itself, with SHA-256 on LF bytes.                                                                                                                                                                                                                                                                                                                                                                                                                                     |

Evidence was normalized from PowerShell output to UTF-8 LF. Local repository prefixes, terminal escape sequences and selected browser credential-source lines were omitted. No synthetic bearer or live employee data is required for review. The manifest establishes local reproducibility of recorded bytes without a signing claim.
