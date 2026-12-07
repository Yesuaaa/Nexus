import assert from "node:assert/strict"
import { test } from "node:test"
import { Role } from "../../../src/generated/prisma/client.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import {
  changeRecurringStatus,
  generateRecurringCycle,
  generateDueRecurringDrafts,
  monthlyBillingDate,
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
