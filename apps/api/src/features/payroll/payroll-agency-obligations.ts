import { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { fail } from "../../shared/http-error.js"
import { createManagementOperation } from "../../shared/management-history.js"
import { isRecordId } from "../../shared/validation.js"
import type { AuthContext } from "../auth/auth.middleware.js"
import { verifiedObligationBalance } from "../billing/billing-payroll-settlements.js"
import { paymentDate } from "../billing/billing-writes.js"
import { writeWorkforceManagementChange } from "../employees/workforce-management-history.js"
import { approvedSnapshotWhere } from "./payroll-approved-snapshot.js"
import { deductionBalances } from "./payroll-deduction-ledger.js"
import { requireUnusedPayrollEvidenceReference } from "./payroll-settlement-references.js"
import { hasUnresolvedTaxPaymentDiscrepancy } from "./payroll-tax-payment-period.js"
import { manilaToday } from "./payroll.service.js"

const zero = new Prisma.Decimal(0)
const money = /^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/
const agencies = {
  SSS: "SSS",
  PHILHEALTH: "PhilHealth",
  PAGIBIG: "Pag-IBIG",
  BIR: "BIR withholding tax",
}
type Agency = keyof typeof agencies

function object(value: unknown) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function requiredText(value: unknown, label: string, limit: number) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.trim().length > limit ||
    value.includes("\0")
  )
    fail(400, `Enter valid ${label}.`)
  return value.trim()
}

export async function reserveAgencyObligations(
  tx: Prisma.TransactionClient,
  calculationId: string,
) {
  const components = await tx.payrollRunItemComponent.findMany({
    where: {
      item: { calculationId },
      OR: [{ statutoryClaims: { some: {} } }, { taxSnapshot: { isNot: null } }],
    },
    select: {
      amount: true,
      status: true,
      componentType: true,
      metadata: true,
      taxSnapshot: { select: { id: true } },
    },
  })
  const totals = new Map<
    Agency,
    { employeeAmount: Prisma.Decimal; employerExpense: Prisma.Decimal }
  >()
  for (const component of components) {
    const metadata = object(component.metadata)
    if (
      component.taxSnapshot &&
      metadata.taxMethod === "TERMINATION" &&
      metadata.terminationTaxRefund === true &&
      component.componentType === "ALLOWANCE"
    )
      continue
    const agency = component.taxSnapshot ? "BIR" : metadata.statutoryAgency
    const employer = component.taxSnapshot ? "0.00" : metadata.employerShare
    if (
      component.status !== "CALCULATED" ||
      component.componentType !== "DEDUCTION" ||
      !component.amount ||
      component.amount.lt(0) ||
      typeof agency !== "string" ||
      !Object.hasOwn(agencies, agency) ||
      (!component.taxSnapshot && agency === "BIR") ||
      typeof employer !== "string" ||
      !money.test(employer)
    )
      fail(
        409,
        "An approved deduction is missing a valid agency liability breakdown.",
      )
    const key = agency as Agency
    const current = totals.get(key) ?? {
      employeeAmount: zero,
      employerExpense: zero,
    }
    totals.set(key, {
      employeeAmount: current.employeeAmount.plus(component.amount),
      employerExpense: current.employerExpense.plus(employer),
    })
  }
  const rows = [...totals].flatMap(([agency, shares]) => {
    const payable = shares.employeeAmount.plus(shares.employerExpense)
    if (payable.gte("1000000000000"))
      fail(409, "The agency liability exceeds the supported amount.")
    return payable.gt(0) ? [{ calculationId, agency, ...shares }] : []
  })
  if (rows.length) await tx.payrollAgencyObligation.createMany({ data: rows })
}

const runProjection = {
  id: true,
  reference: true,
  period: { select: { cutoffLabel: true, endDate: true } },
} as const

export async function payrollRemittanceObligations(
  tx: Prisma.TransactionClient,
  filters: { calculationIds?: string[]; runId?: string; asOf: Date },
) {
  const calculation = {
    ...approvedSnapshotWhere,
    ...(filters.calculationIds ? { id: { in: filters.calculationIds } } : {}),
    ...(filters.runId ? { runId: filters.runId } : {}),
    run: { status: "APPROVED" as const },
    approvalEvents: {
      some: {
        action: "PAYROLL_APPROVED" as const,
        createdAt: { lt: new Date(filters.asOf.getTime() + 86_400_000) },
      },
    },
  }
  const [agency, loans] = await Promise.all([
    tx.payrollAgencyObligation.findMany({
      where: { calculation },
      select: {
        id: true,
        calculationId: true,
        agency: true,
        employeeAmount: true,
        employerExpense: true,
        calculation: { select: { run: { select: runProjection } } },
        remittances: {
          where: { paymentDate: { lte: filters.asOf } },
          orderBy: [
            { paymentDate: "asc" },
            { verifiedAt: "asc" },
            { id: "asc" },
          ],
          select: {
            id: true,
            paymentDate: true,
            amount: true,
            reference: true,
            reversesId: true,
          },
        },
      },
      orderBy: [{ calculationId: "asc" }, { agency: "asc" }],
    }),
    tx.payrollDeductionInstallment.findMany({
      where: {
        component: { item: { calculation } },
        loanInstallment: {
          is: {
            loan: { kind: { in: ["GOVERNMENT_AGENCY", "THIRD_PARTY_LENDER"] } },
          },
        },
      },
      select: {
        id: true,
        approved: true,
        scheduled: true,
        component: {
          select: {
            item: {
              select: {
                calculationId: true,
                calculation: { select: { run: { select: runProjection } } },
              },
            },
          },
        },
        loanInstallment: {
          select: {
            loan: { select: { lender: true } },
            replacement: { select: { retainedAmount: true } },
          },
        },
        evidence: {
          where: { paymentDate: { lte: filters.asOf } },
          select: { id: true, kind: true, amount: true, reversesId: true },
        },
      },
      orderBy: { id: "asc" },
    }),
  ])
  return [
    ...agency.map((row) => {
      const payable = row.employeeAmount.plus(row.employerExpense)
      const balance = verifiedObligationBalance(payable, row.remittances)
      return {
        id: row.id,
        calculationId: row.calculationId,
        category: row.agency,
        recipient: agencies[row.agency as Agency],
        run: row.calculation.run,
        employeeAmount: row.employeeAmount,
        employerExpense: row.employerExpense,
        payable,
        paid: balance.paid,
        outstanding: balance.outstanding,
        state: balance.state,
        events: row.remittances,
        editable: !balance.inconsistent,
      }
    }),
    ...loans.flatMap((row) => {
      const loan = row.loanInstallment!
      const payable = loan.replacement?.retainedAmount ?? row.approved
      if (!payable.gt(0)) return []
      const balance = verifiedObligationBalance(
        payable,
        row.evidence.filter(({ kind }) => kind === "REMITTANCE"),
      )
      const { collected } = deductionBalances(
        row,
        loan.replacement?.retainedAmount,
      )
      return [
        {
          id: row.id,
          calculationId: row.component.item.calculationId,
          category: "EXTERNAL_LOAN",
          recipient: loan.loan.lender,
          run: row.component.item.calculation.run,
          employeeAmount: payable,
          employerExpense: zero,
          payable,
          paid: balance.paid,
          outstanding: balance.outstanding,
          state: balance.paid.gt(collected)
            ? ("REVIEW_REQUIRED" as const)
            : balance.state,
          events: [],
          editable: false,
        },
      ]
    }),
  ]
}

