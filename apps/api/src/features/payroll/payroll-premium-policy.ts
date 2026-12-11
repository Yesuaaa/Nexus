import { lockPayrollPremiumSources } from "../../shared/db/locks.js"
import { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { fail } from "../../shared/http-error.js"
import { createManagementOperation } from "../../shared/management-history.js"
import { isPlainObject, isRecordId } from "../../shared/validation.js"
import type { AuthContext } from "../auth/auth.middleware.js"
import { writeWorkforceManagementChange } from "../employees/workforce-management-history.js"
import { manilaToday } from "./payroll.service.js"

// Minimum reference factors for covered employees, not active company settings.
export const premiumClassifications = {
  ORDINARY: ["1.00", "1.25"],
  REST_DAY: ["1.30", "1.69"],
  SPECIAL_DAY: ["1.30", "1.69"],
  SPECIAL_DAY_REST: ["1.50", "1.95"],
  REGULAR_HOLIDAY: ["2.00", "2.60"],
  REGULAR_HOLIDAY_REST: ["2.60", "3.38"],
  DOUBLE_REGULAR: ["3.00", "3.90"],
  DOUBLE_REGULAR_REST: ["3.90", "5.07"],
  DOUBLE_SPECIAL: ["1.50", "1.95"],
  DOUBLE_SPECIAL_REST: ["1.95", "2.535"],
} as const

const classifications = Object.keys(premiumClassifications)
const groups = ["MONTHLY", "DAILY", "HOURLY"]
const earningIdentities = [
  "OVERTIME",
  "REGULAR_HOLIDAY_PREMIUM",
  "SPECIAL_NON_WORKING_HOLIDAY_PREMIUM",
  "SPECIAL_WORKING_DAY_TREATMENT",
  "REST_DAY_PREMIUM",
  "NIGHT_DIFFERENTIAL",
  "ADDITIONAL_BASIC_COMPENSATION",
  "ORDINARY_WORK",
]
const treatmentDimensions = [
  "gross",
  "sss",
  "philhealth",
  "pagibig",
  "withholding",
  "regularOrSupplementary",
  "minimumWageEarner",
  "thirteenthMonth",
] as const
export function financialRules(
  value: unknown,
): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined
  if (!Array.isArray(value) || value.length > 200)
    fail(400, "Enter valid premium financial treatment rules")
  const seen = new Set<string>()
  return value.map((rule) => {
    if (
      !isPlainObject(rule) ||
      typeof rule.identity !== "string" ||
      !earningIdentities.includes(rule.identity) ||
      typeof rule.workClassification !== "string" ||
      ![...classifications, "SPECIAL_WORKING_DAY"].includes(
        rule.workClassification,
      ) ||
      typeof rule.payBasis !== "string" ||
      !groups.includes(rule.payBasis) ||
      !isPlainObject(rule.treatments) ||
      !isPlainObject(rule.references)
    )
      fail(400, "Enter a valid premium financial treatment rule")
    const key = `${rule.identity}\0${rule.workClassification}\0${rule.payBasis}`
    if (seen.has(key)) fail(400, "Duplicate premium financial treatment rule")
    seen.add(key)
    const treatments: Record<string, string> = {},
      references: Record<string, string> = {}
    for (const dimension of treatmentDimensions) {
      const treatment = rule.treatments[dimension]
      const allowed =
        dimension === "regularOrSupplementary"
          ? ["REGULAR", "SUPPLEMENTARY", "EXEMPT", "UNRESOLVED"]
          : ["INCLUDED", "EXCLUDED", "UNRESOLVED"]
      if (typeof treatment !== "string" || !allowed.includes(treatment))
        fail(400, `Select a valid ${dimension} premium treatment`)
      const reference = rule.references[dimension]
      if (
        treatment !== "UNRESOLVED" &&
        (typeof reference !== "string" ||
          reference.trim().length < 5 ||
          reference.length > 500 ||
          reference.includes("\0"))
      )
        fail(400, `Record the ${dimension} treatment evidence`)
      treatments[dimension] = treatment
      if (typeof reference === "string")
        references[dimension] = reference.trim()
    }
    return {
      identity: rule.identity,
      workClassification: rule.workClassification,
      payBasis: rule.payBasis,
      treatments,
      references,
    }
  })
}
const decimalPattern = /^\d{1,4}(?:\.\d{1,4})?$/
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/
function coversNightMinimum(start: string, end: string) {
  const minute = (time: string) =>
    Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
  const from = minute(start)
  const duration = (minute(end) - from + 1440) % 1440
  return [1320, 1439, 0, 359].every(
    (point) => (point - from + 1440) % 1440 < duration,
  )
}

