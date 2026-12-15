import {
  Prisma,
  PayrollEmployeeLoanKind,
} from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { fail } from "../../shared/http-error.js"
import { createManagementOperation } from "../../shared/management-history.js"
import type { AuthContext } from "../auth/auth.middleware.js"
import { paymentDate } from "../billing/billing-writes.js"
import { writeWorkforceManagementChange } from "../employees/workforce-management-history.js"
import type { PayrollEmployeeCalculationResult } from "./payroll-calculator.js"
import {
  deductionBalances,
  unallocatedDeductionBalance,
} from "./payroll-deduction-ledger.js"
import { manilaToday } from "./payroll.service.js"

const zero = new Prisma.Decimal(0)
const money = /^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/

function object(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    fail(400, "Enter a valid employee loan record.")
  return value as Record<string, unknown>
}

function text(value: unknown, label: string, max: number) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.trim().length > max ||
    value.includes("\0")
  )
    fail(400, `Enter a valid ${label}.`)
  return value.trim()
}

function amount(value: unknown, label: string, allowZero = false) {
  if (typeof value !== "string" || !money.test(value))
    fail(400, `Enter an exact PHP amount for ${label}.`)
  const result = new Prisma.Decimal(value)
  if (!allowZero && result.isZero()) fail(400, `${label} must be positive.`)
  return result
}

export function validateEmployeeLoan(value: unknown) {
  const input = object(value)
  const kind = input.kind
  if (typeof kind !== "string" || !Object.hasOwn(PayrollEmployeeLoanKind, kind))
    fail(400, "Select a loan classification.")
  const authorizedFrom = paymentDate(
    input.authorizedFrom,
    "authorization start",
  )
  const authorizedThrough = paymentDate(
    input.authorizedThrough,
    "authorization end",
  )
  if (
    authorizedThrough < authorizedFrom ||
    typeof input.allowPartial !== "boolean"
  )
    fail(400, "Enter valid authorization dates and a partial repayment policy.")
  const principal = amount(input.principal, "principal")
  const contractualInterest = amount(
    input.contractualInterest,
    "contractual interest",
    true,
  )
  if (
    !Array.isArray(input.installments) ||
    !input.installments.length ||
    input.installments.length > 360
  )
    fail(400, "Enter between one and 360 contractual installments.")
  const installments = input.installments.map((entry: unknown) => {
    const row = object(entry)
    const dueDate = paymentDate(row.dueDate, "installment date")
    if (dueDate < authorizedFrom || dueDate > authorizedThrough)
      fail(
        400,
        "Installment dates must fall within payroll deduction authorization.",
      )
    return { dueDate, amount: amount(row.amount, "installment amount") }
  })
  if (
    new Set(installments.map(({ dueDate }) => dueDate.getTime())).size !==
    installments.length
  )
    fail(400, "Each installment must have a distinct due date.")
  const total = principal.plus(contractualInterest)
  if (
    total.gte("1000000000000") ||
    !installments.reduce((sum, row) => sum.plus(row.amount), zero).eq(total)
  )
    fail(
      400,
      "The schedule must match the principal plus contractual interest.",
    )
  return {
    kind: kind as PayrollEmployeeLoanKind,
    lender: text(input.lender, "lender", 120),
    reference: text(input.reference, "loan reference", 120),
    agreementReference: text(
      input.agreementReference,
      "agreement or official schedule reference",
      250,
    ),
    authorizationReference: text(
      input.authorizationReference,
      "employee authorization reference",
      250,
    ),
    authorizedFrom,
    authorizedThrough,
    principal,
    contractualInterest,
    allowPartial: input.allowPartial,
    installments,
  }
}

