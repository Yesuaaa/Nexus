import assert from "node:assert/strict"
import { test } from "node:test"
import { Role } from "../../../src/generated/prisma/client.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import {
  changeRecurringStatus,
  generateRecurringCycle,
  generateDueRecurringDrafts,
  monthlyBillingDate,
  saveRecurringSchedule,
} from "../../../src/features/billing/recurring-invoices.js"
import { startPgliteApp } from "../../support/pglite-app.js"

const iso = (date: Date | null | undefined) => date?.toISOString().slice(0, 10)
test("monthly billing day clamps in February and returns to the intended day", () => {
  assert.equal(
    iso(monthlyBillingDate(new Date("2028-02-01"), 31)),
    "2028-02-29",
  )
  assert.equal(
    iso(monthlyBillingDate(new Date("2027-02-01"), 31)),
    "2027-02-28",
  )
  assert.equal(iso(monthlyBillingDate(new Date("2027-02-10"), 5)), "2027-03-05")
  assert.equal(
    iso(monthlyBillingDate(new Date("2027-03-01"), 31)),
    "2027-03-31",
  )
})

test(
  "recurring drafts enforce access, retry safely and generate one invoice per monthly cycle",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    for (const [key, value] of [
      ["NODE_ENV", "test"],
      ["BILLING_LOCAL_RECURRING", "true"],
    ]) {
      const previous = process.env[key]
      process.env[key] = value
      t.after(() => {
        if (previous === undefined) delete process.env[key]
        else process.env[key] = previous
      })
    }
    const user = (name: string, role: Role) =>
      prisma.user.create({
        data: {
          email: name + "@example.test",
          passwordHash: "test-only",
          role,
        },
      })
    const admin = await user("recurring-admin", Role.ADMIN)
    const reader = await user("recurring-reader", Role.SUPERADMIN)
    const client = await user("recurring-client", Role.USER)
    const staff = await user("recurring-staff", Role.STAFF)
    const service = await prisma.service.create({
      data: { name: "Monthly service", description: "Test" },
    })
    const request = await prisma.serviceRequest.create({
      data: {
        clientId: client.id,
        serviceId: service.id,
        title: "Monthly service",
      },
    })
    const path = base + "/billing/recurring"
    const headers = async (actor: typeof admin) => ({
      Authorization: "Bearer " + (await issueSession(actor)).token,
      "Content-Type": "application/json",
    })
    const adminHeaders = await headers(admin)
    const readerHeaders = await headers(reader)
    const scheduleInput = {
      requestId: request.id,
      description: "Monthly design",
      startDate: "2028-01-01",
      endDate: "2028-06-30",
      billingDay: 31,
      dueDays: 15,
      paymentTerms: "Net 15",
      items: [{ description: "Design", quantity: 2, unitPrice: "250.00" }],
      discount: "50.00",
      taxRate: "10",
    }
    const post = (auth: typeof adminHeaders, input = scheduleInput) =>
      fetch(path, {
        method: "POST",
        headers: auth,
        body: JSON.stringify(input),
      })
    assert.equal((await post(readerHeaders)).status, 403)
    assert.equal(
      (await fetch(path, { headers: await headers(client) })).status,
      403,
    )
    assert.equal(
      (await fetch(path, { headers: await headers(staff) })).status,
      403,
    )
    assert.equal(
      (await post(adminHeaders, { ...scheduleInput, requestId: "invalid/id" }))
        .status,
      400,
    )
    assert.equal(
      (await post(adminHeaders, { ...scheduleInput, billingDay: 32 })).status,
      400,
    )
    const created = await post(adminHeaders)
    assert.equal(created.status, 201, await created.clone().text())
    const schedule = (await created.json()) as { id: string; version: number }
    assert.equal((await fetch(path, { headers: readerHeaders })).status, 200)
    const list = async (query: string) => {
      const response = await fetch(path + "?" + query, {
        headers: readerHeaders,
      })
      assert.equal(response.status, 200)
      return (await response.json()) as {
        total: number
        rows: { id: string }[]
      }
    }
    const matching = await list("search=MONTHLY&status=ACTIVE&sort=next")
    assert.equal(matching.total, 1)
    assert.deepEqual(
      matching.rows.map(({ id }) => id),
      [schedule.id],
    )
    assert.equal((await list("search=recurring-client&sort=name")).total, 1)
    assert.equal((await list("status=PAUSED")).total, 0)
    assert.equal((await list("search=no-matching-schedule")).total, 0)
    assert.equal(
      (await fetch(path + "?sort=invalid", { headers: readerHeaders })).status,
      400,
    )

    const priorToMidnight = new Date("2028-01-30T15:59:59Z")
    assert.equal(
      await generateRecurringCycle(schedule.id, priorToMidnight),
      null,
    )
    const midnight = new Date("2028-01-30T16:00:00Z")
    await Promise.all([
      generateRecurringCycle(schedule.id, midnight),
      generateRecurringCycle(schedule.id, midnight),
    ])
    assert.equal(await prisma.recurringInvoiceCycle.count(), 1)
    const draft = await prisma.invoice.findFirstOrThrow()
    assert.equal(draft.status, "DRAFT")
    assert.equal(draft.total.toFixed(2), "495.00")
    assert.equal(draft.recurringTerms, "Net 15")
    assert.equal(iso(draft.dueDate), "2028-02-15")
    const issue = await fetch(
      base + "/billing/invoices/" + draft.id + "/issue",
      {
        method: "POST",
        headers: adminHeaders,
        body: JSON.stringify({ version: draft.version }),
      },
    )
    assert.equal(issue.status, 200, await issue.clone().text())
    const issued = await prisma.invoice.findUniqueOrThrow({
      where: { id: draft.id },
    })
    assert.deepEqual(
      (issued.issuedSnapshot as { paymentTerms: string }).paymentTerms,
      "Net 15",
    )

    await prisma.serviceRequest.update({
      where: { id: request.id },
      data: { clientId: reader.id },
    })
    await assert.rejects(
      generateRecurringCycle(schedule.id, new Date("2028-02-29")),
      /service request client changed/i,
    )
    const failed = await prisma.recurringInvoiceSchedule.findUniqueOrThrow({
      where: { id: schedule.id },
    })
    assert.equal(iso(failed.nextDate), "2028-02-29")
    assert.ok(failed.lastError)
    assert.equal(await prisma.invoice.count(), 1)
    await prisma.serviceRequest.update({
      where: { id: request.id },
      data: { clientId: client.id },
    })
    await generateDueRecurringDrafts(new Date("2028-03-31"))
    const cycles = await prisma.recurringInvoiceCycle.findMany({
      orderBy: { month: "asc" },
    })
    assert.deepEqual(
      cycles.map((entry) => iso(entry.billingDate)),
      ["2028-01-31", "2028-02-29", "2028-03-31"],
    )
    const updated = await prisma.recurringInvoiceSchedule.findUniqueOrThrow({
      where: { id: schedule.id },
    })
    const paused = await changeRecurringStatus(
      schedule.id,
      admin.id,
      { status: "PAUSED", version: updated.version },
      new Date("2028-04-01"),
    )
    await generateDueRecurringDrafts(new Date("2028-04-30"))
    assert.equal(await prisma.invoice.count(), 3)
    const resumed = await changeRecurringStatus(
      schedule.id,
      admin.id,
      { status: "ACTIVE", version: paused.version },
      new Date("2028-05-01"),
    )
    assert.equal(iso(resumed.nextDate), "2028-05-31")
    await generateDueRecurringDrafts(new Date("2028-07-20"))
    assert.equal(await prisma.invoice.count(), 5)
    assert.equal(
      (
        await prisma.recurringInvoiceSchedule.findUniqueOrThrow({
          where: { id: schedule.id },
        })
      ).nextDate,
      null,
    )
    assert.equal(
      (
        await fetch(path + "/" + schedule.id + "/cycles", {
          headers: readerHeaders,
        })
      ).status,
      200,
    )
  },
)