function optionalDecimal(
  value: unknown,
  max: number,
  scale: number,
  allowZero = false,
) {
  if (value === null || value === undefined || value === "") return null
  if (typeof value !== "string" || !decimalPattern.test(value))
    fail(400, "Enter a valid decimal value")
  const number = new Prisma.Decimal(value)
  if (
    number.lt(0) ||
    (!allowZero && number.isZero()) ||
    number.gt(max) ||
    number.decimalPlaces() > scale
  )
    fail(400, "A policy value is outside its permitted range")
  return number
}

function inputPolicy(body: unknown) {
  if (!isPlainObject(body)) fail(400, "Enter a premium pay policy")
  const {
    previousId,
    name,
    effectiveFrom,
    reason,
    enabled,
    eligibilityGroups,
    eligibilityNotes,
    coverageConfirmed,
    policyReference,
    monthlyAnnualDays,
    monthlyNormalHours,
    dailyNormalHours,
    monthlyOvertimeThresholdMinutes,
    dailyOvertimeThresholdMinutes,
    hourlyOvertimeThresholdMinutes,
    nightEnabled,
    nightPercent,
    nightStart,
    nightEnd,
    rules,
    financialTreatmentRules,
  } = body
  if (
    previousId !== null &&
    previousId !== undefined &&
    !isRecordId(previousId)
  )
    fail(400, "Invalid previous policy")
  if (typeof name !== "string" || !name.trim() || name.trim().length > 120)
    fail(400, "Enter a policy name")
  if (
    typeof reason !== "string" ||
    reason.trim().length < 3 ||
    reason.trim().length > 500
  )
    fail(400, "Enter a change reason")
  if (
    typeof effectiveFrom !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(effectiveFrom) ||
    !Number.isFinite(Date.parse(effectiveFrom)) ||
    new Date(effectiveFrom).toISOString().slice(0, 10) !== effectiveFrom
  )
    fail(400, "Enter a valid effective date")
  if (
    typeof enabled !== "boolean" ||
    typeof nightEnabled !== "boolean" ||
    typeof coverageConfirmed !== "boolean"
  )
    fail(400, "Invalid policy switches")
  if (
    !Array.isArray(eligibilityGroups) ||
    eligibilityGroups.some(
      (group) => typeof group !== "string" || !groups.includes(group),
    ) ||
    new Set(eligibilityGroups).size !== eligibilityGroups.length
  )
    fail(400, "Invalid employee eligibility groups")
  if (typeof eligibilityNotes !== "string" || eligibilityNotes.length > 1000)
    fail(400, "Enter valid employee eligibility criteria")
  if (typeof policyReference !== "string" || policyReference.length > 500)
    fail(400, "Invalid policy reference")
  function threshold(value: unknown) {
    if (value === null || value === undefined || value === "") return null
    if (
      typeof value !== "number" ||
      !Number.isInteger(value) ||
      value < 1 ||
      value > 1440
    )
      fail(400, "Enter a valid overtime threshold in minutes")
    return value
  }
  if (!Array.isArray(rules) || rules.length > classifications.length)
    fail(400, "Invalid premium rate rules")
  const seen = new Set<string>()
  const rateRules = rules.map((rule: unknown) => {
    if (
      !isPlainObject(rule) ||
      typeof rule.classification !== "string" ||
      !classifications.includes(rule.classification) ||
      seen.has(rule.classification)
    )
      fail(400, "Invalid or duplicate work classification")
    seen.add(rule.classification)
    return {
      classification: rule.classification,
      firstHours: optionalDecimal(rule.firstHours, 100, 4),
      overtime: optionalDecimal(rule.overtime, 100, 4),
    }
  })
  const start =
    nightStart === "" || nightStart === null || nightStart === undefined
      ? null
      : nightStart
  const end =
    nightEnd === "" || nightEnd === null || nightEnd === undefined
      ? null
      : nightEnd
  if (
    (start !== null &&
      (typeof start !== "string" || !timePattern.test(start))) ||
    (end !== null && (typeof end !== "string" || !timePattern.test(end))) ||
    (start !== null && end !== null && start === end)
  )
    fail(400, "Enter a valid night shift time range")
  return {
    previousId: previousId ?? null,
    name: name.trim(),
    effectiveFrom: new Date(`${effectiveFrom}T00:00:00Z`),
    reason: reason.trim(),
    enabled,
    eligibilityGroups: eligibilityGroups as string[],
    eligibilityNotes: eligibilityNotes.trim(),
    coverageConfirmed,
    policyReference: policyReference.trim(),
    monthlyAnnualDays: optionalDecimal(monthlyAnnualDays, 366, 3),
    monthlyNormalHours: optionalDecimal(monthlyNormalHours, 24, 2),
    dailyNormalHours: optionalDecimal(dailyNormalHours, 24, 2),
    monthlyOvertimeThresholdMinutes: threshold(monthlyOvertimeThresholdMinutes),
    dailyOvertimeThresholdMinutes: threshold(dailyOvertimeThresholdMinutes),
    hourlyOvertimeThresholdMinutes: threshold(hourlyOvertimeThresholdMinutes),
    nightEnabled,
    nightPercent: optionalDecimal(nightPercent, 9999, 3, true),
    nightStart: start as string | null,
    nightEnd: end as string | null,
    rules: rateRules,
    financialTreatmentRules: financialRules(financialTreatmentRules),
  }
}

