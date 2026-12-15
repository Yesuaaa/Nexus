import { isDeepStrictEqual } from "node:util"
import type { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { manilaCalendarDay } from "../../shared/calendar-date.js"
import { lockRows, lockServiceRequest } from "../../shared/db/locks.js"
import { fail, HttpError } from "../../shared/http-error.js"
import { paginate } from "../../shared/query/pagination.js"
import { isRecordId, isUuidV4 } from "../../shared/validation.js"
import { writeServiceLog } from "../service-operation-logs/log-writer.js"
import { billingSimulatorEnabled } from "./billing-simulator.js"
import { createInvoice, paymentDate } from "./billing-writes.js"
import { calculateInvoiceItems } from "./invoice-itemization.js"

const dayMs = 86_400_000
const schedulingEnabled = () =>
  billingSimulatorEnabled("BILLING_LOCAL_RECURRING")
const isoDay = (date: Date) => date.toISOString().slice(0, 10)

export function monthlyBillingDate(from: Date, day: number): Date {
  const dateInMonth = (offset: number) => {
    const result = new Date(from)
    result.setUTCDate(1)
    result.setUTCMonth(result.getUTCMonth() + offset + 1, 0)
    result.setUTCDate(Math.min(day, result.getUTCDate()))
    return result
  }
  const first = dateInMonth(0)
  return first >= from ? first : dateInMonth(1)
}

function nextMonth(date: Date) {
  const next = new Date(date)
  next.setUTCMonth(next.getUTCMonth() + 1, 1)
  return next
}

function monthStart(date: Date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1))
}

function boundDate(date: Date, end: Date | null) {
  return end && date > end ? null : date
}

const scheduleInclude = {
  request: {
    select: {
      id: true,
      title: true,
      referenceNumber: true,
      currency: true,
      project: { select: { id: true, name: true } },
    },
  },
  client: { select: { fullName: true, email: true } },
} satisfies Prisma.RecurringInvoiceScheduleInclude

export async function listRecurringSchedules(
  page: number,
  search: string,
  status: string,
  sort: string,
  id = "",
) {
  const match = { contains: search, mode: "insensitive" } as const
  const where: Prisma.RecurringInvoiceScheduleWhereInput = {
    ...(id ? { id } : {}),
    ...(status ? { status: status as "ACTIVE" | "PAUSED" | "ENDED" } : {}),
    ...(search
      ? {
          OR: [
            { description: match },
            { client: { fullName: match } },
            { client: { email: match } },
          ],
        }
      : {}),
  }
  const orderBy: Prisma.RecurringInvoiceScheduleOrderByWithRelationInput =
    sort === "next"
      ? { nextDate: { sort: "asc", nulls: "last" } }
      : sort === "name"
        ? { description: "asc" }
        : { createdAt: "desc" }
  const result = await paginate(page, {
    rows: (db, window) =>
      db.recurringInvoiceSchedule.findMany({
        ...window,
        where,
        include: scheduleInclude,
        orderBy: [orderBy, { id: "desc" }],
      }),
    count: (db) => db.recurringInvoiceSchedule.count({ where }),
  })
  return { ...result, schedulingEnabled: schedulingEnabled() }
}

export async function listRecurringCycles(scheduleId: string, page: number) {
  const where = { scheduleId }
  return paginate(page, {
    rows: (db, window) =>
      db.recurringInvoiceCycle.findMany({
        ...window,
        where,
        orderBy: { month: "desc" },
        include: {
          invoice: {
            select: {
              invoiceNumber: true,
              status: true,
              total: true,
              currency: true,
            },
          },
        },
      }),
    count: (db) => db.recurringInvoiceCycle.count({ where }),
  })
}

function parseSchedule(input: Record<string, unknown>) {
  if (
    !isRecordId(input.requestId) ||
    typeof input.description !== "string" ||
    !input.description.trim() ||
    input.description.trim().length > 4000 ||
    typeof input.paymentTerms !== "string" ||
    input.paymentTerms.trim().length > 2000 ||
    !Number.isInteger(input.dueDays) ||
    Number(input.dueDays) < 0 ||
    Number(input.dueDays) > 365 ||
    !Number.isInteger(input.billingDay) ||
    Number(input.billingDay) < 1 ||
    Number(input.billingDay) > 31
  )
    fail(400, "Invalid recurring invoice schedule")
  const startDate = paymentDate(input.startDate, "schedule start date")
  const endDate =
    input.endDate == null || input.endDate === ""
      ? null
      : paymentDate(input.endDate, "schedule end date")
  if (endDate && endDate < startDate)
    fail(400, "End date must be on or after the start date")
  return {
    startDate,
    endDate,
    requestId: input.requestId,
    description: input.description.trim(),
    paymentTerms: input.paymentTerms.trim(),
    dueDays: Number(input.dueDays),
    billingDay: Number(input.billingDay),
    template: calculateInvoiceItems(input),
  }
}