test(
  "changing the billing day bills the month after the last billed cycle exactly once",
  { timeout: 120_000 },
  async (t) => {
    const { prisma } = await startPgliteApp(t)
    for (const [key, value] of [
      ["NODE_ENV", "test"],
      ["BILLING_LOCAL_RECURRING", "true"],
    ]) {
      const previous = process.env[key]
      process.env[key] = value
      t.after(() => {
        if (previous === undefined) delete process.env[key]
        else process.env[key] = previous
      })
    }
    const user = (name: string, role: Role) =>
      prisma.user.create({
        data: {
          email: name + "@example.test",
          passwordHash: "test-only",
          role,
        },
      })
    const admin = await user("billing-day-admin", Role.ADMIN)
    const client = await user("billing-day-client", Role.USER)
    const service = await prisma.service.create({
      data: { name: "Retainer", description: "Test" },
    })
    const januaryBilled = async (description: string) => {
      const request = await prisma.serviceRequest.create({
        data: {
          clientId: client.id,
          serviceId: service.id,
          title: description,
        },
      })
      const input = {
        requestId: request.id,
        description,
        startDate: "2028-01-01",
        endDate: "",
        billingDay: 5,
        dueDays: 7,
        paymentTerms: "Net 7",
        items: [{ description: "Retainer", quantity: 1, unitPrice: "100.00" }],
      }
      const created = await saveRecurringSchedule(
        admin.id,
        input,
        undefined,
        new Date("2027-12-20T00:00:00Z"),
      )
      assert.equal(iso(created.nextDate), "2028-01-05")
      await generateRecurringCycle(created.id, new Date("2028-01-05T00:00:00Z"))
      const billed = await prisma.recurringInvoiceSchedule.findUniqueOrThrow({
        where: { id: created.id },
      })
      assert.equal(iso(billed.nextDate), "2028-02-05")
      return { input, schedule: billed }
    }
    const changeDay = (
      { input, schedule }: Awaited<ReturnType<typeof januaryBilled>>,
      billingDay: number,
    ) =>
      saveRecurringSchedule(
        admin.id,
        { ...input, billingDay, version: schedule.version },
        schedule.id,
        new Date("2028-01-20T00:00:00Z"),
      )
    const billedDates = async (scheduleId: string) =>
      (
        await prisma.recurringInvoiceCycle.findMany({
          where: { scheduleId },
          orderBy: { month: "asc" },
        })
      ).map((cycle) => iso(cycle.billingDate))

    // QA reproduction: day 5 -> 1 on 20 January used to skip February.
    const earlier = await januaryBilled("Earlier billing day")
    assert.equal(iso((await changeDay(earlier, 1)).nextDate), "2028-02-01")
    const later = await januaryBilled("Later billing day")
    assert.equal(iso((await changeDay(later, 25)).nextDate), "2028-02-25")

    await generateDueRecurringDrafts(new Date("2028-03-31T00:00:00Z"))
    assert.deepEqual(await billedDates(earlier.schedule.id), [
      "2028-01-05",
      "2028-02-01",
      "2028-03-01",
    ])
    assert.deepEqual(await billedDates(later.schedule.id), [
      "2028-01-05",
      "2028-02-25",
      "2028-03-25",
    ])
    assert.equal(await prisma.invoice.count(), 6)
  },
)

