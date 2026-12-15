# Converyn Payroll — Semi-Monthly Configuration Consistency Audit

## 1. Executive summary

**Verdict: Backend configuration limitation.** The QA screenshot shows the Compensation **Pay type** field. Its Monthly, Daily, and Hourly options correctly describe rate bases. Semi-monthly is available under Settings → Schedule → Add schedule and as a Runs filter. The confirmed backend limitation is in calculation: an employee can have a Monthly rate while the schedule is Semi-monthly, but the calculator cannot allocate that salary or fixed recurring components over the two cutoffs.

Source inspected at `48b7d06e` on `cj-recording`. Screenshots provide UI context. Live deployment, database contents, and test execution were outside this source audit.

## 2. Supported frequencies

| Surface                              | Supported values                                  | Evidence                                                                                                                            |
| ------------------------------------ | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Scheduled cadence                    | `MONTHLY`, `SEMI_MONTHLY`                         | `payroll-settings-page.tsx` → `ScheduleEditor`, API `payroll.schema.ts` → `validatePayrollConfiguration`, Prisma `PayrollFrequency` |
| Run filter and stored period cadence | Monthly and Semi-monthly, with an unfiltered view | `payroll-runs-page.tsx` → `PayrollRunsPage`, `payroll-runs.service.ts` → `listRuns`                                                 |
| Compensation rate basis              | `MONTHLY`, `DAILY`, `HOURLY`                      | `payroll-compensation-page.tsx` → `payTypes` and `CompensationPanel`, `payroll.schema.ts`, Prisma `PayrollPayType`                  |

Web filenames refer to `apps/web/src/features/payroll/` and API filenames refer to `apps/api/src/features/payroll/`, unless a different path is given.

## 3. Page comparison

- **Settings** shows current, future, and historical versions and offers an authorized schedule editor with an effective date and change reason. Readiness and preferences are separate tabs. See `pages/payroll-settings-page.tsx`, `ScheduleEditor`, and `api/payroll-api.ts`.
- **Compensation** edits employee rates and fixed components using effective dated versions. The Monthly rate in the screenshot expresses the salary per month. See `pages/payroll-compensation-page.tsx`, `CompensationPanel`, and `payroll.service.ts#createCompensationVersion`.
- **Runs** filters existing runs by frequency, generates periods for a year, and creates a draft from an unused stored period. See `pages/payroll-runs-page.tsx`, `components/payroll-runs/payroll-action-panel.tsx`, and `api/payroll-runs-api.ts`.

## 4. Frontend, API, and persistence consistency

`payroll.controller.ts` mounts settings reads at `GET /api/payroll/settings` and `GET /api/payroll/settings/history`, with writes at `POST /api/payroll/settings/versions`. The editor and validator agree on the frequency values and cutoff bounds. The API requires a frequency and defaults omitted currency to PHP. `getPayrollSettings` returns a null current schedule if no version is effective on the Manila date. `generatePeriods` requires a version intersecting the requested year. No implicit monthly cadence is supplied by these paths.

The services use Prisma directly through `apps/api/src/lib/db.ts`, with PostgreSQL and a runtime connection from `DATABASE_URL` or `DIRECT_URL`. `apps/api/prisma.config.ts` uses `DIRECT_URL` and guards schema mutation commands. See `apps/api/prisma/schema.prisma` and migrations `20261116131000_payroll_compensation_and_configuration` and `20261116132000_payroll_runs`. The database stores frequency, first cutoff, currency, effective dates, creator and reason in `PayrollConfiguration`. The SQL cutoff CHECK allows UNKNOWN for a semi-monthly NULL cutoff under PostgreSQL semantics. The API rejects it and the generator defends against it. This is a potential data integrity gap for out-of-band writes, with no malformed record established.

## 5. Settings limitations and observed save rejection

The first cutoff is configurable from 1 to 27 and the second is always month end. The screen has no policy for allocating compensation or setting expected pay dates per cutoff. The editor also does not derive its minimum date from generated periods. It starts at the later of today and the day after the latest schedule start. `payroll.service.ts#createPayrollConfiguration` rejects the requested date with HTTP 409 if any persisted period ends on or after that date, even a period with no run.

The supplied Settings screenshot shows this precise rejection for Dec 8, 2026. The backend checks before writing a version. `ScheduleEditor.save` emits its success toast and calls `onSaved` only after a successful API response. Its catch path sets inline error text and dismisses the confirmation. A missing success toast and unchanged schedule are expected for the rejected save. The screenshot establishes the inline error. It does not establish the latest generated end date or the exact UI sequence after dismissal. An eligible date has to be later than the last generated period end and satisfy the editor and version rules. The API accepts valid date-only values without the UI's explicit today floor, so backdating before any affected period remains a policy question.

