import { lockPayrollPremiumSources } from "../../shared/db/locks.js"
import { randomUUID } from "node:crypto"
import { getPrisma } from "../../lib/db.js"
import { fail } from "../../shared/http-error.js"
import { isPlainObject, isRecordId } from "../../shared/validation.js"
import { createManagementOperation } from "../../shared/management-history.js"
import type { AuthContext } from "../auth/auth.middleware.js"
import { writeWorkforceManagementChange } from "../employees/workforce-management-history.js"
import { manilaToday } from "./payroll.service.js"
import {
  classifyWorkInterval,
  type WorkClassificationInput,
} from "./payroll-work-classification.js"
import type { Prisma } from "../../generated/prisma/client.js"

function field(
  body: Record<string, unknown>,
  key: string,
  max: number,
  optional = false,
) {
  const value = body[key]
  if (
    typeof value !== "string" ||
    value.trim().length > max ||
    (!optional && !value.trim())
  )
    fail(400, `Invalid ${key}`)
  return value.trim()
}
function date(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value
  )
    fail(400, "Invalid date")
  return new Date(value)
}
function object(body: unknown) {
  if (!isPlainObject(body)) fail(400, "Invalid request")
  return body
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

export async function listEligibility() {
  const db = getPrisma()!
  const [profiles, employees, assignments] = await Promise.all([
    db.payrollPremiumEligibilityProfile.findMany({
      orderBy: { createdAt: "desc" },
    }),
    db.employee.findMany({
      select: {
        id: true,
        employeeId: true,
        fullName: true,
        employmentType: true,
        status: true,
        position: true,
        department: { select: { name: true } },
      },
      orderBy: { fullName: "asc" },
    }),
    db.payrollPremiumEligibilityAssignment.findMany({
      include: { profile: true },
      orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
    }),
  ])
  return { profiles, employees, assignments }
}
export async function createEligibilityProfile(
  auth: AuthContext,
  input: unknown,
) {
  const body = object(input)
  const name = field(body, "name", 120),
    eligibility = field(body, "eligibility", 16),
    legalReference = field(body, "legalReference", 500, true),
    reason = field(body, "reason", 500)
  if (
    !["ELIGIBLE", "INELIGIBLE", "UNCONFIRMED"].includes(eligibility) ||
    typeof body.legallyConfirmed !== "boolean"
  )
    fail(400, "Invalid eligibility")
  if (
    body.legallyConfirmed &&
    (!legalReference || eligibility === "UNCONFIRMED")
  )
    fail(400, "A confirmed determination requires a reference and result")
  const policyId = body.policyId ? field(body, "policyId", 100) : null
  if (eligibility === "ELIGIBLE" && body.legallyConfirmed && !policyId)
    fail(400, "Select the applicable active premium policy")
  return getPrisma()!.$transaction(async (tx) => {
    await lockPayrollPremiumSources(tx, "source")
    if (
      policyId &&
      !(await tx.payrollPremiumPolicy.findFirst({
        where: { id: policyId, status: "ACTIVE" },
      }))
    )
      fail(400, "Select an active premium policy")
    const row = await tx.payrollPremiumEligibilityProfile.create({
      data: {
        name,
        eligibility,
        legalReference,
        legallyConfirmed: body.legallyConfirmed as boolean,
        policyId,
        createdBy: auth.user.id,
      },
    })
    await audit(tx, auth, row.id, null, reason)
    return row
  })
}
export async function assignEligibility(
  auth: AuthContext,
  employeeId: string,
  input: unknown,
) {
  const body = object(input),
    profileId = field(body, "profileId", 100),
    locationCode = field(body, "locationCode", 80).toUpperCase(),
    effectiveFrom = date(body.effectiveFrom),
    reason = field(body, "reason", 500)
  if (!isRecordId(employeeId) || !isRecordId(profileId))
    fail(400, "Invalid employee or profile")
  if (effectiveFrom < manilaToday())
    fail(400, "Assignments cannot start in the past")
  return getPrisma()!.$transaction(async (tx) => {
    await lockPayrollPremiumSources(tx, "source")
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${employeeId}), 848244)`
    if (
      !(await tx.employee.findUnique({
        where: { id: employeeId },
        select: { id: true },
      }))
    )
      fail(404, "Employee not found")
    const profile = await tx.payrollPremiumEligibilityProfile.findUnique({
      where: { id: profileId },
      include: { policy: true },
    })
    if (!profile) fail(404, "Eligibility profile not found")
    if (profile.policy && profile.policy.effectiveFrom > effectiveFrom)
      fail(400, "Policy is not effective on the assignment date")
    const previous = await tx.payrollPremiumEligibilityAssignment.findFirst({
      where: { employeeId },
      orderBy: { effectiveFrom: "desc" },
    })
    if (previous && previous.effectiveFrom >= effectiveFrom)
      fail(409, "Assignment must start after the latest assignment")
    const row = await tx.payrollPremiumEligibilityAssignment.create({
      data: {
        employeeId,
        profileId,
        locationCode,
        effectiveFrom,
        reason,
        createdBy: auth.user.id,
      },
      include: { profile: true },
    })
    await audit(tx, auth, row.id, previous?.id ?? null, reason)
    return row
  })
}

export async function listHolidays(
  db: Prisma.TransactionClient = getPrisma()!,
) {
  const [revisions, coverage] = await Promise.all([
    db.payrollHolidayRevision.findMany({
      orderBy: [{ holidayId: "asc" }, { revision: "desc" }],
    }),
    db.payrollHolidayCoverage.findMany({
      orderBy: [{ year: "desc" }, { locationCode: "asc" }],
    }),
  ])
  return { revisions, coverage }
}
export async function saveHoliday(auth: AuthContext, input: unknown) {
  const body = object(input),
    holidayId = body.holidayId ? field(body, "holidayId", 100) : randomUUID(),
    name = field(body, "name", 120),
    holidayDate = date(body.holidayDate),
    classification = field(body, "classification", 32),
    description = field(body, "description", 1000, true),
    scope = field(body, "scope", 16),
    locationCode = field(body, "locationCode", 80).toUpperCase(),
    source = field(body, "source", 500),
    reason = field(body, "reason", 500)
  if (
    ![
      "REGULAR",
      "SPECIAL_NON_WORKING",
      "SPECIAL_WORKING",
      "DOUBLE_REGULAR",
      "OTHER",
    ].includes(classification) ||
    !["NATIONAL", "REGIONAL", "LOCAL", "COMPANY"].includes(scope) ||
    typeof body.active !== "boolean"
  )
    fail(400, "Invalid holiday")
  if (holidayDate < manilaToday())
    fail(400, "Holiday changes cannot be backdated")
  return getPrisma()!.$transaction(async (tx) => {
    await lockPayrollPremiumSources(tx, "source")
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${holidayId}), 848245)`
    const previous = await tx.payrollHolidayRevision.findFirst({
      where: { holidayId },
      orderBy: { revision: "desc" },
    })
    if (body.holidayId && !previous) fail(404, "Holiday not found")
    if (previous && previous.holidayDate < manilaToday())
      fail(409, "Past holiday history cannot be changed")
    const row = await tx.payrollHolidayRevision.create({
      data: {
        holidayId,
        revision: (previous?.revision ?? 0) + 1,
        name,
        holidayDate,
        classification,
        description,
        scope,
        locationCode,
        source,
        active: body.active as boolean,
        reason,
        createdBy: auth.user.id,
      },
    })
    await audit(tx, auth, row.id, previous?.id ?? null, reason)
    return row
  })
}
export async function confirmHolidayCoverage(
  auth: AuthContext,
  input: unknown,
) {
  const body = object(input),
    locationCode = field(body, "locationCode", 80).toUpperCase(),
    source = field(body, "source", 500)
  if (
    !Number.isInteger(body.year) ||
    (body.year as number) < 2000 ||
    (body.year as number) > 2200
  )
    fail(400, "Invalid coverage year")
  return getPrisma()!.$transaction(async (tx) => {
    await lockPayrollPremiumSources(tx, "source")
    const row = await tx.payrollHolidayCoverage.create({
      data: {
        year: body.year as number,
        locationCode,
        source,
        createdBy: auth.user.id,
      },
    })
    await audit(tx, auth, row.id, null, source)
    return row
  })
}

