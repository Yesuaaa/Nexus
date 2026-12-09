# Phase 5.3.2.1 Vendor Bills architecture audit

## Executive summary

**Verdict — feasible and ready for design approval.** Add Vendor Bills within **Billing & Finance → Reports → Expenses → Bills**. An open bill represents a supplier obligation. A verified payment reduces that obligation and contributes to expenses through exactly one linked Expense record. Cash Planning uses the outstanding bill balance. Expenses Overview, Expense Records, General Finance Overview, and Project Financial Performance use the recognized expenditure on its payment date.

The first release can support a small supplier lookup within the Bills form, one currency, and one expense per applied payment. A dedicated payment record is needed to retain verification, prohibit double allocation, handle retries, and support auditable corrections.

## Phase 5.3.1 checkpoint

The payroll scheduling implementation, migration, tests, and verification report are checkpointed in `333c6349` on `cj-recording`. The existing **Projects** sidebar changes were left unstaged and out of the commit. Review of the migration confirmed that it adds a schedule table and audit action without backfilling payroll rows. The earlier disposable PostgreSQL checks preserved payroll snapshots, published payslips, disbursements, and pre-existing audit history. The live payroll settlement feed remains unavailable. Synthetic verified evidence exercised the shared balance calculation, and simulator outcomes were excluded from actual settlements. [Payroll scheduling implementation report](billing-payroll-payment-scheduling-phase-5-3-1.md)

This phase verified the existing migration ledger on local `nexus_dev`. Migration `20261207010000_payroll_payment_schedule` was already applied. The earlier local browser smoke test used an unscheduled approved revision and only changed its schedule. Cash Planning moved ₱995,200.00 from December 9 to December 16 and returned both dates to zero after clearing. Read-only verification found run `PR-2026-00006` at ₱995,200.00 approved net, schedule version 3 with a null date, and three audit events. The prior disposable test used synthetic payroll records. No duplicate migration or smoke writes were needed. No checkpoint blockers remain.

## Existing expense and supplier architecture

| Area                               | Verified behavior and implications                                                                                                                                                                                                                                                                                 |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Expense Records                    | Records a positive PHP amount, expense date, description, category text, optional project, free-text vendor, reference and note, creator and version. It has no due date, settlement state, structured supplier link, or payment relationship.                                                                     |
| Creation, editing and deletion     | Creation uses the actor-scoped UUID and normalized payload hash in `ExpenseCreationReceipt`. The expense, optional receipt and audit event commit together. Edits lock the expense and check its version. Deletion removes the expense and cascades to its receipt. These are independent record operations today. |
| Receipts and payment evidence      | An expense accepts one inline PDF, PNG or JPEG attachment. The validator checks the upload descriptor and bytes. A receipt or free-text reference is supporting evidence. The system records no supplier payment verification decision.                                                                            |
| Categories and project tags        | Categories are text and existing report facets come from recorded rows. The optional project FK provides attribution. Available project search and permission guards are reusable.                                                                                                                                 |
| Payment methods                    | Billing Settings configures labels used by manual client collections. Expense records have no payment method field. A label may be snapshotted on a vendor payment if useful. Client allocation records and collection methods carry no supplier settlement authority.                                             |
| Expenses Overview, reports and CSV | The billing dashboard reads expense rows by expense date, category and project and exports via the shared CSV serializer. Expense Records uses its own paginated list and totals. Each persisted eligible row contributes its amount.                                                                              |
| Finance Overview                   | Aggregates recorded expenses and computes Net Collections as Total Collected minus Total Expenses.                                                                                                                                                                                                                 |
| Project Financial Performance      | Reads Expense rows in the selected expense-date period and attributes by existing project link. Tags establish association only.                                                                                                                                                                                   |
| Cash Planning                      | Projects invoice due-date inflows and scheduled payroll outflows. Its source data has no vendor obligations or expense due-date projection. Overdue and unscheduled amounts sit outside dated projections.                                                                                                         |
| Vendor and supplier directory      | The audited schema and app sources contain a free-text Expense vendor field and client/request contact data. No supplier directory, supplier invoice, procurement workflow, purchase order, recurring expense, or payables record was found. Recurring invoices and invoice payments concern client receivables.   |

Existing Expense rows remain valid. Historical vendor text, expense date, receipt bytes, and client invoice terms cannot establish an outstanding supplier obligation or a vendor invoice identity.

Source references: [Prisma schema](../../apps/api/prisma/schema.prisma), [Expense service](../../apps/api/src/features/billing/billing-expenses.ts), [Billing dashboard](../../apps/api/src/features/billing/billing-dashboard.ts), [Finance Overview](../../apps/api/src/features/billing/billing-overview.ts), [Cash Planning](../../apps/api/src/features/billing/billing-cash-planning.ts), and [Project Financial Performance](../../apps/api/src/features/billing/billing-project-financial.ts).

