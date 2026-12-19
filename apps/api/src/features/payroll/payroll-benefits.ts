import { randomUUID } from "node:crypto"
import { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { fail } from "../../shared/http-error.js"
import { paginate } from "../../shared/query/pagination.js"
import type { PayrollEmployeeCalculationResult } from "./payroll-calculator.js"
import { parseWorkflowUpload } from "../request-workflow/workflow.files.js"
import { approvedSnapshotWhere } from "./payroll-approved-snapshot.js"
import { verifiedSettlementSelect } from "../billing/billing-payroll-settlements.js"
import { approvedBenefitPayment } from "./payroll-benefit-installments.js"
import { manilaCalendarDay } from "../../shared/calendar-date.js"
import { unresolvedTaxPaymentIds } from "./payroll-tax-payment-period.js"

type Run = {
  id: string
  transitionTargetRunId: string | null
  period: { startDate: Date; endDate: Date; isBenefitRelease?: boolean }
}
type Input = {
  id: string
  employeeId: string
  reference: string
  recordedById: string
  details: {
    kind: "THIRTEENTH_MONTH" | "FIXED_BONUS" | "OTHER_EARNINGS"
    earningName?: string
    taxTreatmentConfirmed?: boolean
    notWorkPremium?: boolean
    taxClass: "ANNUAL_BENEFIT" | "SUPPLEMENTARY" | "UNRESOLVED"
    earningYear: number
    evidence: string
    evidenceFile?: { id: string; name: string }
    sssEvidence: string
    philHealthEvidence: string
    pagIbigEvidence: string
    unchangedStatutoryBases: boolean
    rankAndFile: boolean
    minimumServiceVerified: boolean
    externalEarnings: string
    integratedEarnings: string
    priorExternalInstallments: string
    reconcilePriorInstallments?: boolean
    decemberEarnings?: { through: string; amount: string; reference: string }
    amount: string
    correctsReference: string | null
  }
}
type Tx = Prisma.TransactionClient
const zero = new Prisma.Decimal(0)
const sum = (amounts: (Prisma.Decimal | string)[]) =>
  amounts.reduce<Prisma.Decimal>((total, value) => total.plus(value), zero)

export function thirteenthMonthEntitlement(earnings: Prisma.Decimal) {
  return earnings.div(12).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
}

function text(value: unknown, label: string, max: number) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max)
    fail(400, `Provide ${label}.`)
  return value.trim()
}

function money(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^(?:0|[1-9]\d{0,10})(?:\.\d{1,2})?$/.test(value)
  )
    fail(400, "Enter a nonnegative PHP amount with at most two decimal places.")
  return new Prisma.Decimal(value).toFixed(2)
}

function optionalText(value: unknown, label: string, max: number) {
  return value == null || value === "" ? "" : text(value, label, max)
}

function optionalMoney(value: unknown) {
  return value == null || value === "" ? "" : money(value)
}