## 6. Runs, generation, and duplicate prevention

`GET /api/payroll/periods/current` uses the effective saved schedule to compute today's candidate and look up its stored period. `GET /api/payroll/periods` lists persisted periods. `POST /api/payroll/periods` generates candidates for the selected year from all intersecting versions. `POST /api/payroll/runs` accepts a stored `periodId`. It has no frequency input and does not recheck the period against today's schedule. This preserves selection of an eligible historical period. `GET /api/payroll/runs` filters by the period's linked configuration frequency. See `payroll.controller.ts` and `payroll-runs.service.ts` → `currentPeriod`, `listPeriods`, `generatePeriods`, `createRun`, `listRuns`.

Generation checks adjacent candidates for overlapping dates, skips existing boundaries, and uses the database uniqueness of `PayrollPeriod(configurationId,startDate,endDate)` to handle duplicate inserts. The Settings writer and generator share a transaction lock namespace. Draft creation uses a per-period transaction lock and unique `PayrollRun.periodId`. The key on period boundaries is scoped to one configuration. Cross-configuration overlap prevention lives in the normal service workflow rather than that unique key.

## 7. Compensation compatibility

`EmployeeCompensation.payType` and `PayrollConfiguration.frequency` are separate fields and validators. `payroll.service.ts#createCompensationVersion` creates a new rate version with fixed `CompensationComponent` entries and closes the preceding version the day before the new start. `payroll-runs.service.ts#calculateRun` loads versions intersecting the stored period and passes them to `payroll-calculator.ts#calculatePayrollEmployee`.

| Compensation                    | Semi-monthly result                                                                                                                                                                                       |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Monthly base salary             | Confirmed limitation. `MONTHLY_SEMIMONTHLY_UNSUPPORTED` prevents automatic allocation. The supported monthly calculation path requires one covering version and a full monthly period.                    |
| Daily and hourly base rates     | Can calculate from eligible workdays or hours with effective rates inside each period, subject to attendance and version checks.                                                                          |
| Fixed allowances and deductions | Confirmed limitation for every rate basis. `FIXED_COMPONENT_ALLOCATION_UNSUPPORTED` marks these unresolved outside a full monthly period with one covering version.                                       |
| Effective dates                 | Daily and hourly calculations use coverage by work date. Partial months, monthly rate changes within a period, or mixed rate-basis cases do not gain a monthly proration rule merely by changing cadence. |

`payroll-runs.service.ts#transitionApproval` prevents submission or approval when the current revision contains review or blocked items. No underpayment or duplicate payment was observed.

## 8. Cutoff and expected payment scheduling

`payroll-periods.ts#generatePayrollPeriodCandidates` constructs inclusive date-only UTC boundaries. Monthly covers day 1 through the calendar month's last day. Semi-monthly covers day 1 through cutoff N and N+1 through month end. With N=15, February yields 1–15 and 16–28, or 16–29 in a leap year. April ends on day 30 and December on day 31. Both frequencies clip at version effective dates, so a transition can produce a shorter period. The generator's label describes the nominal segment and the stored start/end capture the clipped range.

Expected pay dates are separate, optional revision data. `components/payroll-runs/run-summary-tab.tsx` invokes `PATCH /api/payroll/runs/:runId/payment-schedule`. `updatePaymentSchedule` validates date, approved current PHP revision, outstanding balance, and optimistic version. It writes `PayrollPaymentSchedule` and a workforce audit entry. There is no schedule-derived expected payday, weekend shift, or holiday rule in period generation.

## 9. Historical record safety

- **Existing runs and periods.** `createPayrollConfiguration` rejects any effective date that would intersect or precede generated periods. On success it only inserts a schedule, closes the preceding version, and records an audit entry. The prior version's `effectiveTo` can change as intended. Run IDs, period boundaries, and old schedule frequency and cutoff are preserved through their `PayrollRun.periodId` and `PayrollPeriod.configurationId` links.
- **Approved revisions.** `calculateRun` stores revision and line data in `PayrollRunCalculation`, `PayrollRunItem`, and `PayrollRunItemComponent`, including the period configuration used by calculation. `transitionApproval` records a revision-linked `PayrollApprovalEvent` and `payroll-approved-snapshot.ts#approvedSnapshotWhere` identifies completed revisions with approval and items. Settings does not write to these records.
- **Published payslips and disbursements.** `payroll-documents.controller.ts` generates and publishes `PayrollPayslip` from revision items. `payroll-disbursements.controller.ts` uses approved item obligations and persists separate batch and item records. Settings does not recalculate, republish, reschedule, or rewrite these records.
- **Audit history.** The Settings transaction adds a `PAYROLL_CONFIGURATION` version audit through `auditVersion`. It does not modify existing audit or approval events. This evaluates normal application paths and does not establish deployed database permissions or immutability against direct SQL.