## Proposed lifecycle

Persist **Draft**, **Open**, and **Voided**. Derive **Partially paid** and **Paid** from applied payments against an open bill. Derive **Overdue** separately when a confirmed bill has a positive balance and a due date earlier than the Manila observation day. An open bill can be overdue and partially paid at the same time.

| Operation                | Proposed rule                                                                                                                                                                                                                                                                                                 |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Create and edit draft    | Validate supplier, invoice reference, amounts, dates, and project. Drafts may be incomplete. Version-check edits.                                                                                                                                                                                             |
| Confirm obligation       | Require a supplier, a normalized external reference and a positive PHP amount. Capture the display name, reference, category, amount and project at confirmation. A confirmed bill may have an unknown due date if the business approves that policy.                                                         |
| Amend after confirmation | Allow an authorized due-date correction with a reason and before/after audit. Keep confirmed supplier identity, amount and core document identifiers fixed. Correct project or category only while no payment has been applied, through an audited update. After payment, use the correction procedure.       |
| Record payment           | Require attested completed payment with effective date, amount, reference or approved evidence, and verified actor. Apply against the locked outstanding balance. Reject future settlement dates, unsupported currency, ineligible bills, and overpayment.                                                    |
| Void                     | Require a reason. Allow void only when there are no effective payments. Preserve bill and audit history.                                                                                                                                                                                                      |
| Correct a payment        | Retain the original payment and its Expense. Record a separate audit-backed void/correction decision with reason, actor and time, and exclude the voided pair from current totals. If money actually moved, use a separate approved refund or recovery workflow. Re-enter a corrected record using a new key. |

For the initial release, correction means an erroneous or duplicate record. An actual transfer return has different financial meaning. A correction to a past payment deliberately revises the affected report period. Finance must approve this behavior and its historical reporting requirements before implementation. If reports must reproduce what was known on a prior date, require correction-effective timestamps and an explicit as-of policy before allowing corrections.

## Proposed schema and relationships

This is a design outline. The audit added no schema or migration.

