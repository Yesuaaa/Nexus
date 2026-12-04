import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { Role } from "../../../src/generated/prisma/client.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { startPgliteApp } from "../../support/pglite-app.js"

test(
  "closed or cancelled requests cannot be invoiced and payments cannot be future-dated",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await prisma.user.create({
      data: {
        email: "eligibility-admin@example.test",
        passwordHash: "test-only",
        role: Role.ADMIN,
      },
    })
    const client = await prisma.user.create({
      data: {
        email: "eligibility-client@example.test",
        passwordHash: "test-only",
        role: Role.USER,
      },
    })
    const service = await prisma.service.create({
      data: { name: "Eligibility Service", description: "Test" },
    })
    const request = (title: string) =>
      prisma.serviceRequest.create({
        data: { clientId: client.id, serviceId: service.id, title },
      })
    const open = await request("Open request")
    const cancelled = await prisma.serviceRequest.update({
      where: { id: (await request("Cancelled request")).id },
      data: { status: "CANCELLED" },
    })
    const declined = await prisma.serviceRequest.update({
      where: { id: (await request("Declined request")).id },
      data: { status: "CLOSED" },
    })
    const { token } = await issueSession(admin)
    const send = (path: string, method: string, body?: object) =>
      fetch(`${base}/billing${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: body && JSON.stringify(body),
      })
    const payload = (requestId: string) => ({
      idempotencyKey: randomUUID(),
      requestId,
      description: "Design",
      items: [{ description: "Design", quantity: 1, unitPrice: "100.00" }],
      issueDate: "2026-11-01",
      dueDate: "2026-12-31",
    })

    for (const closed of [cancelled, declined]) {
      const refused = await send("/invoices", "POST", payload(closed.id))
      assert.equal(refused.status, 409)
      assert.deepEqual(await refused.json(), {
        error: "Closed or cancelled service requests cannot be invoiced",
      })
    }
    const picker = (await (await send("/requests", "GET")).json()) as {
      rows: { id: string }[]
    }
    assert.deepEqual(
      picker.rows.map(({ id }) => id),
      [open.id],
    )

    // A draft whose request is cancelled afterwards can be neither moved
    // onto a closed request nor issued.
    const created = await send("/invoices", "POST", payload(open.id))
    assert.equal(created.status, 201)
    const { invoice } = (await created.json()) as {
      invoice: { id: string; version: number }
    }
    assert.equal(
      (
        await send(`/invoices/${invoice.id}`, "PATCH", {
          ...payload(declined.id),
          version: invoice.version,
        })
      ).status,
      409,
    )
    await prisma.serviceRequest.update({
      where: { id: open.id },
      data: { status: "CANCELLED" },
    })
    assert.equal(
      (
        await send(`/invoices/${invoice.id}/issue`, "POST", {
          version: invoice.version,
        })
      ).status,
      409,
    )
    await prisma.serviceRequest.update({
      where: { id: open.id },
      data: { status: "ACTIVATED" },
    })
    assert.equal(
      (
        await send(`/invoices/${invoice.id}/issue`, "POST", {
          version: invoice.version,
        })
      ).status,
      200,
    )

    const pay = (paidAt: string) =>
      send(`/invoices/${invoice.id}/payments`, "POST", {
        amount: "10.00",
        paidAt,
        reference: "REQUEST-ELIGIBILITY-1",
        idempotencyKey: randomUUID(),
      })
    const future = await pay("2099-01-01")
    assert.equal(future.status, 400)
    assert.deepEqual(await future.json(), {
      error: "Payment date cannot be in the future",
    })
    assert.equal((await pay("2026-11-01")).status, 201)
    assert.equal(await prisma.invoicePayment.count(), 1)
  },
)