test(
  "moving the billing day earlier never backdates the pending cycle",
  { timeout: 120_000 },
  async (t) => {
    const { prisma } = await startPgliteApp(t)
    for (const [key, value] of [
      ["NODE_ENV", "test"],
      ["BILLING_LOCAL_RECURRING", "true"],
    ]) {
      const previous = process.env[key]
      process.env[key] = value
      t.after(() => {
        if (previous === undefined) delete process.env[key]
        else process.env[key] = previous
      })
    }
    const user = (name: string, role: Role) =>
      prisma.user.create({
        data: {
          email: name + "@example.test",
          passwordHash: "test-only",
          role,
        },
      })
    const admin = await user("backdate-admin", Role.ADMIN)
    const client = await user("backdate-client", Role.USER)
    const service = await prisma.service.create({
      data: { name: "Retainer", description: "Test" },
    })
    // Billing day 25 with January already billed; February pends on the 25th.
    const januaryBilled = async (description: string) => {
      const request = await prisma.serviceRequest.create({
        data: {
          clientId: client.id,
          serviceId: service.id,
          title: description,
        },
      })
      const input = {
        requestId: request.id,
        description,
        startDate: "2028-01-01",
        endDate: "",
        billingDay: 25,
        dueDays: 7,
        paymentTerms: "Net 7",
        items: [{ description: "Retainer", quantity: 1, unitPrice: "100.00" }],
      }
      const created = await saveRecurringSchedule(
        admin.id,
        input,
        undefined,
        new Date("2027-12-20T00:00:00Z"),
      )
      await generateRecurringCycle(created.id, new Date("2028-01-25T00:00:00Z"))
      const schedule = await prisma.recurringInvoiceSchedule.findUniqueOrThrow({
        where: { id: created.id },
      })
      assert.equal(iso(schedule.nextDate), "2028-02-25")
      return { input, schedule }
    }
    const changeDay = async (
      { input, schedule }: Awaited<ReturnType<typeof januaryBilled>>,
      billingDay: number,
      on: string,
    ) =>
      iso(
        (
          await saveRecurringSchedule(
            admin.id,
            { ...input, billingDay, version: schedule.version },
            schedule.id,
            // 08:00 in Manila on the given day.
            new Date(`${on}T00:00:00Z`),
          )
        ).nextDate,
      )
    const cycles = async (scheduleId: string) =>
      (
        await prisma.recurringInvoiceCycle.findMany({
          where: { scheduleId },
          orderBy: { month: "asc" },
          include: { invoice: true },
        })
      ).map(({ billingDate, invoice }) => [
        iso(billingDate),
        iso(invoice.issueDate),
        iso(invoice.dueDate),
      ])

    // QA reproduction: on 20 February the day moves from 25 to 10. February
    // is billed today (due in 7 days), not on 10 February (already past due).
    const reproduction = await januaryBilled("Day moved after it passed")
    assert.equal(await changeDay(reproduction, 10, "2028-02-20"), "2028-02-20")
    // Moved before the new day passes: the new day applies as chosen.
    const ahead = await januaryBilled("Day moved before it passes")
    assert.equal(await changeDay(ahead, 10, "2028-02-05"), "2028-02-10")
    // An already overdue cycle keeps its date rather than moving earlier.
    const overdue = await januaryBilled("Day moved while overdue")
    assert.equal(await changeDay(overdue, 10, "2028-02-27"), "2028-02-25")

    await generateDueRecurringDrafts(new Date("2028-02-20T00:00:00Z"))
    await generateDueRecurringDrafts(new Date("2028-02-20T00:00:00Z"))
    assert.deepEqual(await cycles(reproduction.schedule.id), [
      ["2028-01-25", "2028-01-25", "2028-02-01"],
      ["2028-02-20", "2028-02-20", "2028-02-27"],
    ])
    await generateDueRecurringDrafts(new Date("2028-03-31T00:00:00Z"))
    assert.deepEqual(await cycles(reproduction.schedule.id), [
      ["2028-01-25", "2028-01-25", "2028-02-01"],
      ["2028-02-20", "2028-02-20", "2028-02-27"],
      ["2028-03-10", "2028-03-10", "2028-03-17"],
    ])
    assert.deepEqual(
      (await cycles(ahead.schedule.id)).map(([date]) => date),
      ["2028-01-25", "2028-02-10", "2028-03-10"],
    )
    assert.deepEqual(
      (await cycles(overdue.schedule.id)).map(([date]) => date),
      ["2028-01-25", "2028-02-25", "2028-03-10"],
    )
    assert.equal(await prisma.invoice.count(), 9)
  },
)
