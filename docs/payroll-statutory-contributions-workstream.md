# Payroll Phase 3 Stage 2 ? Statutory contributions

## Supported 2026 tables

| Agency     | Basis and rate                                                                                                                                                                                                                                                                                                                                                 | Official evidence                                                                                                                                                                                                                                                                                                                  |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SSS        | Verified actual monthly remuneration maps to the official PHP 500 salary-credit brackets. Credits range from PHP 5,000 to PHP 35,000. The employee pays 5% and employer pays 10%. The first PHP 20,000 of credit goes to regular SS, with any remaining credit going to MPF. Employer-only EC is PHP 10 through PHP 14,500 MSC and PHP 30 from PHP 15,000 MSC. | [SSS Circular 2024-006](https://www.sss.gov.ph/wp-content/uploads/2024/12/2025-SSS-Contribution-Table-rev.pdf) and [current SSS guidance](https://www.sss.gov.ph/pay-contribution/)                                                                                                                                                |
| PhilHealth | Fixed monthly basic salary, excluding allowances and other extras. Apply a PHP 10,000 floor, PHP 100,000 ceiling and 5% premium. Round the combined premium once. When the rounded premium cannot be divided equally, the employer carries the centavo.                                                                                                        | [PhilHealth's 2026 confirmation through PIA](https://pia.gov.ph/news/philhealth-sets-5-premium-contribution-rate-for-2026/), [floor, ceiling and salary definition](https://www.philhealth.gov.ph/advisories/2025/PA2025-0002.pdf), [PhilHealth rounding guidance](https://www.philhealth.gov.ph/advisories/2018/adv2018-0030.pdf) |
| Pag-IBIG   | Verified fund salary is capped at PHP 10,000. Employee rate is 1% on fund salary of PHP 1,500 or less and 2% above it. The employer rate is 2%.                                                                                                                                                                                                                | [Pag-IBIG Circular 460, government-hosted copy](https://www.pagcor.ph/pagcor-bidding/pdf/2025/may/itb-CB25-05-035COR-4542.pdf#page=51) and [current Pag-IBIG index](https://www.pagibigfund.gov.ph/about_publication_circulars_memberservices.html)                                                                                |

The application version covers January through December 2026. This is the verified software coverage window. The source issuances have their own effective dates. A payroll month beyond the software coverage window requires a verified succeeding version.

## Configuration and payroll integration

- The existing Payroll Compensation permission boundary exposes GET and POST at `/api/payroll/compensation/:employeeId/statutory-bases`. Enter `month` as the first day of the contribution month, exact positive PHP strings `sss`, `philhealth`, and `pagibig`, an `evidenceReference`, and `confirmedStandardPrivateEmployee: true`. The payroll reviewer is responsible for verifying standard private-sector eligibility, each agency basis, and whether any parallel or manual collection already exists. The API writes a new immutable revision and management history event. An approved payroll covering the employee and month prevents adding or revising a basis for that month.
- The first verified basis activates the statutory calculation for that employee from that month. Enrolled employees require current verified bases. Legacy employees stay on their existing calculation path until explicitly enrolled. Existing compensation and payroll records are preserved. Rollout requires a reviewer-led enrollment inventory before relying on the engine for mandatory contributions.
- Eligibility requires one verified full-month employment interval, one stable monthly PHP compensation version, and a matching verified PhilHealth basic salary. The reviewed SSS actual remuneration and Pag-IBIG fund salary are independent inputs. Payroll does not substitute generic gross pay or assume an allowance is covered by all three agencies.
- Monthly payroll takes the full employee share once. A semi-monthly first cutoff takes half rounded down and the second takes the exact residual. The second cutoff requires approved ownership of the first cutoff and the same schedule, basis and statutory result. Monthly payroll books the employer component once. Semi-monthly payroll books it on the second cutoff. Only the employee amount reduces net pay. Run Details shows the employer amount separately as an expense and agency liability. Posting accounting journals and remittances are outside this workstream.
- The existing calculation component records the source, table version, bases, monthly shares, and cutoff allocation. The existing approval transaction and payroll lock revalidate those inputs. Submission creates no reservation. Approval creates one immutable employee-agency-month obligation with one claim per cutoff slot. Monthly approval occupies both slots. Database uniqueness and immutable triggers protect the record and claims. The obligation and cutoff claim models represent monthly agency ownership, which ordinary deduction and loan installments cannot express without changing their existing semantics.

## Numerical checks

| Scenario                               |     Employee |     Employer |
| -------------------------------------- | -----------: | -----------: |
| SSS remuneration PHP 5,249.99          |   PHP 250.00 |   PHP 510.00 |
| SSS remuneration PHP 5,250.00          |   PHP 275.00 |   PHP 560.00 |
| SSS remuneration PHP 26,500.00         | PHP 1,325.00 | PHP 2,680.00 |
| SSS remuneration PHP 50,000.00         | PHP 1,750.00 | PHP 3,530.00 |
| PhilHealth basic salary PHP 9,000.00   |   PHP 250.00 |   PHP 250.00 |
| PhilHealth basic salary PHP 10,000.20  |   PHP 250.00 |   PHP 250.01 |
| PhilHealth basic salary PHP 100,000.01 | PHP 2,500.00 | PHP 2,500.00 |
| Pag-IBIG fund salary PHP 1,500.00      |    PHP 15.00 |    PHP 30.00 |
| Pag-IBIG fund salary PHP 1,500.01      |    PHP 30.00 |    PHP 30.00 |
| Pag-IBIG fund salary PHP 27,400.00     |   PHP 200.00 |   PHP 200.00 |

For a synthetic employee with PHP 27,400 for each verified basis, the monthly employee withholding is PHP 2,260 and net pay is PHP 25,140 before other deductions. Full semi-monthly runs each withhold PHP 1,130 and each pay PHP 12,570. A PHP 600.01 employee obligation allocates PHP 300.00 and PHP 300.01 across the two cutoffs.

## Blocked scenarios and consolidated QA

The engine holds enrolled payroll for incomplete or shortened periods, schedule transitions, employment gaps and partial months, departures, mid-month compensation changes, daily or hourly pay, missing or unsupported table versions, and insufficient net pay. Special coverage categories, multiple employers, government employees, household workers, overseas and self-employed rules, subsidized shares, voluntary extras, arrears, and corrections to approved statutory months require separate review. Reviewers must ensure a covered month does not carry parallel statutory deductions entered manually.

Native PostgreSQL QA consolidates the outstanding [Employee Loans test](payroll-employee-loans-workstream.md) and the statutory concurrency, uniqueness and immutability checks. The repository's isolated PostgreSQL runner requires Docker, which is unavailable in this workspace. The focused API integration runs on disposable PGlite.

The focused API suite passed 53 tests with zero failures or skips. The suite covered the official-rate examples, full monthly and semi-monthly payroll, stale approval rejection, concurrent approval, duplicate claims, immutable history, supported-year checks, authorization, TLS rejection, and the earlier deductions and Employee Loans workflows. API and web TypeScript checks, the production web build, scoped ESLint, and the Git whitespace check passed.

The mocked Chromium approval test passed and verified that the reviewer sees the employer expense separately from the employee deduction.

Withholding tax remains outside this workstream.
