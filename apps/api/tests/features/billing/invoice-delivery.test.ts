import assert from "node:assert/strict"
import { test } from "node:test"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { captureDueInvoiceReminders } from "../../../src/features/billing/invoice-delivery.js"
import { Role } from "../../../src/generated/prisma/client.js"
import { startPgliteApp } from "../../support/pglite-app.js"

test(
  "invoice capture checks permission and reminders respect Manila dates and balances",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const oldEnv = { ...process.env }
    process.env.NODE_ENV = "test"
    process.env.BILLING_LOCAL_DELIVERY = "true"
    t.after(() => {
      for (const name of ["NODE_ENV", "BILLING_LOCAL_DELIVERY"]) {
        if (oldEnv[name] === undefined) delete process.env[name]
        else process.env[name] = oldEnv[name]
      }
    })

    const createUser = (name: string, role: Role) =>
      prisma.user.create({
        data: {
          email: name + "@example.test",
          passwordHash: "test-only",
          role,
        },
      })
    const admin = await createUser("delivery-admin", Role.ADMIN)
    const reader = await createUser("delivery-reader", Role.SUPERADMIN)
    const client = await createUser("delivery-client", Role.USER)
    const service = await prisma.service.create({
      data: { name: "Delivery test", description: "Test" },
    })
    const request = await prisma.serviceRequest.create({
      data: { clientId: client.id, serviceId: service.id, title: "Design" },
    })
    const invoice = (name: string, status: "ISSUED" | "DRAFT" | "CANCELLED") =>
      prisma.invoice.create({
        data: {
          invoiceNumber: name,
          status,
          description: "Design",
          total: "100",
          clientId: client.id,
          requestId: request.id,
          createdById: admin.id,
          issueDate: new Date("2026-11-01"),
          dueDate: new Date("2026-12-02"),
        },
      })
    const issued = await invoice("DELIVERY-TEST", "ISSUED")
    const paid = await invoice("DELIVERY-PAID", "ISSUED")
    await invoice("DELIVERY-DRAFT", "DRAFT")
    await invoice("DELIVERY-CANCELLED", "CANCELLED")
    for (const [entry, amount, idempotencyKey] of [
      [issued, "25", "f4454c5c-dc4d-45d0-b625-e78ca993a706"],
      [paid, "100", "899993f1-6757-4d31-998a-86282c21cbcf"],
    ] as const)
      await prisma.invoicePayment.create({
        data: {
          invoiceId: entry.id,
          amount,
          idempotencyKey,
          createdById: admin.id,
          paidAt: new Date(),
        },
      })
    const path = base + "/billing/invoices/" + issued.id + "/delivery"
    const makeHeaders = async (user: typeof admin) => ({
      Authorization: "Bearer " + (await issueSession(user)).token,
      "Content-Type": "application/json",
    })
    const adminHeaders = await makeHeaders(admin)
    const readerHeaders = await makeHeaders(reader)
    const send = (
      headers: typeof adminHeaders,
      recipient: string,
      key = "840c3200-b8ed-4ec0-8293-a9b0179060b7",
    ) =>
      fetch(path, {
        method: "POST",
        headers,
        body: JSON.stringify({ key, recipient }),
      })
    assert.equal(
      (await fetch(path, { headers: await makeHeaders(client) })).status,
      403,
    )
    assert.equal((await send(readerHeaders, client.email)).status, 403)
    assert.equal(
      (await send(adminHeaders, "mismatch@example.test")).status,
      409,
    )
    for (const response of await Promise.all([
      send(adminHeaders, client.email),
      send(adminHeaders, client.email),
    ]))
      assert.equal(response.status, 200, await response.clone().text())
    assert.equal(await prisma.invoiceDelivery.count(), 1)
    assert.equal((await fetch(path, { headers: readerHeaders })).status, 200)

    await captureDueInvoiceReminders(new Date("2026-12-02T16:00:00Z"))
    assert.equal(await prisma.invoiceDelivery.count(), 1)
    const settings = await prisma.billingConfiguration.findUniqueOrThrow({
      where: { id: "global" },
    })
    const update = (headers: typeof adminHeaders) =>
      fetch(base + "/billing/settings", {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          defaultTerms: settings.defaultTerms,
          defaultDueDays: settings.defaultDueDays,
          invoicePrefix: settings.invoicePrefix,
          version: settings.version,
          reminderOffset: 1,
        }),
      })
    assert.equal((await update(readerHeaders)).status, 403)
    assert.equal((await update(adminHeaders)).status, 200)
    await captureDueInvoiceReminders(new Date("2026-12-02T15:59:59Z"))
    assert.equal(await prisma.invoiceDelivery.count(), 1)
    const midnight = new Date("2026-12-02T16:00:00Z")
    await Promise.all([
      captureDueInvoiceReminders(midnight),
      captureDueInvoiceReminders(midnight),
    ])
    const all = await prisma.invoiceDelivery.findMany({
      orderBy: { kind: "asc" },
    })
    assert.deepEqual(
      all.map(({ kind }) => kind),
      ["INVOICE", "REMINDER"],
    )
    assert.ok(all.every((row) => row.body.includes("PHP 75.00")))
    await prisma.user.update({
      where: { id: client.id },
      data: { email: "invalid" },
    })
    const failed = await send(
      adminHeaders,
      "invalid",
      "fc834e3a-be36-4756-98af-173d6dd949e9",
    )
    assert.equal(failed.status, 200)
    assert.equal(
      await prisma.invoiceDelivery.count({ where: { outcome: "FAILED" } }),
      1,
    )
  },
)
