import { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { manilaCalendarDay } from "../../shared/calendar-date.js"
import { fail } from "../../shared/http-error.js"
import { PAGE_SIZE, pageWindow } from "../../shared/query/pagination.js"
import { approvedSnapshotWhere } from "../payroll/payroll-approved-snapshot.js"
import { evaluateReconciliation } from "../payroll/payroll-reconciliation.service.js"
import { paymentDate } from "./billing-writes.js"
import {
  approvedPayrollObligations,
  payrollSchedulingStatus,
  payrollSettlements,
} from "./billing-payroll-settlements.js"

const zero = new Prisma.Decimal(0)
const day = (date: Date) => date.toISOString().slice(0, 10)
const decimal = (value: Prisma.Decimal) => value.toFixed(2)
export const payrollReportStatuses = [
  "Outstanding",
  "Settled",
  "Needs attention",
]
export const payrollSortColumns = {
  cutoff: 1,
  employees: 2,
  approved: 3,
  confirmed: 4,
  outstanding: 5,
} as const
type PayrollSortKey = keyof typeof payrollSortColumns
export function isPayrollSortKey(value: string): value is PayrollSortKey {
  return Object.hasOwn(payrollSortColumns, value)
}
export type PayrollSort = { key: PayrollSortKey; direction: "asc" | "desc" }

export async function billingPayrollReport({
  from,
  to,
  asOf,
  search = "",
  status = "",
  page,
  sort,
}: {
  from: string
  to: string
  asOf: string
  search?: string
  status?: string
  page?: number
  sort?: PayrollSort
}) {
  const today = manilaCalendarDay()
  const start = from
    ? paymentDate(from, "start date")
    : new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 5, 1))
  const end = to ? paymentDate(to, "end date") : today
  const cutoff = asOf ? paymentDate(asOf, "as-of date") : today
  if (start > end) fail(400, "Invalid report date range")
  const reporting = { from: day(start), to: day(end), asOf: day(cutoff) }
  return getPrisma()!.$transaction(
    async (tx) => {
      const settlements = await payrollSettlements(
        tx,
        reporting.from,
        reporting.to,
        reporting.asOf,
      )
      const revisions = await tx.payrollRunCalculation.findMany({
        where: {
          ...approvedSnapshotWhere,
          currency: "PHP",
          run: {
            status: "APPROVED",
            period: { endDate: { gte: start, lte: end } },
          },
        },
        select: {
          id: true,
          runId: true,
          revision: true,
          netTotal: true,
          run: {
            select: {
              calculationCount: true,
              reference: true,
              transitionTargetRunId: true,
              period: {
                select: {
                  startDate: true,
                  endDate: true,
                  cutoffLabel: true,
                  isBenefitRelease: true,
                },
              },
            },
          },
          items: {
            select: { id: true, netAmount: true, status: true, currency: true },
          },
          paymentSchedule: { select: { expectedPaymentDate: true } },
          disbursement: { select: { id: true, status: true } },
        },
        orderBy: [{ run: { period: { endDate: "desc" } } }, { runId: "asc" }],
      })
      const approved = revisions.filter(
        (row) => row.revision === row.run.calculationCount,
      )
      const revisionIds = approved.map(({ id }) => id)
      const batchIds = approved.flatMap(({ disbursement }) =>
        disbursement ? [disbursement.id] : [],
      )
      const payouts = approved.length
        ? await tx.payrollDisbursementItem.findMany({
            where: {
              OR: [
                { batchId: { in: batchIds } },
                { payrollItem: { calculationId: { in: revisionIds } } },
              ],
            },
            select: {
              id: true,
              batchId: true,
              payrollItemId: true,
              amount: true,
              payrollItem: { select: { calculationId: true } },
              attempt: { select: { id: true, outcome: true, createdAt: true } },
              xenditPayout: {
                select: {
                  status: true,
                  createdAt: true,
                  providerUpdatedAt: true,
                },
              },
            },
          })
        : []
      const byRevision = new Map<string, typeof payouts>()
      const revisionByBatch = new Map(
        approved.flatMap(({ id, disbursement }) =>
          disbursement ? [[disbursement.id, id] as const] : [],
        ),
      )
      for (const payout of payouts) {
        for (const id of new Set([
          payout.payrollItem.calculationId,
          revisionByBatch.get(payout.batchId),
        ])) {
          if (!id) continue
          const list = byRevision.get(id) ?? []
          list.push(payout)
          byRevision.set(id, list)
        }
      }
      const attention = new Set<string>()
      const classifications = new Map<string, Set<string>>()
      const monthly = new Map<string, Prisma.Decimal>()
      let approvedTotal = zero
      let outstandingTotal = zero
      const records = approved.map((revision) => {
        const { period } = revision.run
        const periodEnd = day(period.endDate)
        const month = periodEnd.slice(0, 7)
        const obligations = approvedPayrollObligations(revision.items)
        const batch = revision.disbursement
        const evidence =
          batch?.status === "CANCELLED"
            ? []
            : (byRevision.get(revision.id) ?? [])
        const evaluation = evaluateReconciliation(
          obligations.map(({ id, amount }) => ({
            id,
            amount: settlements.balance([{ id, amount }]).outstanding,
          })),
          evidence.map(({ id, batchId, payrollItemId, amount, attempt }) => ({
            id,
            batchId,
            payrollItemId,
            amount,
            attempt,
          })),
          batch?.status === "CANCELLED" ? undefined : batch?.id,
        )
        const discrepancies = new Set<string>()
        for (const exception of evaluation.exceptions) {
          if (
            exception.category === "FAILED_PAYOUT" ||
            exception.category === "AMOUNT_MISMATCH"
          )
            continue
          const key = exception.payrollItemId
          const category =
            classifications.get(exception.category) ?? new Set<string>()
          category.add(key)
          classifications.set(exception.category, category)
          attention.add(key)
          discrepancies.add(key)
        }
        const {
          paid: confirmed,
          outstanding,
          inconsistent,
        } = settlements.balance(obligations)
        if (inconsistent) discrepancies.add(revision.id)
        const expectedPaymentDate =
          revision.paymentSchedule?.expectedPaymentDate
        const expectedDay = expectedPaymentDate
          ? day(expectedPaymentDate)
          : null
        const schedulingStatus = payrollSchedulingStatus(
          expectedDay,
          outstanding,
          reporting.asOf,
        )
        const simulated = { succeeded: 0, pending: 0, failed: 0 }
        let simulatedAmount = zero
        for (const payout of evidence) {
          if (
            payout.batchId !== batch?.id ||
            payout.payrollItem.calculationId !== revision.id
          )
            continue
          const inRange = (date: Date) => {
            const localDay = day(manilaCalendarDay(date))
            return localDay >= reporting.from && localDay <= reporting.to
          }
          const source = payout.xenditPayout
          const outcome =
            source && inRange(source.providerUpdatedAt ?? source.createdAt)
              ? source.status
              : payout.attempt && inRange(payout.attempt.createdAt)
                ? payout.attempt.outcome
                : null
          if (outcome === "SUCCEEDED") {
            simulated.succeeded++
            simulatedAmount = simulatedAmount.plus(payout.amount)
          } else if (
            outcome &&
            ["FAILED", "REJECTED", "EXPIRED", "CANCELLED"].includes(outcome)
          )
            simulated.failed++
          else if (outcome) simulated.pending++
        }
        approvedTotal = approvedTotal.plus(revision.netTotal)
        outstandingTotal = outstandingTotal.plus(outstanding)
        monthly.set(month, (monthly.get(month) ?? zero).plus(revision.netTotal))
        const status = discrepancies.size
          ? "Needs attention"
          : outstanding.isZero()
            ? "Settled"
            : "Outstanding"
        return {
          id: revision.runId,
          status,
          cells: [
            revision.run.reference,
            periodEnd,
            String(obligations.length),
            decimal(revision.netTotal),
            decimal(confirmed),
            decimal(outstanding),
            status,
            expectedDay ?? "",
            schedulingStatus,
          ],
          payroll: {
            reference: revision.run.reference,
            cutoffTo: periodEnd,
            outstanding: decimal(outstanding),
            confirmed: decimal(confirmed),
            expectedPaymentDate: expectedDay,
            schedulingStatus,
            revision: revision.revision,
            revisionId: revision.id,
            cutoffLabel: period.cutoffLabel,
            classification: period.isBenefitRelease
              ? "December benefit release"
              : revision.run.transitionTargetRunId
                ? "Transition adjustment"
                : "Regular payroll",
            cutoffFrom: day(period.startDate),
            batchId: batch?.id ?? null,
            paymentReferences: [
              ...new Set(
                obligations.flatMap(
                  ({ id }) => settlements.references.get(id) ?? [],
                ),
              ),
            ],
            discrepancies: discrepancies.size,
            simulated,
            simulatedAmount: decimal(simulatedAmount),
          },
        }
      })
      const term = search.trim().toLowerCase()
      const matching = records.filter(
        (row) =>
          (!status || row.status === status) &&
          (!term ||
            [
              row.id,
              row.cells[0],
              row.cells[1],
              row.payroll.cutoffLabel,
              row.payroll.revisionId,
              row.payroll.batchId ?? "",
            ].some((value) => value.toLowerCase().includes(term))),
      )
      if (sort) {
        const index = payrollSortColumns[sort.key]
        matching.sort((a, b) => {
          const compared =
            sort.key === "cutoff"
              ? a.cells[index].localeCompare(b.cells[index])
              : new Prisma.Decimal(a.cells[index]).comparedTo(b.cells[index])
          return sort.direction === "asc" ? compared : -compared
        })
      }
      const safePage = Math.min(
        page ?? 1,
        Math.max(1, Math.ceil(matching.length / PAGE_SIZE)),
      )
      const { skip, take } = pageWindow(safePage)
      const metric = (
        label: string,
        value: string,
        description: string,
        money = true,
      ) => ({ label, value, description, money })
      const months = [
        ...new Set([...monthly.keys(), ...settlements.byMonth.keys()]),
      ].sort()
      return {
        reporting,
        hasConfirmedPayouts: settlements.confirmed.gt(0),
        approvedRunCount: records.length,
        hasSimulatorActivity: records.some(({ payroll }) =>
          Object.values(payroll.simulated).some(Boolean),
        ),
        facets: {},
        total: matching.length,
        page: safePage,
        pageSize: PAGE_SIZE,
        metrics: [
          metric(
            "Approved Payroll",
            decimal(approvedTotal),
            "Approved net pay by cutoff",
          ),
          metric(
            "Confirmed Payouts",
            decimal(settlements.confirmed),
            "Reviewer-verified payments less reversals by payment date",
          ),
          metric(
            "Outstanding Payroll",
            decimal(outstandingTotal),
            "Unpaid approved payroll as of " +
              cutoff.toLocaleDateString("en-PH", {
                month: "short",
                day: "numeric",
                year: "numeric",
                timeZone: "UTC",
              }),
          ),
          metric(
            "Payouts Needing Attention",
            String(attention.size),
            "Distinct obligations with current discrepancies",
            false,
          ),
        ],
        chartTitle: "Payroll trends",
        breakdownTitle: "Current reconciliation discrepancies",
        series: ["Approved by cutoff", "Confirmed by settlement"],
        aging: [],
        columns: [
          "Payroll Reference",
          "Cutoff Date",
          "Employees",
          "Approved Net Pay",
          "Confirmed Through As-of",
          "Outstanding",
          "Payout Status",
          "Expected Payment Date",
          "Scheduling Status",
        ],
        rows: page === undefined ? matching : matching.slice(skip, skip + take),
        breakdown: [...classifications].map(([label, values]) => ({
          label: label.toLowerCase().replaceAll("_", " "),
          value: String(values.size),
        })),
        chart: months.map((label) => ({
          label,
          first: decimal(monthly.get(label) ?? zero),
          second: decimal(settlements.byMonth.get(label) ?? zero),
        })),
      }
    },
    { isolationLevel: "RepeatableRead" },
  )
}