export function listPayrollRemittances(runId: string) {
  return getPrisma()!.$transaction(
    (tx) => payrollRemittanceObligations(tx, { runId, asOf: manilaToday() }),
    { isolationLevel: "RepeatableRead" },
  )
}

export async function recordAgencyRemittance(
  auth: AuthContext,
  runId: string,
  value: unknown,
) {
  const input = object(value)
  const obligationId = input.obligationId
  const reversesId = input.reversesId ?? null
  if (
    !isRecordId(obligationId) ||
    (reversesId !== null && !isRecordId(reversesId)) ||
    typeof input.amount !== "string" ||
    !money.test(input.amount) ||
    input.confirmedLive !== true
  )
    fail(
      400,
      "Enter an exact PHP amount and confirm actual remittance evidence.",
    )
  const amount = new Prisma.Decimal(input.amount)
  const date = paymentDate(input.paymentDate, "remittance date")
  if (!amount.gt(0) || date > manilaToday())
    fail(
      400,
      "Remittance evidence requires a positive amount and an actual date.",
    )
  const reference = requiredText(input.reference, "transaction reference", 160)
  const evidence = requiredText(input.evidence, "supporting evidence", 2000)
  const reason = requiredText(input.reason, "verification reason", 500)
  return getPrisma()!.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848225, hashtext(${runId}))`
    const obligation = await tx.payrollAgencyObligation.findFirst({
      where: {
        id: obligationId,
        calculation: {
          ...approvedSnapshotWhere,
          runId,
          run: { status: "APPROVED" },
        },
      },
      include: {
        calculation: {
          select: { createdById: true, run: { select: { createdById: true } } },
        },
        remittances: true,
      },
    })
    if (!obligation) fail(404, "Approved agency obligation not found.")
    if (
      !reversesId &&
      obligation.agency === "BIR" &&
      (await hasUnresolvedTaxPaymentDiscrepancy(tx, {
        calculationId: obligation.calculationId,
      }))
    )
      fail(
        409,
        "Reconcile the verified tax payment-period discrepancies before recording BIR remittance.",
      )
    if (
      [
        obligation.calculation.createdById,
        obligation.calculation.run.createdById,
      ].includes(auth.user.id)
    )
      fail(
        403,
        "A reviewer other than the run preparer or calculation author must verify remittances.",
      )
    await requireUnusedPayrollEvidenceReference(tx, reference)
    const events = obligation.remittances
    if (events.some(({ paymentDate }) => paymentDate > date))
      fail(409, "Remittance evidence dates must follow the existing events.")
    const balance = verifiedObligationBalance(
      obligation.employeeAmount.plus(obligation.employerExpense),
      events,
    )
    if (balance.inconsistent)
      fail(409, "Resolve inconsistent remittance evidence first.")
    if (reversesId) {
      const original = events.find(({ id }) => id === reversesId)
      if (
        !original ||
        original.reversesId ||
        !original.amount.eq(amount) ||
        events.some((event) => event.reversesId === reversesId)
      )
        fail(
          409,
          "A reversal must match an unreversed payment on this obligation.",
        )
    } else if (amount.gt(balance.outstanding)) {
      fail(409, "Remittance exceeds the outstanding agency obligation.")
    }
    const recorded = await tx.payrollAgencyRemittance.create({
      data: {
        obligationId,
        amount,
        paymentDate: date,
        reference,
        evidence,
        reason,
        verifiedById: auth.user.id,
        reversesId,
      },
    })
    await writeWorkforceManagementChange(tx, createManagementOperation(auth), {
      action: "VERSION_CREATED",
      origin: "PAYROLL_MANAGEMENT",
      subjectType: "PAYROLL_VERIFIED_SETTLEMENT",
      subjectId: obligationId,
      changedFields: ["previousVersionId", "versionId", "reason"],
      changes: {
        previousVersionId: reversesId,
        versionId: recorded.id,
        reason,
      },
    })
    return recorded
  })
}