export async function createEmployeeLoan(
  auth: AuthContext,
  employeeId: string,
  value: unknown,
) {
  const { installments, ...input } = validateEmployeeLoan(value)
  return getPrisma()!.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(848234, 1)`
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848221, hashtext(${employeeId}))`
    const employee = await tx.employee.findUnique({
      where: { id: employeeId },
      select: { status: true },
    })
    if (!employee) fail(404, "Employee not found.")
    if (employee.status === "INACTIVE")
      fail(409, "Payroll loan deductions require an active employee.")
    const { lender, reference } = input
    if (
      await tx.payrollEmployeeLoan.findUnique({
        where: {
          employeeId_lender_reference: { employeeId, lender, reference },
        },
        select: { id: true },
      })
    )
      fail(409, "This employee loan reference already exists.")
    if (
      await tx.payrollRunItem.findFirst({
        where: {
          employeeId,
          calculation: {
            run: {
              status: "APPROVED",
              transitionTargetRunId: null,
              OR: installments.map(({ dueDate }) => ({
                period: {
                  startDate: { lte: dueDate },
                  endDate: { gte: dueDate },
                },
              })),
            },
          },
        },
        select: { id: true },
      })
    )
      fail(
        409,
        "An installment falls in approved payroll. Use a future authorized schedule.",
      )
    const loan = await tx.payrollEmployeeLoan.create({
      data: {
        ...input,
        employeeId,
        createdById: auth.user.id,
        installments: { create: installments },
      },
      include: { installments: { orderBy: { dueDate: "asc" } } },
    })
    await writeWorkforceManagementChange(tx, createManagementOperation(auth), {
      action: "VERSION_CREATED",
      origin: "PAYROLL_MANAGEMENT",
      subjectType: "COMPENSATION",
      subjectId: employeeId,
      changedFields: ["previousVersionId", "versionId", "reason"],
      changes: {
        previousVersionId: null,
        versionId: loan.id,
        reason: "Recorded employee loan agreement",
      },
    })
    return loan
  })
}