async function requestClient(tx: Prisma.TransactionClient, requestId: string) {
  await lockServiceRequest(tx, requestId)
  const request = await tx.serviceRequest.findUnique({
    where: { id: requestId },
    select: { clientId: true },
  })
  if (!request) fail(404, "Service request not found")
  return request.clientId
}

async function logSchedule(
  tx: Prisma.TransactionClient,
  schedule: { id: string; requestId: string; description: string },
  actorId: string,
) {
  await writeServiceLog(
    tx,
    "RECURRING_SCHEDULE_UPDATED",
    schedule.id,
    schedule.requestId,
    actorId,
    undefined,
    { targetLabel: schedule.description.slice(0, 120) },
  )
}

export async function saveRecurringSchedule(
  actorId: string,
  input: Record<string, unknown>,
  id?: string,
  now = new Date(),
) {
  const data = parseSchedule(input)
  // The form's submission key becomes the new schedule's ID, so a retry after
  // a lost response finds the schedule instead of creating a second one.
  const key = id ? undefined : input.idempotencyKey
  if (key !== undefined && !isUuidV4(key))
    fail(400, "Invalid schedule submission key")
  return getPrisma()!.$transaction(async (tx) => {
    if (id) await lockRows(tx, "RecurringInvoiceSchedule", id)
    const current = id
      ? await tx.recurringInvoiceSchedule.findUnique({ where: { id } })
      : null
    if (id && !current) fail(404, "Recurring schedule not found")
    if (
      current &&
      (current.version !== input.version || current.status === "ENDED")
    )
      fail(409, "Schedule changed or ended. Refresh and retry.")
    const clientId = await requestClient(tx, data.requestId)
    const created = key
      ? await tx.recurringInvoiceSchedule.findUnique({ where: { id: key } })
      : null
    if (created) {
      const same = (Object.keys(data) as (keyof typeof data)[]).every((field) =>
        isDeepStrictEqual(created[field], data[field]),
      )
      if (!same || created.createdById !== actorId)
        fail(
          409,
          "An earlier attempt already created this schedule. Close this form and edit it from the list.",
        )
      return created
    }
    if (
      current &&
      (current.requestId !== data.requestId || current.clientId !== clientId)
    )
      fail(
        409,
        "The schedule must stay linked to its original service request and client",
      )
    const latest = id
      ? await tx.recurringInvoiceCycle.findFirst({
          where: { scheduleId: id },
          orderBy: { month: "desc" },
          select: { billingDate: true },
        })
      : null
    // An edit keeps the pending cycle's month and only moves its day, so the
    // next cycle still follows the last billed one. Flooring at the old date
    // itself skipped that month whenever the billing day moved earlier.
    const floor = current
      ? current.nextDate
        ? monthStart(current.nextDate)
        : manilaCalendarDay(now)
      : data.startDate
    const start = new Date(
      Math.max(
        data.startDate.getTime(),
        floor.getTime(),
        latest ? nextMonth(latest.billingDate).getTime() : 0,
      ),
    )
    let billingDate = monthlyBillingDate(start, data.billingDay)
    // Moving the day earlier must not backdate the pending cycle (an invoice
    // issued, and possibly due, in the past). It stays in its month but no
    // earlier than today in Manila, or than its previous date if that had
    // already passed, and never after the schedule ends. Since the date is
    // at least the pending month's start, the clamp never leaves that month.
    if (current?.nextDate) {
      const earliest = Math.min(
        current.nextDate.getTime(),
        manilaCalendarDay(now).getTime(),
        data.endDate?.getTime() ?? Number.POSITIVE_INFINITY,
      )
      if (billingDate.getTime() < earliest) billingDate = new Date(earliest)
    }
    // Before anything is billed, a new start date or billing day can also
    // bring the first bill into an earlier month than the pending one.
    if (
      current &&
      !latest &&
      (current.billingDay !== data.billingDay ||
        current.startDate.getTime() !== data.startDate.getTime())
    ) {
      const first = monthlyBillingDate(
        new Date(
          Math.max(data.startDate.getTime(), manilaCalendarDay(now).getTime()),
        ),
        data.billingDay,
      )
      if (first < billingDate) billingDate = first
    }
    const next = boundDate(billingDate, data.endDate)
    const nextDate = current?.status === "PAUSED" ? null : next
    const schedule = current
      ? await tx.recurringInvoiceSchedule.update({
          where: { id: current.id },
          data: {
            ...data,
            nextDate,
            lastError: null,
            version: { increment: 1 },
          },
        })
      : await tx.recurringInvoiceSchedule.create({
          data: { ...data, id: key, clientId, createdById: actorId, nextDate },
        })
    await logSchedule(tx, schedule, actorId)
    return schedule
  })
}