## 10. Authorization

| Role            | Source finding                                                                                                                                                                                                                                                                                                                   |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Admin           | `PAYROLL_READ` and `PAYROLL_MANAGE` with applicable page grants for scoped admins. Settings and compensation mutations require edit, and period generation and draft creation require Runs create. The payment scheduling route additionally checks the Admin role. Approval retains preparer and calculation author separation. |
| Superadmin      | Payroll management views are read-only. Mutation routes require `PAYROLL_MANAGE`, which is assigned to Admin.                                                                                                                                                                                                                    |
| Staff           | Self-service under `/api/staff/my-payroll` only, with own employee scope for requests and published payslips. The self-service router also admits Admin subject to employee resolution.                                                                                                                                          |
| Client (`USER`) | No payroll permission and excluded by the self-service role gate.                                                                                                                                                                                                                                                                |

See `apps/api/src/app.ts`, `apps/api/src/features/auth/auth.permissions.ts`, `finance-page-access.ts#payrollPageGrants`, `admin-page.middleware.ts#guardAdminPages`, `payroll.controller.ts`, and `payroll-documents.controller.ts` → `staffPayrollRouter` and `ownSlips`.

## 11. Root cause

The QA observation refers to the rate basis dropdown. Its options match the employee compensation model. The capability gap is downstream in `calculatePayrollEmployee`, which has no rule for assigning a monthly salary or fixed recurring amount to an individual semi-monthly period. The Settings screenshot separately shows a deliberate guard for previously generated periods.

## 12. Severity and impact

**High for teams that must run semi-monthly payroll with monthly base salaries or fixed recurring components.** Configuration and draft creation can succeed while the revision cannot progress to approval. The Compensation dropdown itself has no confirmed defect. The rejected Settings date is an expected protection. Its feedback and ability to select an eligible date are usability concerns.

## 13. Reuse-first recommendation

Keep the existing compensation rate basis and schedule cadence. If monthly salaries or fixed components must support semi-monthly payroll, use `PayrollConfiguration`, `PayrollPeriod`, `generatePayrollPeriodCandidates`, and the existing calculator and revision snapshot path. Use `ScheduleEditor`, the existing API clients, `PayrollActionPanel`, `useAsyncResource`, and date-only formatting for any necessary guidance about effective dates. Keep expected payment dates in the existing revision schedule flow.

## 14. Required changes, if any

The Compensation dropdown needs no new frequency option. Supporting QA's scenario requires an approved allocation policy for monthly salary, allowances, and deductions. Define rounding, clipped periods, rate changes, and how residual amounts reach the second cutoff before changing calculation behavior. Surface compatibility before generation or approval as appropriate. Review the minimum effective date feedback separately. No new schedule engine or data model is justified by this audit. Any persistence change would depend on whether the allocation policy needs to be configurable and captured with each revision.

## 15. Test recommendations

- Extend `apps/api/tests/features/payroll/periods.test.ts` for cutoff 27, ordinary and leap February, clipped transitions and year boundaries. Check repeated or concurrent generation and duplicate draft rejection in API integration coverage.
- Extend `apps/web/e2e-integrated/payroll/payroll-settings.pg040.spec.ts` with a Semi-monthly save and readback, a 409 with visible feedback when an existing period is affected, and a valid future transition. Check that Runs shows saved periods and the filter does not act as a creation control.
- Cover monthly salary, daily and hourly rates, fixed allowances and deductions, effective-date changes, and approval gating. If allocation is approved, assert totals across both cutoffs, cent rounding, and no double allocation.
- Verify before/after linked records for a successful future schedule and a rejected intersecting schedule. Include historical periods, runs, approved revisions, published payslips, payment schedules, disbursements, and audit history.
- Exercise Admin with and without specific page grants, read-only Superadmin, employee-scoped Staff, and denied Client. Keep checks in disposable test infrastructure.

Audit only. No tests, migrations, or database operations were run. Approval is required before proposing an implementation phase.