export async function listEmployeeLoans(employeeId: string) {
  const loans = await getPrisma()!.payrollEmployeeLoan.findMany({
    where: { employeeId },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    include: {
      stop: true,
      changes: { orderBy: [{ effectiveFrom: "asc" }, { createdAt: "asc" }] },
      installments: {
        orderBy: { dueDate: "asc" },
        include: {
          replacement: true,
          deduction: {
            include: {
              evidence: { orderBy: [{ paymentDate: "asc" }, { id: "asc" }] },
              component: {
                select: {
                  item: {
                    select: {
                      calculationId: true,
                      calculation: { select: { runId: true } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  })
  return loans.map((loan) => {
    const installments = loan.installments.map((row) => {
      const collected = row.deduction
        ? deductionBalances(row.deduction).collected
        : zero
      const reserved = (
        row.replacement?.retainedAmount ??
        row.deduction?.approved ??
        zero
      ).minus(collected)
      const payable = row.replacement?.retainedAmount ?? row.amount
      return {
        ...row,
        collected,
        reserved,
        outstanding: payable.minus(collected),
      }
    })
    return {
      ...loan,
      installments,
      totalRepayment: loan.changes.reduce(
        (sum, change) => sum.plus(change.balanceAdjustment),
        loan.principal.plus(loan.contractualInterest),
      ),
      adjustedPrincipal: loan.changes
        .filter(({ kind }) => kind === "PRINCIPAL_ADJUSTMENT")
        .reduce(
          (sum, change) => sum.plus(change.balanceAdjustment),
          loan.principal,
        ),
      reserved: installments.reduce((sum, row) => sum.plus(row.reserved), zero),
      outstanding: installments.reduce(
        (sum, row) => sum.plus(row.outstanding),
        zero,
      ),
      remainingInstallments: installments.filter((row) => row.outstanding.gt(0))
        .length,
    }
  })
}

export async function stopEmployeeLoan(
  auth: AuthContext,
  employeeId: string,
  loanId: string,
  value: unknown,
) {
  const input = object(value)
  const reason = text(
    input.reason,
    "reason for stopping payroll repayments",
    500,
  )
  return getPrisma()!.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(848234, 1)`
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848221, hashtext(${employeeId}))`
    const loan = await tx.payrollEmployeeLoan.findFirst({
      where: { id: loanId, employeeId },
      include: { stop: true },
    })
    if (!loan) fail(404, "Employee loan not found.")
    if (loan.stop)
      fail(409, "Payroll repayments have already been stopped for this loan.")
    const stop = await tx.payrollEmployeeLoanStop.create({
      data: {
        loanId,
        reason,
        effectiveFrom: manilaToday(),
        createdById: auth.user.id,
      },
    })
    await writeWorkforceManagementChange(tx, createManagementOperation(auth), {
      action: "VERSION_CREATED",
      origin: "PAYROLL_MANAGEMENT",
      subjectType: "COMPENSATION",
      subjectId: employeeId,
      changedFields: ["previousVersionId", "versionId", "reason"],
      changes: { previousVersionId: loan.id, versionId: loan.id, reason },
    })
    return stop
  })
}

export async function changeEmployeeLoan(
  auth: AuthContext,
  employeeId: string,
  loanId: string,
  value: unknown,
) {
  const input = object(value)
  const kind = input.kind
  if (
    kind !== "AMENDMENT" &&
    kind !== "PRINCIPAL_ADJUSTMENT" &&
    kind !== "PAYOFF" &&
    kind !== "RETRY"
  )
    fail(400, "Select a loan change.")
  const effectiveFrom = paymentDate(input.effectiveFrom, "effective date")
  const today = manilaToday()
  if (effectiveFrom < today)
    fail(409, "Use a current or future effective date.")
  if (input.confirmed !== true)
    fail(400, "Confirm the supporting evidence and payroll authorization.")
  const evidenceReference = text(
    input.evidenceReference,
    "verified evidence reference",
    250,
  )
  const authorizationReference = text(
    input.authorizationReference,
    "employee authorization reference",
    250,
  )
  const reason = text(input.reason, "change reason", 500)
  if (
    !Array.isArray(input.installments) ||
    input.installments.length > 360 ||
    ((kind === "PAYOFF" || kind === "RETRY") && input.installments.length !== 1)
  )
    fail(400, "Enter a valid replacement installment schedule.")
  const installments = input.installments.map((entry: unknown) => {
    const row = object(entry)
    return {
      dueDate: paymentDate(row.dueDate, "installment date"),
      amount: amount(row.amount, "installment amount"),
    }
  })
  if (
    new Set(installments.map(({ dueDate }) => dueDate.getTime())).size !==
    installments.length
  )
    fail(400, "Each installment must have a distinct due date.")
  const total = installments.reduce((sum, row) => sum.plus(row.amount), zero)
  let principalAdjustment = zero
  if (kind === "PRINCIPAL_ADJUSTMENT") {
    if (input.direction !== "INCREASE" && input.direction !== "DECREASE")
      fail(400, "Select a principal adjustment direction.")
    principalAdjustment = amount(
      input.principalAdjustment,
      "principal adjustment",
    ).mul(input.direction === "INCREASE" ? 1 : -1)
  }
  const retryId =
    kind === "RETRY"
      ? text(input.installmentId, "original installment", 100)
      : null
  return getPrisma()!.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848234, 1)`
    const loan = await tx.payrollEmployeeLoan.findFirst({
      where: { id: loanId, employeeId },
      include: {
        stop: true,
        changes: true,
        installments: {
          include: {
            replacement: true,
            deduction: { include: { evidence: true } },
          },
        },
      },
    })
    if (!loan) fail(404, "Employee loan not found.")
    if (loan.stop) fail(409, "Payroll repayments have stopped for this loan.")
    if (
      loan.changes.some(
        (change) => change.evidenceReference === evidenceReference,
      )
    )
      fail(409, "This loan evidence has already been recorded.")
    const authorizedThrough =
      input.authorizedThrough == null || input.authorizedThrough === ""
        ? loan.authorizedThrough
        : paymentDate(input.authorizedThrough, "change authorization end")
    if (
      authorizedThrough < effectiveFrom ||
      installments.some(
        ({ dueDate }) => dueDate < effectiveFrom || dueDate > authorizedThrough,
      )
    )
      fail(
        409,
        "Replacement dates must be on or after the effective date and within payroll authorization.",
      )
    const active = loan.installments.filter(({ replacement }) => !replacement)
    const rows = active.filter((row) => {
      if (kind === "RETRY") return row.id === retryId && row.dueDate < today
      if (kind === "PAYOFF")
        return row.amount.gt(
          row.deduction ? deductionBalances(row.deduction).collected : zero,
        )
      return row.dueDate >= effectiveFrom
    })
    if (!rows.length) fail(409, "No eligible installments match this change.")
    if (
      kind !== "RETRY" &&
      (kind === "PAYOFF" ? loan.installments : rows).some(
        ({ deduction, replacement }) =>
          deduction &&
          (replacement?.retainedAmount ?? deduction.approved).gt(
            deductionBalances(deduction).collected,
          ),
      )
    )
      fail(
        409,
        "Verify or reconcile reserved payroll repayments before changing this schedule.",
      )
    const replaced = new Set(rows.map(({ id }) => id))
    if (
      installments.some(({ dueDate }) =>
        active.some(
          (row) => !replaced.has(row.id) && +row.dueDate === +dueDate,
        ),
      )
    )
      fail(409, "A retained installment already uses that date.")
    if (
      installments.length &&
      (await tx.payrollRunItem.findFirst({
        where: {
          employeeId,
          calculation: {
            run: {
              status: "APPROVED",
              transitionTargetRunId: null,
              OR: installments.map(({ dueDate }) => ({
                period: {
                  startDate: { lte: dueDate },
                  endDate: { gte: dueDate },
                },
              })),
            },
          },
        },
        select: { id: true },
      }))
    )
      fail(409, "Replacement installments cannot fall in approved payroll.")
    const release = kind === "RETRY" && input.releaseApprovedRemainder === true
    if (release && !rows[0]?.deduction?.approved.gt(0))
      fail(409, "There is no approved withholding reservation to release.")
    const transfers = rows.map(({ id, amount, deduction }) => ({
      id,
      amount,
      retainedAmount: deduction
        ? release
          ? deductionBalances(deduction).collected
          : deduction.approved
        : zero,
    }))
    const unreserved = transfers.reduce(
      (sum, row) =>
        sum.plus(unallocatedDeductionBalance(row.amount, row.retainedAmount)),
      zero,
    )
    const balanceAdjustment =
      kind === "PAYOFF" ? total.minus(unreserved) : principalAdjustment
    const adjustedPrincipal = loan.changes
      .filter((change) => change.kind === "PRINCIPAL_ADJUSTMENT")
      .reduce(
        (sum, change) => sum.plus(change.balanceAdjustment),
        loan.principal,
      )
      .plus(principalAdjustment)
    const adjustedTotal = loan.changes
      .reduce(
        (sum, change) => sum.plus(change.balanceAdjustment),
        loan.principal.plus(loan.contractualInterest),
      )
      .plus(balanceAdjustment)
    if (
      adjustedPrincipal.lt(0) ||
      adjustedPrincipal.gte("1000000000000") ||
      adjustedTotal.lt(0) ||
      adjustedTotal.gte("1000000000000")
    )
      fail(409, "The adjustment is outside the supported loan amount range.")
    if (kind === "RETRY" && !unreserved.gt(0))
      fail(409, "This installment has no unreserved amount to retry.")
    if (kind === "PAYOFF" && total.gt(unreserved))
      fail(409, "The payoff exceeds the remaining unreserved balance.")
    if (kind !== "PAYOFF" && !total.eq(unreserved.plus(balanceAdjustment)))
      fail(
        409,
        "Replacement installments must match the unreserved amount and documented adjustment.",
      )
    const change = await tx.payrollEmployeeLoanChange.create({
      data: {
        kind,
        loanId,
        effectiveFrom,
        evidenceReference,
        authorizationReference,
        authorizedThrough,
        reason,
        balanceAdjustment,
        createdById: auth.user.id,
      },
    })
    await tx.payrollLoanInstallmentReplacement.createMany({
      data: transfers.map(({ id, retainedAmount }) => ({
        installmentId: id,
        loanId,
        changeId: change.id,
        retainedAmount,
      })),
    })
    if (installments.length)
      await tx.payrollLoanInstallment.createMany({
        data: installments.map((row) => ({
          ...row,
          loanId,
          changeId: change.id,
        })),
      })
    await writeWorkforceManagementChange(tx, createManagementOperation(auth), {
      action: "VERSION_CREATED",
      origin: "PAYROLL_MANAGEMENT",
      subjectType: "COMPENSATION",
      subjectId: employeeId,
      changedFields: ["previousVersionId", "versionId", "reason"],
      changes: { previousVersionId: loanId, versionId: change.id, reason },
    })
    return change
  })
}

function installmentsDue(
  tx: Prisma.TransactionClient,
  period: { startDate: Date; endDate: Date },
  employeeIds: string[],
) {
  return tx.payrollLoanInstallment.findMany({
    where: {
      dueDate: { gte: period.startDate, lte: period.endDate },
      loan: { employeeId: { in: employeeIds }, stop: null },
      deduction: null,
      replacement: null,
    },
    include: {
      loan: true,
      change: {
        select: { kind: true, effectiveFrom: true, authorizedThrough: true },
      },
    },
    orderBy: [{ dueDate: "asc" }, { id: "asc" }],
  })
}

type DueInstallment = Awaited<ReturnType<typeof installmentsDue>>[number]

function repaymentPlan(
  due: DueInstallment[],
  available: Prisma.Decimal,
  otherDeductions: Prisma.Decimal,
) {
  const total = due.reduce((sum, row) => sum.plus(row.amount), zero)
  if (available.lt(0)) return null
  if (total.lte(available)) return due.map((row) => row.amount)
  if (due.length !== 1 || otherDeductions.gt(0)) return null
  if (due[0]!.change?.kind === "PAYOFF") return null
  return [due[0]!.loan.allowPartial ? available : zero]
}

async function verifyEligibility(
  tx: Prisma.TransactionClient,
  due: DueInstallment[],
) {
  for (const row of due) {
    const date = row.dueDate
    if (
      date < (row.change?.effectiveFrom ?? row.loan.authorizedFrom) ||
      date > (row.change?.authorizedThrough ?? row.loan.authorizedThrough) ||
      !(await tx.payrollEmploymentPeriod.findFirst({
        where: {
          employeeId: row.loan.employeeId,
          startDate: { lte: date },
          OR: [{ lastEmployedDate: null }, { lastEmployedDate: { gte: date } }],
          verifiedById: { not: null },
          verifiedAt: { not: null },
        },
        select: { id: true },
      }))
    )
      fail(
        409,
        "A scheduled loan repayment needs valid authorization and verified employment.",
      )
  }
}

export async function applyEmployeeLoanRepayments(
  tx: Prisma.TransactionClient,
  period: { startDate: Date; endDate: Date },
  results: PayrollEmployeeCalculationResult[],
) {
  const due = await installmentsDue(
    tx,
    period,
    results.map(({ employee }) => employee.id),
  )
  await verifyEligibility(tx, due)
  for (const result of results) {
    const entries = due.filter(
      ({ loan }) => loan.employeeId === result.employee.id,
    )
    if (
      !entries.length ||
      result.status !== "CALCULATED" ||
      result.netAmount === null ||
      result.deductionsAmount === null
    )
      continue
    const net = new Prisma.Decimal(result.netAmount)
    const deductions = new Prisma.Decimal(result.deductionsAmount)
    const plan = repaymentPlan(entries, net, deductions)
    if (!plan) {
      result.status = "BLOCKED"
      result.grossAmount = result.netAmount = result.deductionsAmount = null
      result.blocks.push({
        code: "LOAN_REPAYMENT_PRIORITY_REQUIRED",
        message:
          "Available pay cannot cover competing deductions and loan repayments. Review the allocations.",
      })
      continue
    }
    const approved = plan.reduce((sum, row) => sum.plus(row), zero)
    result.netAmount = net.minus(approved).toFixed(2)
    result.deductionsAmount = deductions.plus(approved).toFixed(2)
    entries.forEach((row, index) => {
      const allocated = plan[index]!
      result.components.push({
        componentType: "DEDUCTION",
        status: "CALCULATED",
        sourceId: row.id,
        name: "Loan repayment · " + row.loan.reference,
        amount: allocated.toFixed(2),
        metadata: {
          loanInstallmentId: row.id,
          employeeLoanId: row.loan.id,
          loanKind: row.loan.kind,
          lender: row.loan.lender,
          dueDate: row.dueDate.toISOString().slice(0, 10),
          scheduled: row.amount.toFixed(2),
          proposedCollection: allocated.toFixed(2),
          outstanding: row.amount.minus(allocated).toFixed(2),
        },
      })
    })
  }
  return due.length > 0
}

export async function revalidateEmployeeLoanApproval(
  tx: Prisma.TransactionClient,
  period: { startDate: Date; endDate: Date },
  revisionId: string,
  approve: boolean,
) {
  const items = await tx.payrollRunItem.findMany({
    where: { calculationId: revisionId },
    include: { components: { where: { componentType: "DEDUCTION" } } },
  })
  const due = await installmentsDue(
    tx,
    period,
    items.map(({ employeeId }) => employeeId),
  )
  await verifyEligibility(tx, due)
  for (const item of items) {
    const entries = due.filter(
      ({ loan }) => loan.employeeId === item.employeeId,
    )
    const lines = item.components.flatMap((line) => {
      const metadata = line.metadata
      return metadata &&
        typeof metadata === "object" &&
        !Array.isArray(metadata) &&
        typeof metadata.loanInstallmentId === "string"
        ? [{ ...line, installmentId: metadata.loanInstallmentId }]
        : []
    })
    if (!entries.length && !lines.length) continue
    const loanDeductions = lines.reduce(
      (sum, line) => sum.plus(line.amount ?? 0),
      zero,
    )
    const plan =
      item.netAmount !== null &&
      item.deductionsAmount !== null &&
      repaymentPlan(
        entries,
        item.netAmount.plus(loanDeductions),
        item.deductionsAmount.minus(loanDeductions),
      )
    if (!plan || lines.length !== entries.length)
      fail(409, "Loan obligations changed. Recalculate payroll.")
    for (const [index, row] of entries.entries()) {
      const matches = lines.filter(
        ({ installmentId }) => installmentId === row.id,
      )
      const line = matches[0]
      if (
        matches.length !== 1 ||
        line?.status !== "CALCULATED" ||
        !line.amount?.eq(plan[index]!)
      )
        fail(
          409,
          "Loan obligations changed or were claimed by another run. Recalculate payroll.",
        )
      if (approve)
        await tx.payrollDeductionInstallment.create({
          data: {
            componentId: line.id,
            loanInstallmentId: row.id,
            scheduled: row.amount,
            approved: line.amount,
          },
        })
    }
  }
}