| Model                    | Minimum fields and purpose                                                                                                                                                                                                                                                                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Vendor`                 | Stable ID, display name, normalized lookup key and active flag, plus creator/timestamps. Provides supplier identity for searching and duplicate detection. Never infer identity by backfilling Expense vendor strings. Keep archived vendors available to historical bills. The Bills form can select or add a supplier.                          |
| `VendorBill`             | Stable ID and unique human-readable bill reference. Restrictive vendor FK plus supplier display snapshot. External invoice reference and normalized duplicate key scoped to the vendor. Description, category, bill date, optional due date, total, PHP, optional restrictive project FK, state, version and confirmation/void/creation metadata. |
| `VendorBillDocument`     | Bill FK, filename, MIME type and validated private bytes. Allow one supplier invoice document initially. Retain it independently of the receipt for a completed payment.                                                                                                                                                                          |
| `VendorBillPayment`      | Bill FK, unique restrictive Expense FK, actual payment date, amount/currency, external payment reference or evidence, verifying actor and time, idempotency key or claim reference, and correction metadata. A payment applies to one bill. Its Expense contributes to the existing expense reporting paths.                                      |
| Payment command identity | Use an actor-scoped UUID and normalized payload fingerprint. Extend the existing durable claim pattern to distinguish a vendor payment command and retain its resulting payment and expense IDs. A result remains identifiable after correction.                                                                                                  |

Use `NUMERIC(12,2)` and positive-amount checks in PostgreSQL to match Expense. Enforce PHP in the first release. Validate strict calendar days and use Manila date boundaries. Provide unique internal bill references via a database-backed allocator and a unique vendor-plus-normalized-invoice key. Confirm invoice-reference normalization with Finance. Preserve display text and meaningful leading zeros. If approved, a void-and-replace path should explicitly link the replacement and release the duplicate guard only through that path. Protect active records from ambiguous duplicates during concurrent confirmation.

Apply foreign keys to all source relationships. Use DB uniqueness for one payment per Expense, one command claim per actor/key, and one invoice identity per vendor under the approved duplicate policy. Index state/due date and payment by bill/date. Derive paid and outstanding from eligible payment records. Store no cached paid or outstanding balances.

## Payment and expense strategy

**Recommended default:** create the linked Expense atomically when a verified payment is recorded. Record the actual paid amount on the payment date and copy the confirmed project and category. In the same transaction, persist the payment, its linked Expense, receipt, command result, and distinct payment and expense audit events. Reuse the existing Expense validation and transactional write logic by extracting a transaction-aware entry point. The current standalone Expense endpoint opens its own transaction and cannot provide this atomicity by being called from a separate request.

A free-text Expense receipt or vendor reference is insufficient to infer a bill payment. Defer adoption of pre-existing Expense records in the first release. If approved later, allow explicit one-to-one linking only after comparing supplier identity, currency, amount, payment date, project and evidence. A previously counted Expense would reduce the bill balance without creating another Expense. A single payment covering several bills needs allocation rules and is outside the first release.

For bill-linked Expenses, prevent generic edit and delete from changing payment-derived amount, date, attribution, or evidence. Use a controlled correction transaction and a single shared report eligibility rule that excludes a voided payment-linked Expense while retaining its original row and audit history. Apply that rule everywhere Expense data is summed, listed or exported, including assistant reads that consume these endpoints. If this rule and historical correction semantics are not approved, defer corrections and release approval for irreversible payment entry separately.

The bill lock serializes payment and correction commands. Read eligible payments again under the lock before comparing payment amount against the balance. Exact retries return the original payment and expense IDs. Changed payloads under the same key return 409. Different commands still obey the balance cap and trusted external payment-reference uniqueness rules. Conflicting snapshots or ineligible existing expense links require operator review.

## Reporting and projection

| Surface                                 | When the bill affects it                                                                                                                                                                   |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Bills                                   | Drafts appear for preparation. Confirmation adds an obligation. Each verified applied payment reduces the outstanding balance.                                                             |
| Expenses Overview, Records, expense CSV | A completed payment contributes its linked Expense once, using the paid date. A recorded-payment correction changes eligibility consistently across list, totals, and exports.             |
| Finance Overview                        | Includes eligible linked Expenses in existing expense totals. **Net Collections = Total Collected − Total Expenses**.                                                                      |
| Cash Planning                           | Includes only positive confirmed balances. Subtract scheduled vendor outflows from the existing projected net movement alongside scheduled payroll.                                        |
| Project Financial Performance           | A paid portion contributes its project-tagged Expense on its payment date. Unpaid amounts stay outside expense totals. If the bill is unallocated, its linked Expense remains unallocated. |

**Outstanding vendor obligation = confirmed bill amount − effective verified applied payments.** In Cash Planning, a confirmed unpaid or partially paid bill due within the inclusive planning window appears as a vendor outflow. A past-due bill goes to a separate overdue vendor balance. If unknown due dates are allowed, use an unscheduled vendor bucket. A fully paid or voided bill contributes no future outflow. An overdue obligation never moves forward automatically. For date-only comparisons use Manila calendar days and include due-today only when it falls within the projection window.

Reuse the Cash Planning activity rows, sorting, pagination, and chart bucketing with a new vendor-bill source. A single vendor balance reader should drive Bills totals, bill detail, and Cash Planning. Use typed amounts from the reader rather than parsing display cells. A project link may be displayed where permissions allow, but each obligation contributes to Cash Planning once. Keep project tags described as association. Direct-cost verification and profitability remain outside scope.

## Navigation and authorization

Use **Billing & Finance → Reports → Expenses → Bills**. The collapsed flyout should use **Vendor Bills** as the contextual name through its shared sidebar configuration. Preserve Overview and Records and align the route with the future Phase 5.6 group structure. A single searchable, filterable, paginated Bills page and its detail panel can cover draft creation, confirmation, evidence, payment recording and history. Supplier selection and entry belong in the form.

Use the existing Billing read/manage capabilities as a base and introduce an explicit page grant such as `billing-vendor-bills`. Give the Bills route and API independent checks. Default to no new grant for accounts that have only reports or expense access. Use existing report permissions on aggregate Cash Planning, with Bills authorization required for drill-through and supporting documents.

| Identity                    | Proposed access                                                                                                                                                                |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Explicitly authorized Admin | Read Bills and documents; create or edit only with the respective grants and Billing management permission. Payment, correction, and void use explicit mutation authorization. |
| Authorized Superadmin       | Read-only Bills and history under current Billing role separation.                                                                                                             |
| Report-only Admin           | View allowed report totals; no detailed Bills access, upload, or mutation.                                                                                                     |
| Staff and client            | Denied.                                                                                                                                                                        |
| Unauthenticated             | Authentication required.                                                                                                                                                       |

Record creation, confirmation, edits, due date and attribution changes, payments, corrections and voids in the existing service-operation audit infrastructure. Use stable IDs, safe changes and a correlation/request ID. Before/after financial and date values may be logged. Do not log raw receipt bytes, bank credentials, or sensitive attachment contents. Persist audit writes in the same transaction as the state transition.

## Scenario assessment

Assumes a confirmed due date inside the planning window and no other records.

| Scenario                                               | Outstanding |    Completed expenditure | Expected future outflow |
| ------------------------------------------------------ | ----------: | -----------------------: | ----------------------: |
| A. Unpaid ₱25,000 bill                                 |     ₱25,000 |                       ₱0 |                 ₱25,000 |
| B. One verified ₱10,000 payment                        |     ₱15,000 |                  ₱10,000 |                 ₱15,000 |
| C. Full ₱25,000 settlement                             |          ₱0 |                  ₱25,000 |                      ₱0 |
| D. Retry scenario B after a lost response              |     ₱15,000 |                  ₱10,000 |                 ₱15,000 |
| E. Project-linked bill with a verified ₱10,000 payment |     ₱15,000 | ₱10,000 for that project |                 ₱15,000 |

These are design reconciliations. Scenario D requires one payment, one Expense, and one of each creation audit event after replay. Scenario E requires zero project expenses before payment. Creating an Expense for the full bill at confirmation would put ₱25,000 into expenditure before any transfer and would cause double counting on partial payments. Linking a receipt or a pre-existing Expense without verifying ownership can create the same discrepancy.

## Reuse matrix

| Existing implementation                                                                   | Proposed reuse                                                                                  | Required modification                                             | New implementation and reason                                                    |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Expense and project FK                                                                    | Keep Expense as reporting source and retain project attribution                                 | Extract a transaction-aware expense write and protect linked rows | Bill/payment ownership and lifecycle identify the obligations separately         |
| Expense creation receipt and input normalization                                          | Durable claim, payload fingerprint and replay                                                   | Include operation identity and results for bill-payment commands  | Verified payment record establishes what reduced the payable                     |
| Expense upload and workflow file validation                                               | Validate PDF and images and use private download patterns                                       | Apply Bills permissions to attachments and keep receipt separate  | Store supplier invoice evidence before an Expense exists                         |
| Client payment and payroll settlement patterns                                            | Use decimal arithmetic, linked evidence, observation-date filtering and stale-write conventions | Apply these patterns to vendor obligations                        | Supplier payment attestation is independent of client collections and simulators |
| `lockRows`, Prisma transactions and service-operation logs                                | Serialize bill writes and preserve atomic audit history                                         | Add the bill table to the lock allowlist and add audit events     | Bill-side concurrency checks protect the outstanding cap                         |
| Finance dashboards, CSV helper and project report                                         | Keep existing recorded-expense reports and safe export                                          | Share linked-expense eligibility and extend Cash Planning         | Typed outstanding vendor balances supply dated and undated payables              |
| Billing sidebar, page header, responsive tables, filters, pagination and sortable headers | Reuse management table layout, badges and standard states                                       | Add Expenses → Bills and permission routing                       | One Bills page and bill detail panel cover the workflow                          |
| Side panels, document input, date picker, money input and confirmation                    | Reuse forms, theme tokens and accessibility conventions                                         | Add bill fields and authorized actions                            | Inline vendor lookup and evidence actions serve the new data                     |
| Disposable PostgreSQL, isolated API fixtures and Playwright                               | Reuse migration, concurrency, permissions and responsive test infrastructure                    | Add bill and payment scenarios with reconciliation fixtures       | Tests establish single-recognition, projection and retry invariants              |

## Migration, decisions, and next phase

After approval, use additive migrations for vendor identities, bills, private attachments, verified payments, command claims and audit classification. Existing expenses and reports should reconcile before and after migration. Backfilling suppliers or treating existing expenses as payable would require a separate explicit exercise. Deploy schema before the new API, verify migration history and baseline totals on clean and populated disposable PostgreSQL, then ship the matching web routes and permissions. Validate database uniqueness and simultaneous payment/void/confirmation races before moving beyond disposable QA.

Decisions required before Phase 5.3.2.2:

1. Approve manual payment attestation and define the minimum evidence and any separation of duties.
2. Approve allowing unknown due dates and define who may confirm those bills.
3. Agree on normalized invoice references, vendor identity collisions, and the policy for vendors without invoice numbers.
4. Approve payment correction behavior for already reported periods and decide whether historical as-of views are required.
5. Confirm PHP-only scope and a single bill and expense per payment for the first release.

Recommended Phase 5.3.2.2 scope is the additive schema, Bills page and permission gates, draft/confirm/void, versioned and idempotent payment recording, explicitly approved correction handling, and Cash Planning/Expense/Project reconciliation. Keep supplier management within Bills. Defer purchasing, split allocations, vendor payouts, recurring bills, ledger accounting, bank reconciliation, and profitability.

**Architecture readiness:** feasible with the above policy decisions. This audit made no Vendor Bills code or database changes. Only the authorized payroll checkpoint was committed. The Vendor Bills design requires explicit approval before implementation.
