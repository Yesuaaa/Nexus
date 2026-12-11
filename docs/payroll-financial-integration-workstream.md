# Payroll Phase 3 Stage 2 ? Essential Financial Integration

## Approved obligations

| Amount                                           | Source                                                                                           | Verified balance                                                       |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| Employee net pay                                 | Existing approved payroll item                                                                   | Existing verified salary settlements and reversals                     |
| SSS, PhilHealth and Pag-IBIG employee deductions | Statutory claims attached to components of the approved revision                                 | Verified remittances against one agency payable per approved revision  |
| Employer contribution expense                    | Employer allocation on the same statutory component, including employer-only EC where applicable | Included once in the agency payable and shown separately as an expense |
| BIR withholding                                  | Approved BIR withholding component and tax snapshot                                              | Verified remittances against one BIR payable per approved revision     |
| Government and third-party loan deductions       | Existing approved loan installment in the deduction ledger                                       | Existing verified remittance evidence and any released reservation cap |

The approval transaction writes the new statutory and BIR payables with an immutable link to the calculation. Database uniqueness permits one payable per calculation and agency. Monthly statutory claims can own both cutoff slots while their underlying component is counted once. A zero combined amount creates no payable. Employer expense is a separate amount on the payable and is never a separate cash outflow. This register is necessary because agency remittance can settle both employer and employee components, while the existing deduction ledger tracks an employee installment and the salary evidence that supports withholding.

Net pay and external loans retain their original approval and evidence models. The external loan forecast uses the approved or retained reservation, less verified remittance. Verified collection and remittance remain distinct. The existing ledger still requires collection evidence before a loan can be remitted. Company loan repayments are internal and excluded from the external cash forecast.

## Reconciliation, cash planning and reporting

- Payroll Reconciliation shows the approved payable, employee deductions, employer expense, verified remitted and outstanding amounts. Use **Open payroll remittances** to record an independently verified agency remittance or reverse an earlier full evidence event. Use **Open deduction collections** for external loans.
- Reconciliation reuses Payroll read and manage permissions and its existing page grants. The API rejects self-verification by the run preparer or calculation author for agency payables. The reviewer records the actual date, external transaction reference, supporting evidence, and verification reason. The audit history records both the original and any reversal. For salary and loan evidence, the previous reviewer workflow is preserved.
- The run transaction serializes partial remittance and reversal writes. A shared transaction-reference check runs under the same reference lock across salary settlements, deduction evidence and agency remittances. Each ledger retains its unique references and one-reversal-per-original constraint. Reversals append history and restore the outstanding balance. They do not modify the approved amount.
- Billing & Finance Cash Planning lists **Payroll remittance** as a separate unscheduled outflow type. Agency deadlines and lender due dates are not inferred. Remittances stay out of the dated projection until there is an approved scheduling workflow. Existing scheduled payroll rows continue to represent net pay only.
- Payroll Reports includes **Payroll Remittances** within the existing results table and CSV/XLSX export. Rows show the approved payable and expense split by agency or external lender. Existing summary reports retain net pay. The cut-off filter selects payroll periods, and the verified amount reflects evidence through the current Manila day.

## Numerical reconciliation

A payroll with PHP 27,400 as the SSS basis produces PHP 1,375 of employee deductions and PHP 2,780 of employer expense, for a single SSS payable of PHP 4,155. Recording PHP 3,000 of verified remittance leaves PHP 1,155 outstanding. A second concurrent PHP 3,000 attempt exceeds the remaining balance. A verified reversal of the original remittance restores the payable balance to PHP 4,155.

A PHP 300 external loan withholding stays outstanding for remittance until the existing ledger verifies the recipient payment. Verifying all PHP 300 clears that loan outflow. No separate employer expense is generated. The net salary payable is unchanged throughout these remittance events.

## Final Phase 3 QA register

The [Stage 3 remediation and retest](payroll-phase-three-stage-three-closure.md#targeted-remediation-and-retest) records the current gate status. The entries below preserve the Workstream 5 handoff evidence.

- **Native PostgreSQL migration rehearsal passed.** The isolated PostgreSQL 16.16 runner applied all 152 migrations, verified the agency obligation and remittance history triggers, and removed the fixture. The native application-level suite remains open for Employee Loans, statutory claims, withholding exemption limits, agency approval, duplicate-reference checks, partial settlements, and reversals.
- **Withholding limits remain in effect.** Explicit worker enrollment and verified inputs are required. Annex E fractional gaps, cumulative-average cases, mixed taxable MWE compensation, unsupported de minimis and prior usage scenarios, refunds, termination reconciliation, and unsupported date and pay-period cases stay in manual review. Employer contribution expense and BIR liability derive only from approved snapshots created by those workflows. [Workstream 4 details](payroll-withholding-tax-workstream.md)
- **Historical approvals are preserved.** This workstream creates new agency payables during approval. It contains no backfill for statutory or tax calculations already approved before rollout. Net pay and external-loan projections continue to read the existing evidence. An approved historical reconciliation process would be needed to add any missing earlier agency balances.
- **Separate payment and posting workflows are excluded.** The register records evidence and cash obligations. It does not initiate payments, perform automated government filing, or post a general ledger. Phase 4 remains outside this delivery.

## Verification results

- The focused API regression suite passed 59 tests with zero failures or skips on disposable PGlite. It included Billing Cash Planning, financial reporting, separate employer expense, partial remittances, concurrent attempts, cross-ledger duplicate references, reversals, access boundaries, and the earlier payroll workstreams.
- All four mocked Chromium Reconciliation tests passed, including agency remittance and reversal in the mobile layout. The production web build, TypeScript checks, scoped ESLint, and Git whitespace checks passed.