export async function changeRecurringStatus(
  id: string,
  actorId: string,
  input: Record<string, unknown>,
  now = new Date(),
) {
  const status = input.status
  if (status !== "ACTIVE" && status !== "PAUSED" && status !== "ENDED")
    fail(400, "Invalid schedule status")
  return getPrisma()!.$transaction(async (tx) => {
    await lockRows(tx, "RecurringInvoiceSchedule", id)
    const schedule = await tx.recurringInvoiceSchedule.findUnique({
      where: { id },
    })
    if (!schedule) fail(404, "Recurring schedule not found")
    if (
      schedule.version !== input.version ||
      schedule.status === "ENDED" ||
      schedule.status === status
    )
      fail(409, "Schedule changed or ended. Refresh and retry.")
    const last = await tx.recurringInvoiceCycle.findFirst({
      where: { scheduleId: id },
      orderBy: { month: "desc" },
    })
    const floor = new Date(
      Math.max(
        manilaCalendarDay(now).getTime() + dayMs,
        schedule.startDate.getTime(),
        last ? nextMonth(last.billingDate).getTime() : 0,
      ),
    )
    const nextDate =
      status === "ACTIVE"
        ? boundDate(
            monthlyBillingDate(floor, schedule.billingDay),
            schedule.endDate,
          )
        : null
    const updated = await tx.recurringInvoiceSchedule.update({
      where: { id },
      data: { status, nextDate, lastError: null, version: { increment: 1 } },
    })
    await logSchedule(tx, updated, actorId)
    return updated
  })
}

export async function generateRecurringCycle(
  id: string,
  now = new Date(),
  expectedVersion?: number,
) {
  if (!schedulingEnabled()) fail(403, "Local recurring billing is disabled")
  const db = getPrisma()!
  const today = manilaCalendarDay(now)
  const observed = await db.recurringInvoiceSchedule.findUnique({
    where: { id },
    select: { nextDate: true, version: true },
  })
  if (
    !observed?.nextDate ||
    observed.nextDate > today ||
    (expectedVersion !== undefined && observed.version !== expectedVersion)
  )
    return null
  try {
    return await db.$transaction(async (tx) => {
      await lockRows(tx, "RecurringInvoiceSchedule", id)
      const schedule = await tx.recurringInvoiceSchedule.findUnique({
        where: { id },
      })
      const existing = await tx.recurringInvoiceCycle.findUnique({
        where: {
          scheduleId_month: {
            scheduleId: id,
            month: isoDay(observed.nextDate!).slice(0, 7),
          },
        },
        include: { invoice: true },
      })
      if (existing) return existing.invoice
      if (
        !schedule?.nextDate ||
        schedule.status !== "ACTIVE" ||
        schedule.version !== observed.version ||
        schedule.nextDate.getTime() !== observed.nextDate?.getTime() ||
        schedule.nextDate > today
      )
        return null
      const billingDate = schedule.nextDate
      const month = isoDay(billingDate).slice(0, 7)
      const template = schedule.template as Record<string, unknown>
      const invoice = await createInvoice(
        schedule.createdById,
        {
          ...template,
          requestId: schedule.requestId,
          description: schedule.description,
          issueDate: isoDay(billingDate),
          dueDate: isoDay(
            new Date(billingDate.getTime() + schedule.dueDays * dayMs),
          ),
        },
        {
          tx,
          clientId: schedule.clientId,
          paymentTerms: schedule.paymentTerms,
        },
      )
      await tx.recurringInvoiceCycle.create({
        data: { scheduleId: id, month, billingDate, invoiceId: invoice.id },
      })
      const nextDate = boundDate(
        monthlyBillingDate(nextMonth(billingDate), schedule.billingDay),
        schedule.endDate,
      )
      await tx.recurringInvoiceSchedule.update({
        where: { id },
        data: { nextDate, lastError: null, version: { increment: 1 } },
      })
      return invoice
    })
  } catch (error) {
    await db.recurringInvoiceSchedule.updateMany({
      where: { id, version: observed.version, nextDate: observed.nextDate },
      data: {
        lastError:
          error instanceof HttpError
            ? error.message
            : "Draft generation failed. Retry the cycle.",
      },
    })
    throw error
  }
}

export async function generateDueRecurringDrafts(now = new Date()) {
  if (!schedulingEnabled()) return
  const failed: string[] = []
  for (let processed = 0; processed < 32; processed++) {
    const schedule = await getPrisma()!.recurringInvoiceSchedule.findFirst({
      where: {
        status: "ACTIVE",
        nextDate: { lte: manilaCalendarDay(now) },
        id: { notIn: failed },
      },
      orderBy: [{ nextDate: "asc" }, { id: "asc" }],
      select: { id: true },
    })
    if (!schedule) return
    try {
      await generateRecurringCycle(schedule.id, now)
    } catch {
      failed.push(schedule.id)
    }
  }
}
