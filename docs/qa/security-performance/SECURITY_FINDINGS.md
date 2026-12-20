# Security verification register · 38c70b00

20 December 2026. No confirmed security defect or evidence-backed suspected vulnerability was established by these limited checks. No finding IDs, severities, CVSS scores, false positives or remediation claims assigned. A clean result in one check cannot clear other scopes.

- [SEC-02](SEC02_EXECUTION.md) recorded three expected middleware registrations. Semgrep's generic finding count represents positive assertions here.
- [SEC-03](SEC03_EXECUTION.md) recorded an inventory only. Known vulnerability status is undetermined.
- [SEC-04](SEC04_EXECUTION.md) reviewed tracked environment filenames and two templates. Other content and historical secret status are undetermined.
- [SEC-01](SEC01_FULL_STACK_READINESS_REPORT.md) observed correct synthetic decisions for one workload read pair. The first lab startup failed due to missing Prisma migration records. The later Prisma runs resolved the lab setup issue. No production fix was made.

PG-028 remains OPEN under the original incident record. No datasource contact or inference about historical effects. Cross-process port isolation and complete provider observation remain lab acceptance gaps. No application defect classification follows from either.

For future confirmed findings record ID, module, source revision and lines, classification, CWE, OWASP mapping, severity rationale and applicable CVSS v4 vector, redacted verification evidence, impact, remediation and regression expectations. Keep alerts, hypotheses, false positives and confirmations separate.

## 65046bcc · disposition update

| ID          | Disposition        | Evidence and confidence                                                                                            |
| ----------- | ------------------ | ------------------------------------------------------------------------------------------------------------------ |
| QA-65046-01 | NOT VERIFIED       | Payroll staged-release behavior. High confidence in the reproduced fixture failure. No security severity assigned. |
| PG-028      | HISTORICAL FINDING | Existing external datasource incident, OPEN. Retain original record and owner review. No new external contact.     |

### QA-65046-01 · incomplete staged payroll fixture

The PGlite setup at apps/api/tests/features/health/schema-readiness.test.ts:208–223 excludes the staged set at apps/api/src/features/health/payroll-schema-release.ts:3–20. That excludes 20261210120000_payroll_employee_destinations/migration.sql:1, which creates PayrollEmployeeDestination. The later 20261211210000_payroll_destination_context/migration.sql:1 remains in the fixture and starts by altering the absent table. Both migration paths are relative to apps/api/prisma/migrations.

The [test record](SEC02_EXECUTION.md) reproduced the missing relation before the intended traffic assertions. All 197 migrations completed on each fresh native DB. No deployed failure, vulnerability, CWE, OWASP classification or CVSS inference is supported. Review staged migration dependencies with the release owner. Add a fixture consistency assertion and rerun both staged and complete histories after owner review. No code or migration fix applied.

No new confirmed vulnerability, confirmed security control failure, affected dependency, false positive or scored security alert was established. Broader assessment remains unverified. Keep the original PG-028 ID.

## 3b197ed4 · coverage gaps

| ID        | Classification | Unassessed scope                                      |
| --------- | -------------- | ----------------------------------------------------- |
| GAP-02-01 | Coverage gap   | Application vulnerability discovery and manual triage |
| GAP-03-01 | Coverage gap   | Package, OS, container and deployment advisories      |
| GAP-04-01 | Coverage gap   | Current and historical credential exposure            |

These are execution gaps. No severity, CWE, OWASP classification or CVSS score applies. Security findings and false positives are NOT ASSESSED for this request. QA-65046-01 remains a reproduced fixture failure with payroll assertions NOT VERIFIED. PG-028 remains OPEN under the existing historical record.

## 20 December 2026 · QA-94760-01 · OPEN · functional regression

HEAD 9476091c. Leave overtime review denial text FAIL on the initial API run and two isolated repeats. [Expected and actual](SEC07_AUTHORIZATION_BUSINESS_LOGIC_VERIFICATION.md) · [Filtered records](regression-9476091c.json). The 409 denial held. No unauthorized approval was shown. Review error precedence and isolate each review actor before deciding whether fixture or behavior should change. See apps/api/src/features/attendance/attendance.management.ts lines 1828–1849 and overlap check near 402. No CWE or CVSS assigned. QA-65046-01 stays NOT VERIFIED and PG-028 remains OPEN. The Settings password-change contract passed. No confirmed security control regression in this subset.

## 3d338351 · closure review

QA-94760-01 is reconciled as an outdated expectation with an inconsistent approval setup against the implemented workflow. [Details and conflicting guide](QA-94760-01_RECONCILIATION.md). Preserve all three historical failures. Native notification 500 was a lab policy issue. No new confirmed application defect or security impact established. PG-028 remains OPEN. QA-65046-01 remains a reproduced staged fixture failure with intended payroll assertions NOT VERIFIED. Independent calculated-period reads cannot close it.