export async function recordPayrollBenefit(
  actorId: string,
  runId: string,
  employeeId: string,
  value: unknown,
) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    fail(400, "Invalid payroll benefit.")
  return getPrisma()!.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848225, hashtext(${runId}))`
    const run = await tx.payrollRun.findUnique({
      where: { id: runId },
      include: { period: true },
    })
    if (
      !run ||
      !(await tx.employee.findUnique({
        where: { id: employeeId },
        select: { id: true },
      }))
    )
      fail(404, "Payroll run or employee not found.")
    if (
      run.transitionTargetRunId ||
      !["DRAFT", "CALCULATED", "REJECTED"].includes(run.status)
    )
      fail(409, "Record benefit evidence in an open regular payroll run.")
    const request = value as Record<string, unknown>
    const file =
      request.evidenceFile === undefined
        ? undefined
        : parseWorkflowUpload(request.evidenceFile)
    const id = randomUUID()
    let evidenceFile: Input["details"]["evidenceFile"] = file
      ? { id, name: file.name }
      : undefined
    let body = request
    if (request.verifiesInputId !== undefined) {
      if (
        typeof request.verifiesInputId !== "string" ||
        !request.verifiesInputId
      )
        fail(400, "Select a saved earning.")
      const [saved] = await tx.$queryRaw<
        Pick<Input, "id" | "reference" | "details">[]
      >`
        SELECT latest.id, latest.reference, latest.details FROM (
          SELECT DISTINCT ON (reference) id, reference, details
          FROM "PayrollBenefitInput"
          WHERE "runId" = ${runId} AND "employeeId" = ${employeeId}
          ORDER BY reference, revision DESC
        ) latest WHERE latest.id = ${request.verifiesInputId}
      `
      if (
        !saved ||
        !["FIXED_BONUS", "OTHER_EARNINGS"].includes(saved.details.kind)
      )
        fail(
          409,
          "This earning is unavailable or has changed. Refresh and select it again.",
        )
      evidenceFile ??= saved.details.evidenceFile
      body = {
        ...saved.details,
        reference: saved.reference,
        evidence: request.evidence,
        sssEvidence: request.sssEvidence,
        philHealthEvidence: request.philHealthEvidence,
        pagIbigEvidence: request.pagIbigEvidence,
        unchangedStatutoryBases: request.unchangedStatutoryBases,
        taxClass:
          saved.details.kind === "FIXED_BONUS"
            ? (request.taxClass ?? saved.details.taxClass)
            : saved.details.taxClass,
      }
    }
    const { kind, earningYear, reference, details } = parseBenefitInput(
      body,
      run.period.startDate.getUTCFullYear(),
      evidenceFile,
    )
    if (run.period.isBenefitRelease && kind !== "THIRTEENTH_MONTH")
      fail(
        400,
        "An independent December release requires dated 13th month earnings evidence.",
      )
    if (
      earningYear > run.period.endDate.getUTCFullYear() ||
      (kind === "THIRTEENTH_MONTH" &&
        earningYear !== run.period.startDate.getUTCFullYear())
    )
      fail(400, "The earning year is incompatible with this payroll run.")
    const [claimed] = await tx.$queryRaw<{ inputId: string }[]>`
      SELECT "inputId" FROM "PayrollBenefitClaim"
      WHERE "employeeId" = ${employeeId} AND reference = ${reference}
    `
    if (claimed) fail(409, "This installment or award is already approved.")
    await tx.$executeRaw`
      INSERT INTO "PayrollBenefitInput" (id, "runId", "employeeId", reference, revision, details, "recordedById")
      SELECT ${id}, ${runId}, ${employeeId}, ${reference}, COALESCE(MAX(revision), 0) + 1,
        ${JSON.stringify(details)}::jsonb, ${actorId}
      FROM "PayrollBenefitInput"
      WHERE "runId" = ${runId} AND "employeeId" = ${employeeId} AND reference = ${reference}
    `
    if (file) {
      await tx.$executeRaw`
        INSERT INTO "PayrollBenefitEvidenceFile" ("inputId", name, "mimeType", data)
        VALUES (${id}, ${file.name}, ${file.mimeType}, ${file.data})
      `
    }
    return { id, reference }
  })
}

function parseBenefitInput(
  body: Record<string, unknown>,
  defaultYear: number,
  evidenceFile: Input["details"]["evidenceFile"],
) {
  const kind = body.kind
  const taxClass =
    body.taxClass ||
    (kind === "THIRTEENTH_MONTH" ? "ANNUAL_BENEFIT" : "UNRESOLVED")
  if (
    kind !== "THIRTEENTH_MONTH" &&
    kind !== "FIXED_BONUS" &&
    kind !== "OTHER_EARNINGS"
  )
    fail(400, "Choose an earning classification.")
  if (
    taxClass !== "ANNUAL_BENEFIT" &&
    taxClass !== "SUPPLEMENTARY" &&
    taxClass !== "UNRESOLVED"
  )
    fail(400, "Choose a supported tax classification.")
  if (kind === "THIRTEENTH_MONTH" && taxClass !== "ANNUAL_BENEFIT")
    fail(400, "13th month pay uses the annual benefits exemption.")
  if (
    kind === "OTHER_EARNINGS" &&
    (taxClass !== "SUPPLEMENTARY" || body.taxTreatmentConfirmed !== true)
  )
    fail(400, "Confirm supplementary withholding treatment for other earnings.")
  if (kind === "OTHER_EARNINGS" && body.notWorkPremium !== true)
    fail(
      400,
      "Confirm this earning is not overtime, holiday premium, or night differential.",
    )
  const earningYear = body.earningYear ?? defaultYear
  if (
    typeof earningYear !== "number" ||
    !Number.isSafeInteger(earningYear) ||
    earningYear < 2000 ||
    earningYear > 2099
  )
    fail(400, "Provide the earning year.")
  const reference = text(
    body.reference || `AWARD-${randomUUID()}`,
    "an installment or award reference",
    100,
  ).toUpperCase()
  const decemberThrough = body.decemberEarnedThrough
  const decemberAmount = money(body.decemberEarnedAmount || "0")
  const decemberReference = body.decemberEarningsReference
  let decemberEarnings: Input["details"]["decemberEarnings"]
  if (decemberThrough || decemberReference || decemberAmount !== "0.00") {
    if (
      kind !== "THIRTEENTH_MONTH" ||
      typeof decemberThrough !== "string" ||
      !new RegExp(`^${earningYear}-12-(0[1-9]|1[0-9]|2[0-4])$`).test(
        decemberThrough,
      ) ||
      decemberThrough > manilaCalendarDay().toISOString().slice(0, 10) ||
      decemberAmount === "0.00"
    )
      fail(
        400,
        "Enter verified December earnings through an elapsed date on or before December 24.",
      )
    decemberEarnings = {
      through: decemberThrough,
      amount: decemberAmount,
      reference: text(
        decemberReference,
        "the verified December earnings evidence reference",
        500,
      ),
    }
  }
  const details: Input["details"] = {
    kind,
    ...(kind === "OTHER_EARNINGS"
      ? {
          earningName: text(body.earningName, "the earning name", 100),
          taxTreatmentConfirmed: true,
          notWorkPremium: true,
        }
      : {}),
    taxClass,
    earningYear,
    evidence: optionalText(
      body.evidence,
      "reviewer evidence covering eligibility, earnings and any prior external payments",
      1500,
    ),
    ...(evidenceFile ? { evidenceFile } : {}),
    sssEvidence: optionalText(body.sssEvidence, "SSS treatment evidence", 500),
    philHealthEvidence: optionalText(
      body.philHealthEvidence,
      "PhilHealth treatment evidence",
      500,
    ),
    pagIbigEvidence: optionalText(
      body.pagIbigEvidence,
      "Pag-IBIG treatment evidence",
      500,
    ),
    unchangedStatutoryBases: body.unchangedStatutoryBases === true,
    rankAndFile: body.rankAndFile === true,
    minimumServiceVerified: body.minimumServiceVerified === true,
    externalEarnings: optionalMoney(body.externalEarnings),
    integratedEarnings: optionalMoney(body.integratedEarnings),
    priorExternalInstallments: optionalMoney(body.priorExternalInstallments),
    ...(decemberEarnings ? { decemberEarnings } : {}),
    reconcilePriorInstallments:
      kind === "THIRTEENTH_MONTH" && body.reconcilePriorInstallments === true,
    amount: money(body.amount ?? "0"),
    correctsReference:
      body.correctsReference == null
        ? null
        : text(
            body.correctsReference,
            "the approved award reference",
            100,
          ).toUpperCase(),
  }
  if (kind !== "THIRTEENTH_MONTH" && new Prisma.Decimal(details.amount).lte(0))
    fail(400, "A one-time earning must have a positive amount.")
  if (details.correctsReference && !details.evidence && !details.evidenceFile)
    fail(400, "Provide supporting evidence for the correction.")
  if (kind === "THIRTEENTH_MONTH" && details.correctsReference)
    fail(
      400,
      "13th month reconciliation uses the existing annual installment history.",
    )
  return { kind, earningYear, reference, details }
}

export async function readPayrollBenefitEvidence(
  runId: string,
  employeeId: string,
  fileId: string,
) {
  const [file] = await getPrisma()!.$queryRaw<
    { name: string; mimeType: string; data: Uint8Array }[]
  >`
    SELECT f.name, f."mimeType", f.data FROM "PayrollBenefitEvidenceFile" f
    JOIN "PayrollBenefitInput" i ON i.id = f."inputId"
    WHERE i.id = ${fileId} AND i."runId" = ${runId} AND i."employeeId" = ${employeeId}
  `
  if (!file) fail(404, "Supporting evidence file was not found.")
  return file
}

export function listPayrollBenefits(runId: string, employeeId: string) {
  return getPrisma()!.$queryRaw`
    SELECT id, reference, revision, details, "recordedById", "recordedAt"
    FROM "PayrollBenefitInput" WHERE "runId" = ${runId} AND "employeeId" = ${employeeId}
    ORDER BY reference, revision DESC
  `
}

export async function listEmployeePayrollBenefits(
  employeeId: string,
  page: number,
) {
  const result = await paginate(page, {
    rows: (db, window) =>
      db.payrollBenefitInput.findMany({
        where: { employeeId },
        orderBy: [{ recordedAt: "desc" }, { id: "desc" }],
        ...window,
        select: {
          id: true,
          reference: true,
          revision: true,
          recordedAt: true,
          details: true,
          run: {
            select: {
              id: true,
              reference: true,
              period: { select: { cutoffLabel: true } },
            },
          },
        },
      }),
    count: (db) => db.payrollBenefitInput.count({ where: { employeeId } }),
  })
  return {
    ...result,
    rows: result.rows.map((row) => {
      const details =
        row.details &&
        typeof row.details === "object" &&
        !Array.isArray(row.details)
          ? row.details
          : {}
      return {
        id: row.id,
        reference: row.reference,
        revision: row.revision,
        recordedAt: row.recordedAt,
        run: row.run,
        evidenceFile: details.evidenceFile ?? null,
        kind: typeof details.kind === "string" ? details.kind : "",
        earningName:
          typeof details.earningName === "string" ? details.earningName : null,
        amount: typeof details.amount === "string" ? details.amount : null,
      }
    }),
  }
}

function latestInputs(tx: Tx, runId: string) {
  return tx.$queryRaw<Input[]>`
    SELECT DISTINCT ON ("employeeId", reference) id, "employeeId", reference, details, "recordedById"
    FROM "PayrollBenefitInput" WHERE "runId" = ${runId}
    ORDER BY "employeeId", reference, revision DESC
  `
}

async function benefitPlan(
  tx: Tx,
  run: Run,
  input: Input,
  currentBase: Prisma.Decimal,
) {
  const { employeeId, reference, details } = input
  const { kind, earningYear } = details
  if (
    details.taxClass === "UNRESOLVED" ||
    !details.taxClass ||
    (!details.evidence && !details.evidenceFile) ||
    !details.sssEvidence ||
    !details.philHealthEvidence ||
    !details.pagIbigEvidence ||
    (kind === "THIRTEENTH_MONTH" &&
      (!details.externalEarnings ||
        !details.integratedEarnings ||
        !details.priorExternalInstallments ||
        (run.period.isBenefitRelease && !details.decemberEarnings)))
  )
    fail(
      409,
      "Earning evidence and financial treatment require verification before payroll can be calculated.",
    )
  if (!details.unchangedStatutoryBases)
    fail(
      409,
      "This benefit requires authorized contribution review for SSS, PhilHealth and Pag-IBIG.",
    )
  const claims = await tx.$queryRaw<
    {
      reference: string
      kind: string
      earningYear: number
      amount: Prisma.Decimal
      priorExternal: string
      componentId: string
    }[]
  >`
    SELECT c.reference, c.kind, c."earningYear", c.amount, c."componentId", i.details->>'priorExternalInstallments' AS "priorExternal"
    FROM "PayrollBenefitClaim" c JOIN "PayrollBenefitInput" i ON i.id = c."inputId"
    WHERE c."employeeId" = ${employeeId}
      AND (c.reference = ${reference} OR c.reference = ${details.correctsReference} OR (c."earningYear" = ${earningYear} AND c.kind = 'THIRTEENTH_MONTH'))
  `
  if (claims.some((claim) => claim.reference === reference))
    fail(409, "This installment or award is already approved.")
  if (
    details.correctsReference &&
    !claims.some(
      (claim) =>
        claim.reference === details.correctsReference &&
        claim.kind === kind &&
        claim.earningYear === earningYear,
    )
  )
    fail(
      409,
      "The linked approved award was not found for this employee and year.",
    )
  const metadata = {
    benefitInputId: input.id,
    benefitKind: kind,
    benefitTaxClass: details.taxClass,
    earningYear,
    reference,
    correctsReference: details.correctsReference,
    benefitEvidence: details.evidence || details.evidenceFile?.name || "",
    sssEvidence: details.sssEvidence,
    philHealthEvidence: details.philHealthEvidence,
    pagIbigEvidence: details.pagIbigEvidence,
    eligibleEarnings: null as string | null,
    previousInstallments: null as string | null,
    entitlement: details.amount,
    earningsSourceIds: null as string | null,
  }
  if (kind !== "THIRTEENTH_MONTH")
    return {
      amount: details.amount,
      metadata: {
        ...metadata,
        ...(kind === "OTHER_EARNINGS"
          ? {
              earningName: details.earningName,
              taxTreatmentConfirmed: details.taxTreatmentConfirmed,
              notWorkPremium: details.notWorkPremium,
            }
          : {}),
      },
    }

  const yearStart = new Date(Date.UTC(earningYear, 0, 1))
  const employment = await tx.payrollEmploymentPeriod.findMany({
    where: {
      employeeId,
      startDate: { lte: run.period.endDate },
      OR: [
        { lastEmployedDate: null },
        { lastEmployedDate: { gte: yearStart } },
      ],
    },
    select: {
      id: true,
      startDate: true,
      lastEmployedDate: true,
      verifiedAt: true,
      verifiedById: true,
    },
    orderBy: { id: "asc" },
  })
  if (
    !employment.length ||
    employment.some((span) => !span.verifiedAt || !span.verifiedById) ||
    !details.rankAndFile ||
    !details.minimumServiceVerified
  )
    fail(
      409,
      "Verify rank-and-file status, qualifying service and employment history.",
    )
  const earlier = {
    startDate: { gte: yearStart, lt: run.period.startDate },
    endDate: { lt: run.period.startDate },
  }
  if (
    await tx.payrollRun.findFirst({
      where: {
        status: { not: "APPROVED" },
        period: earlier,
        OR: employment.map((span) => ({
          period: {
            endDate: { gte: span.startDate },
            ...(span.lastEmployedDate
              ? { startDate: { lte: span.lastEmployedDate } }
              : {}),
          },
        })),
      },
      select: { id: true },
    })
  )
    fail(
      409,
      "Resolve earlier payroll runs before calculating the annual entitlement.",
    )

  const lines = await tx.payrollRunItemComponent.findMany({
    where: {
      componentType: "BASE_EARNING",
      status: "CALCULATED",
      amount: { not: null },
      item: {
        employeeId,
        calculation: {
          ...approvedSnapshotWhere,
          run: { status: "APPROVED", period: earlier },
        },
      },
    },
    select: {
      id: true,
      amount: true,
      item: {
        select: {
          calculation: {
            select: {
              run: {
                select: {
                  period: { select: { startDate: true, endDate: true } },
                },
              },
            },
          },
        },
      },
    },
    orderBy: { id: "asc" },
  })
  const december = details.decemberEarnings
  if (december) {
    const end = new Date(december.through)
    const start = run.period.isBenefitRelease
      ? run.period.startDate
      : new Date(run.period.endDate.getTime() + 86_400_000)
    if (
      start > end ||
      start.getUTCMonth() !== 11 ||
      (run.period.isBenefitRelease && end > run.period.endDate) ||
      !employment.some(
        (span) =>
          span.startDate <= start &&
          (!span.lastEmployedDate || span.lastEmployedDate >= end),
      ) ||
      (await tx.payrollRunItem.findFirst({
        where: {
          employeeId,
          calculation: {
            ...approvedSnapshotWhere,
            run: {
              status: "APPROVED",
              period: { startDate: { lte: end }, endDate: { gte: start } },
            },
          },
          components: {
            some: { componentType: "BASE_EARNING", status: "CALCULATED" },
          },
        },
        select: { id: true },
      }))
    )
      fail(
        409,
        "December earnings evidence must cover an employed interval after this cutoff without overlapping approved salary.",
      )
  }
  if (
    lines.some((line) => {
      const period = line.item.calculation.run.period
      return !employment.some(
        (span) =>
          span.startDate <= period.endDate &&
          (!span.lastEmployedDate || span.lastEmployedDate >= period.startDate),
      )
    })
  )
    fail(
      409,
      "An approved salary source falls outside the verified employment history.",
    )
  const externalPrior = new Prisma.Decimal(details.priorExternalInstallments)
  if (claims.some((claim) => externalPrior.lt(claim.priorExternal)))
    fail(
      409,
      "Verified external installments cannot be reduced after approval.",
    )
  const approved = sum(claims.map((claim) => claim.amount))
  const approvedLines = await tx.payrollRunItemComponent.findMany({
    where: { id: { in: claims.map((claim) => claim.componentId) } },
    select: {
      id: true,
      amount: true,
      metadata: true,
      item: {
        select: {
          netAmount: true,
          verifiedSettlements: { select: verifiedSettlementSelect },
        },
      },
    },
    orderBy: { id: "asc" },
  })
  for (const priorLine of approvedLines) {
    const metadata = priorLine.metadata as {
      decemberEarningsEvidence?: string
    } | null
    if (!metadata?.decemberEarningsEvidence) continue
    const prior = JSON.parse(metadata.decemberEarningsEvidence) as {
      from: string
      through: string
    }
    const coverage = lines.map((line) => line.item.calculation.run.period)
    if (currentBase.gt(0) && run.period.endDate <= manilaCalendarDay())
      coverage.push(run.period)
    let covered = true
    for (
      const day = new Date(prior.from);
      day <= new Date(prior.through);
      day.setUTCDate(day.getUTCDate() + 1)
    ) {
      if (
        !coverage.some(
          (period) => period.startDate <= day && period.endDate >= day,
        )
      ) {
        covered = false
        break
      }
    }
    if (december || !covered || run.period.endDate < new Date(prior.through))
      fail(
        409,
        "Finalize the earnings used for the original December release before reconciling it.",
      )
  }
  const heldPayments = approvedLines.length
    ? await unresolvedTaxPaymentIds(tx, { employeeId, year: earningYear })
    : undefined
  const installmentBalances = approvedLines.map((line) => ({
    componentId: line.id,
    gross: line.amount?.toFixed(2) ?? null,
    ...approvedBenefitPayment(
      line.item.netAmount,
      line.item.verifiedSettlements,
      heldPayments,
    ),
  }))
  if (
    details.reconcilePriorInstallments &&
    (approvedLines.length !== claims.length ||
      installmentBalances.some(
        (entry) => entry.gross === null || entry.state === "REVIEW_REQUIRED",
      ))
  )
    fail(
      409,
      "Resolve inconsistent prior installment payment evidence before approval.",
    )
  const paidThroughSettledRuns = sum(
    installmentBalances.flatMap((line) =>
      line.attributed && line.gross ? [line.gross] : [],
    ),
  )
  const previous = approved.plus(externalPrior)
  const earnings = sum(lines.map((line) => line.amount!))
    .plus(currentBase)
    .plus(details.externalEarnings)
    .plus(details.integratedEarnings)
    .plus(december?.amount ?? "0")
  const entitlement = thirteenthMonthEntitlement(earnings)
  const payable = entitlement.minus(previous)
  if (payable.lt(0))
    fail(
      409,
      "Paid and reserved installments exceed the calculated entitlement. Reconcile before approving another payment.",
    )
  if (
    payable.isZero() &&
    !(details.reconcilePriorInstallments && claims.length)
  )
    fail(
      409,
      approved.gt(paidThroughSettledRuns)
        ? "Settle or reconcile the existing approved installment. It remains reserved against duplicate approval."
        : "No uncommitted 13th month entitlement is available.",
    )
  return {
    amount: payable.toFixed(2),
    metadata: {
      ...metadata,
      eligibleEarnings: earnings.toFixed(2),
      previousInstallments: previous.toFixed(2),
      approvedInstallments: approved.toFixed(2),
      paidInstallments: paidThroughSettledRuns.plus(externalPrior).toFixed(2),
      reservedInstallments: approved.minus(paidThroughSettledRuns).toFixed(2),
      ...(details.reconcilePriorInstallments
        ? {
            priorInstallmentBalances: JSON.stringify(installmentBalances),
            installmentReconciliationOnly: payable.isZero(),
          }
        : {}),
      entitlement: entitlement.toFixed(2),
      ...(december
        ? {
            decemberEarnedThrough: december.through,
            decemberEarningsEvidence: JSON.stringify({
              ...december,
              from: (run.period.isBenefitRelease
                ? run.period.startDate
                : new Date(run.period.endDate.getTime() + 86_400_000)
              )
                .toISOString()
                .slice(0, 10),
            }),
          }
        : {}),
      ...(claims.length
        ? {
            priorInstallmentComponentIds: JSON.stringify(
              claims.map((claim) => claim.componentId).sort(),
            ),
          }
        : {}),
      earningsSourceIds: JSON.stringify({
        lines: lines.map((line) => line.id),
        employment,
      }),
    },
  }
}

export async function applyPayrollBenefits(
  tx: Tx,
  run: Run,
  results: PayrollEmployeeCalculationResult[],
) {
  const inputs = await latestInputs(tx, run.id)
  for (const input of inputs) {
    const item = results.find(
      (result) => result.employee.id === input.employeeId,
    )
    if (!item)
      fail(
        409,
        "A benefit recipient is outside this payroll run. Review the employee’s final pay.",
      )
    if (
      item.status !== "CALCULATED" ||
      item.grossAmount === null ||
      item.netAmount === null
    )
      continue
    try {
      if (
        input.details.kind === "THIRTEENTH_MONTH" &&
        inputs.filter(
          (entry) =>
            entry.employeeId === input.employeeId &&
            entry.details.kind === "THIRTEENTH_MONTH",
        ).length > 1
      )
        fail(409, "Use one 13th month installment per employee per run.")
      const base = sum(
        item.components.flatMap((line) =>
          line.componentType === "BASE_EARNING" && line.amount
            ? [line.amount]
            : [],
        ),
      )
      const plan = await benefitPlan(tx, run, input, base)
      item.grossAmount = new Prisma.Decimal(item.grossAmount)
        .plus(plan.amount)
        .toFixed(2)
      item.netAmount = new Prisma.Decimal(item.netAmount)
        .plus(plan.amount)
        .toFixed(2)
      item.components.push({
        componentType: plan.amount === "0.00" ? "DEDUCTION" : "ALLOWANCE",
        status: "CALCULATED",
        sourceId: input.id,
        name:
          plan.amount === "0.00"
            ? "13th month installment reconciliation"
            : input.details.kind === "THIRTEENTH_MONTH"
              ? "13th month pay"
              : input.details.kind === "OTHER_EARNINGS"
                ? input.details.earningName!
                : "Fixed one-time bonus",
        amount: plan.amount,
        metadata: plan.metadata,
      })
    } catch (error) {
      if (
        !(error instanceof Error) ||
        !("status" in error) ||
        error.status !== 409
      )
        throw error
      item.status = "BLOCKED"
      item.grossAmount = item.netAmount = item.deductionsAmount = null
      item.blocks.push({
        code: "BENEFIT_REVIEW_REQUIRED",
        message: error.message,
      })
    }
  }
}

export async function revalidatePayrollBenefits(
  tx: Tx,
  run: Run,
  calculationId: string,
  approverId: string | null,
) {
  const inputs = await latestInputs(tx, run.id)
  if (!inputs.length) return
  const items = await tx.payrollRunItem.findMany({
    where: { calculationId },
    include: { components: true },
  })
  for (const input of inputs) {
    if (input.recordedById === approverId)
      fail(
        403,
        "An independent administrator must approve the benefit evidence.",
      )
    const item = items.find((row) => row.employeeId === input.employeeId)
    const line = item?.components.find(
      (component) => component.sourceId === input.id,
    )
    const metadata = line?.metadata as
      Record<string, unknown> | null | undefined
    if (!line || metadata?.benefitInputId !== input.id)
      fail(409, "Benefit evidence changed. Recalculate payroll.")
    const base = sum(
      item!.components.flatMap((component) =>
        component.componentType === "BASE_EARNING" && component.amount
          ? [component.amount]
          : [],
      ),
    )
    const plan = await benefitPlan(tx, run, input, base)
    if (
      !line.amount?.eq(plan.amount) ||
      Object.entries(plan.metadata).some(
        ([key, value]) => metadata[key] !== value,
      )
    )
      fail(409, "Annual earnings or benefits changed. Recalculate payroll.")
    if (approverId && line.amount!.gt(0)) {
      const inserted = await tx.$executeRaw`
        INSERT INTO "PayrollBenefitClaim" ("inputId", "employeeId", "componentId", "earningYear", kind, reference, amount, "correctsReference")
        VALUES (${input.id}, ${input.employeeId}, ${line.id}, ${input.details.earningYear},
          ${input.details.kind}, ${input.reference}, ${plan.amount}::decimal, ${input.details.correctsReference})
        ON CONFLICT DO NOTHING
      `
      if (inserted !== 1) fail(409, "This benefit was already approved.")
    }
  }
}
