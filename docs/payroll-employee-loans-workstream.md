# Payroll Phase 3 Stage 2 · Employee Loans

## Scope and reuse

The Compensation panel records company-issued loans, government-agency loans, and third-party loans against an employee. Each agreement records the lender, reference, documented agreement or official schedule, payroll authorization window, principal, stated interest, partial collection permission, and exact dated installments. The server checks that the installment amounts sum to the supplied principal and interest. It does not infer interest, fees, statutory rates, or an agency amortization schedule.

The calculator uses the contractual due date to select the saved payroll period and verifies employment and authorization. A monthly installment is applied on its recorded due date. Two explicitly dated installments represent an authorized split. Approved deductions and verified withholding remain different events. An approved unique installment reference links the exact revision component to the existing deduction ledger. Reconciliation uses the existing collection and reversal workflow. Government and third-party repayments can have separate recipient remittance evidence. Company repayments reduce the balance through verified withholding without an external remittance.

A lone installment can collect partially if authorized. Insufficient pay for competing voluntary deductions blocks the calculation. Stopping payroll repayment adds an immutable record and prevents collection of still-unapproved installments through payroll. Pending approvals that include stopped loan installments become stale. Approved revisions and previously verified events remain intact.

## API, UI, and storage

- `GET /api/payroll/compensation/:employeeId/loans` lists agreements, outstanding balances, installment history, and linked payroll evidence for a permitted payroll reader.
- `POST /api/payroll/compensation/:employeeId/loans` records an agreement and schedule under the existing Compensation edit grant.
- `POST /api/payroll/compensation/:employeeId/loans/:loanId/stop` stops future deductions with a recorded reason. The service scopes the loan to the employee in the URL.
- The Compensation Employee loans tab reuses the existing form and detail components. Reconciliation reuses the deduction review controls and suppresses remittance for company loans.
- `20261208060000_payroll_employee_loans` is additive. Agreements, schedules, and stops have append-only guards. A unique reference on the existing deduction ledger prevents an installment from being reserved twice. Deploy the migration with the compatible application only after the deployment process authorizes it.

## Schedule changes, payoff, and retries

- `POST /api/payroll/compensation/:employeeId/loans/:loanId/changes` records effective-dated amendments, confirmed lender payoff amounts, signed principal adjustments, and explicitly authorized retries. Each change stores supporting evidence, payroll authorization, reason, and actor. Additive replacement links preserve the original installments and approved revisions. Replacement installments follow the ordinary payroll calculation and approval transaction.
- Amendments conserve the scheduled balance. Principal adjustments reconcile the signed change to the replacement schedule. A payoff replaces the eligible balance with a single installment backed by contractual evidence or a lender statement. The quote cannot exceed the unreserved balance. Settlement requires the existing verified withholding workflow, and government or third-party remittance remains separate.
- Retries reuse the deduction ledger's unallocated-balance calculation and require one original past installment, documented authorization, and a replacement date. A reviewer can explicitly release an uncollected approved reservation after verifying that the original payroll will no longer withhold it. The original ledger collection cap then equals verified collection at release. Reversals restore outstanding debt within that cap. No installment retries automatically.

## Remaining limitations

- Payoff requires any remaining approved reservations to be reconciled first. The app records a planned payroll payoff and subsequent verified withholding. Recording an independently paid lender payoff outside payroll remains outside this workflow.
- The agreement and authorization references are entered by the reviewer. The application does not verify a lender or government portal or execute disbursements or remittances.
- No statutory contribution calculation is included.

## Verification

- The focused Employee Loans and Workstream 1 API suite passed 10 tests on disposable PostgreSQL-compatible PGlite fixtures. The final Employee Loans fixture also passed both focused tests on its own.
- The production build passed. Chromium passed all 35 Compensation tests and all four Reconciliation tests using mocked responses.
- The full starting-baseline API run used the corrected original loan fixture and reported 1,430 passed, 57 failed, and 9 skipped across 1,496 tests.
- The full candidate API run reported the same 1,430 passed, 57 failed, and 9 skipped. The failing test names matched the baseline, and the expanded Employee Loans integration passed. Workstream 2 QA remains open pending native PostgreSQL verification and a green full regression baseline.
- The native PostgreSQL test covers concurrent schedule changes, immutable history, principal adjustments, payoff limits, and resulting balances. The disposable PostgreSQL runner could not start because Docker was unavailable. The runner rejected an attempt without its expected disposable datasource.