type Policy = Prisma.PayrollPremiumPolicyGetPayload<{
  include: { rules: true }
}>
function requireComplete(policy: Policy) {
  if (
    !policy.coverageConfirmed ||
    !policy.eligibilityNotes ||
    !policy.policyReference ||
    !policy.eligibilityGroups.length
  )
    fail(
      409,
      "Confirm coverage, eligible groups and the policy reference before review",
    )
  if (
    (policy.eligibilityGroups.includes("MONTHLY") &&
      (!policy.monthlyAnnualDays || !policy.monthlyNormalHours)) ||
    (policy.eligibilityGroups.includes("DAILY") && !policy.dailyNormalHours)
  )
    fail(409, "Complete the applicable hourly-rate derivation policies")
  if (policy.rules.length !== classifications.length)
    fail(409, "Complete every premium rate classification")
  for (const rule of policy.rules) {
    const minimum =
      premiumClassifications[
        rule.classification as keyof typeof premiumClassifications
      ]
    if (
      !minimum ||
      !rule.firstHours ||
      !rule.overtime ||
      rule.firstHours.lt(minimum[0]) ||
      rule.overtime.lt(minimum[1])
    )
      fail(
        409,
        "Review all first-hours and overtime rates against the applicable minimums",
      )
  }
  if (
    policy.nightEnabled &&
    (!policy.nightPercent ||
      policy.nightPercent.lt(10) ||
      !policy.nightStart ||
      !policy.nightEnd ||
      !coversNightMinimum(policy.nightStart, policy.nightEnd))
  )
    fail(
      409,
      "Complete the night differential and review its minimum and hours",
    )
}