export async function resolveEmployeeInterval(
  employeeId: string,
  start: Date,
  end: Date,
  db: Prisma.TransactionClient = getPrisma()!,
) {
  if (
    !isRecordId(employeeId) ||
    !Number.isFinite(start.getTime()) ||
    !Number.isFinite(end.getTime()) ||
    start >= end ||
    end.getTime() - start.getTime() > 7 * 86400000
  )
    fail(400, "Invalid employee or interval")
  const employee = await db.employee.findUnique({
    where: { id: employeeId },
    select: { id: true, fullName: true },
  })
  if (!employee) fail(404, "Employee not found")
  const earliest = new Date(start.getTime() - 2 * 86400000)
  const latestDate = new Date(end.getTime() + 2 * 86400000)
  const schedules = await db.attendancePolicyAssignment.findMany({
    where: {
      employeeId,
      cancelledAt: null,
      effectiveFrom: { lte: latestDate },
      OR: [{ effectiveUntil: null }, { effectiveUntil: { gt: earliest } }],
    },
    include: { policy: { include: { days: true } } },
  })
  const snapshots = await db.attendanceWorkday.findMany({
    where: { employeeId, workDate: { gte: earliest, lte: latestDate } },
  })
  const zones = [
    ...new Set([
      ...schedules.map((row) => row.policy.timeZone),
      ...snapshots.map((row) => row.timeZone),
    ]),
  ]
  // A zone change across the interval requires a manual review; never guess a boundary.
  if (zones.length !== 1)
    return {
      employee,
      segments: [],
      review: "SCHEDULE_CLASSIFICATION_UNAVAILABLE",
    }
  const { revisions, coverage } = await listHolidays(db)
  const latest = new Map<string, (typeof revisions)[number]>()
  for (const row of revisions)
    if (!latest.has(row.holidayId)) latest.set(row.holidayId, row)
  const segments = await classifyWorkInterval(
    start,
    end,
    zones[0],
    async (day): Promise<WorkClassificationInput> => {
      const workDate = date(day)
      const assignment = await db.payrollPremiumEligibilityAssignment.findFirst(
        {
          where: { employeeId, effectiveFrom: { lte: workDate } },
          orderBy: { effectiveFrom: "desc" },
          include: { profile: true },
        },
      )
      const snapshot = snapshots.find(
        (row) => row.workDate.getTime() === workDate.getTime(),
      )
      const applicable = schedules.filter(
        (row) =>
          row.effectiveFrom <= workDate &&
          (!row.effectiveUntil || row.effectiveUntil > workDate),
      )
      const scheduleDay =
        applicable.length === 1
          ? applicable[0].policy.days.find(
              (item) => item.weekday === workDate.getUTCDay(),
            )
          : null
      const location = assignment?.locationCode
      const holidays = [...latest.values()].filter(
        (row) =>
          row.active &&
          row.holidayDate.getTime() === workDate.getTime() &&
          location &&
          (row.locationCode === location ||
            ((row.scope === "NATIONAL" || row.scope === "REGIONAL") &&
              location.startsWith(`${row.locationCode}-`))),
      )
      const coverageRecord = location
        ? coverage.find(
            (row) =>
              row.year === workDate.getUTCFullYear() &&
              row.locationCode === location,
          )
        : undefined
      const duplicateHoliday =
        new Set(
          holidays.map(
            (row) =>
              `${row.name.trim().toLowerCase()}|${row.source.trim().toLowerCase()}`,
          ),
        ).size !== holidays.length
      return {
        eligibility: (assignment?.profile.eligibility ??
          "UNCONFIRMED") as WorkClassificationInput["eligibility"],
        legallyConfirmed: assignment?.profile.legallyConfirmed ?? false,
        isWorkingDay:
          snapshot?.isWorkingDay ?? scheduleDay?.isWorkingDay ?? null,
        holidayCoverageConfirmed: !!coverageRecord,
        holidayCoverageId: coverageRecord?.id ?? null,
        holidayCoverageSource: coverageRecord?.source ?? null,
        holidays: holidays.map((row) => ({
          id: row.holidayId,
          name: row.name,
          revisionId: row.id,
          source: row.source,
          scope: row.scope,
          locationCode: row.locationCode,
          classification: duplicateHoliday
            ? "OTHER"
            : (row.classification as WorkClassificationInput["holidays"][number]["classification"]),
        })),
      }
    },
  )
  return { employee, segments, review: null }
}