async function audit(
  tx: Prisma.TransactionClient,
  auth: AuthContext,
  id: string,
  previousId: string | null,
  reason: string,
) {
  await writeWorkforceManagementChange(tx, createManagementOperation(auth), {
    action: "VERSION_CREATED",
    subjectType: "PAYROLL_CONFIGURATION",
    origin: "PAYROLL_MANAGEMENT",
    subjectId: id,
    changedFields: ["previousVersionId", "versionId", "reason"],
    changes: { previousVersionId: previousId, versionId: id, reason },
  })
}

export async function listPremiumPolicies() {
  const rows = await getPrisma()!.payrollPremiumPolicy.findMany({
    include: { rules: { orderBy: { classification: "asc" } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  })
  const today = manilaToday()
  const current =
    rows
      .filter((row) => row.status === "ACTIVE" && row.effectiveFrom <= today)
      .sort(
        (a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime(),
      )[0] ?? null
  return { current, rows }
}

export async function createPremiumPolicy(auth: AuthContext, body: unknown) {
  const { rules, ...input } = inputPolicy(body)
  return getPrisma()!.$transaction(async (tx) => {
    await lockPayrollPremiumSources(tx, "source")
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848243, 1)`
    if (
      input.previousId &&
      !(await tx.payrollPremiumPolicy.findUnique({
        where: { id: input.previousId },
        select: { id: true },
      }))
    )
      fail(404, "Previous premium policy not found")
    const policy = await tx.payrollPremiumPolicy.create({
      data: { ...input, createdBy: auth.user.id, rules: { create: rules } },
      include: { rules: true },
    })
    await audit(tx, auth, policy.id, input.previousId, input.reason)
    return policy
  })
}

export async function advancePremiumPolicy(
  auth: AuthContext,
  id: string,
  action: "review" | "activate",
) {
  if (!isRecordId(id)) fail(400, "Invalid premium policy reference")
  return getPrisma()!.$transaction(async (tx) => {
    await lockPayrollPremiumSources(tx, "source")
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(848243, 1)`
    const policy = await tx.payrollPremiumPolicy.findUnique({
      where: { id },
      include: { rules: true },
    })
    if (!policy) fail(404, "Premium policy not found")
    if (policy.status !== (action === "review" ? "DRAFT" : "REVIEWED"))
      fail(409, "This policy is not in the expected review state")
    if (
      action === "review" &&
      policy.financialTreatmentRules !== null &&
      policy.createdBy === auth.user.id
    )
      fail(
        403,
        "A different authorized administrator must review premium financial treatments",
      )
    requireComplete(policy)
    if (action === "activate") {
      if (policy.effectiveFrom < manilaToday())
        fail(409, "An activated policy cannot start in the past")
      const latest = await tx.payrollPremiumPolicy.findFirst({
        where: { status: "ACTIVE" },
        orderBy: { effectiveFrom: "desc" },
      })
      if (latest && policy.effectiveFrom <= latest.effectiveFrom)
        fail(409, "An active policy already exists on or after this date")
      if (latest) {
        let ancestor = policy.previousId
        const visited = new Set<string>()
        while (ancestor && ancestor !== latest.id && !visited.has(ancestor)) {
          visited.add(ancestor)
          const prior: { previousId: string | null } | null =
            await tx.payrollPremiumPolicy.findUnique({
              where: { id: ancestor },
              select: { previousId: true },
            })
          ancestor = prior?.previousId ?? null
        }
        if (ancestor !== latest.id)
          fail(
            409,
            "The active premium policy changed. Create a revision from the latest policy",
          )
      }
    }
    const updated = await tx.payrollPremiumPolicy.update({
      where: { id },
      data:
        action === "review"
          ? {
              status: "REVIEWED",
              reviewedBy: auth.user.id,
              reviewedAt: new Date(),
            }
          : {
              status: "ACTIVE",
              activatedBy: auth.user.id,
              activatedAt: new Date(),
            },
      include: { rules: true },
    })
    await audit(
      tx,
      auth,
      id,
      policy.previousId,
      `${action === "review" ? "Reviewed" : "Activated"} premium policy: ${policy.reason}`.slice(
        0,
        500,
      ),
    )
    return updated
  })
}
