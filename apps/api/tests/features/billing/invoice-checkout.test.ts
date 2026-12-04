import assert from "node:assert/strict"
import { test } from "node:test"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { Role } from "../../../src/generated/prisma/client.js"
import { startPgliteApp } from "../../support/pglite-app.js"

test(
  "local invoice checkout is owner-scoped and records sandbox outcomes without posting money",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const previous = process.env.BILLING_LOCAL_SIMULATOR
    const environment = process.env.NODE_ENV
    process.env.BILLING_LOCAL_SIMULATOR = "true"
    process.env.NODE_ENV = "test"
    t.after(() => {
      if (previous === undefined) delete process.env.BILLING_LOCAL_SIMULATOR
      else process.env.BILLING_LOCAL_SIMULATOR = previous
      if (environment === undefined) delete process.env.NODE_ENV
      else process.env.NODE_ENV = environment
    })
    const user = (name: string, role: Role) =>
      prisma.user.create({
        data: {
          email: name + "@example.test",
          passwordHash: "test-only",
          role,
        },
      })
    const client = await user("checkout-client", Role.USER)
    const other = await user("checkout-other", Role.USER)
    const admin = await user("checkout-admin", Role.ADMIN)
    const superadmin = await user("checkout-superadmin", Role.SUPERADMIN)
    const service = await prisma.service.create({
      data: { name: "Checkout service", description: "Test" },
    })
    const request = await prisma.serviceRequest.create({
      data: { clientId: client.id, serviceId: service.id, title: "Checkout" },
    })
    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber: "CHECKOUT-001",
        clientId: client.id,
        requestId: request.id,
        description: "Test",
        total: "100.00",
        status: "ISSUED",
        issueDate: new Date("2026-11-01"),
        dueDate: new Date("2099-01-01"),
        createdById: admin.id,
      },
    })
    const path = base + "/request-workflows/billing/invoices/" + invoice.id
    const headers = async (actor: typeof client) => ({
      Authorization: "Bearer " + (await issueSession(actor)).token,
      "Content-Type": "application/json",
    })
    const owner = await headers(client)
    const attempt = async (response: Response) =>
      (await response.json()) as { reference: string; status: string }
    const post = (action: string, reference?: string, auth = owner) =>
      fetch(path + "/checkout", {
        method: "POST",
        headers: auth,
        body: JSON.stringify({ action, reference, amount: "0.01" }),
      })
    assert.equal(
      (await post("start", undefined, await headers(other))).status,
      404,
    )
    const started = await post("start")
    assert.equal(started.status, 200, await started.clone().text())
    const first = (await started.json()) as {
      reference: string
      amount: string
    }
    assert.equal(first.amount, "100")
    assert.equal(
      (await attempt(await post("start"))).reference,
      first.reference,
    )
    assert.equal((await post("succeed", "unknown")).status, 404)
    const completions = await Promise.all([
      post("succeed", first.reference),
      post("succeed", first.reference),
    ])
    for (const completion of completions) {
      assert.equal(completion.status, 200)
      assert.equal((await attempt(completion)).status, "SUCCEEDED")
    }
    assert.equal(
      (await attempt(await post("fail", first.reference))).status,
      "SUCCEEDED",
    )
    assert.equal(
      await prisma.serviceOperationLog.count({
        where: { subjectId: invoice.id, event: "INVOICE_CHECKOUT_FINISHED" },
      }),
      1,
    )
    assert.equal(await prisma.invoicePayment.count(), 0)
    const detail = (await (await fetch(path, { headers: owner })).json()) as {
      outstanding: string
      checkouts: { status: string }[]
    }
    assert.equal(detail.outstanding, "100.00")
    assert.equal(detail.checkouts[0].status, "SUCCEEDED")

    const next = await attempt(await post("start"))
    await prisma.invoicePayment.create({
      data: {
        invoiceId: invoice.id,
        amount: "10.00",
        paidAt: new Date(),
        createdById: admin.id,
        idempotencyKey: "2dc129a0-dcc2-4d9c-8f12-8b0ba2862b1d",
      },
    })
    assert.equal(
      (await attempt(await post("succeed", next.reference))).status,
      "EXCEPTION",
    )
    const failed = await attempt(await post("start"))
    assert.equal(
      (await attempt(await post("fail", failed.reference))).status,
      "FAILED",
    )
    const pending = await attempt(await post("start"))
    assert.equal(pending.status, "PENDING")
    const reconciliation =
      base + "/billing/payments/reconciliation?filter=exceptions"
    assert.equal((await fetch(reconciliation, { headers: owner })).status, 403)
    const review = await fetch(reconciliation, {
      headers: await headers(superadmin),
    })
    assert.equal(review.status, 200)
    assert.equal(((await review.json()) as { total: number }).total, 1)
    const adminHeaders = await headers(admin)
    const allAttempts = await fetch(base + "/billing/payments/reconciliation", {
      headers: adminHeaders,
    })
    assert.equal(allAttempts.status, 200)
    const { rows } = (await allAttempts.json()) as {
      rows: { reference: string; status: string }[]
    }
    assert.equal(
      rows.find((row) => row.reference === failed.reference)?.status,
      "FAILED",
    )
    assert.equal(
      rows.find((row) => row.reference === pending.reference)?.status,
      "PENDING",
    )
    for (const status of ["TEST", "VERIFIED", "PENDING"]) {
      const register = await fetch(
        `${base}/billing/payments?status=${status}`,
        { headers: adminHeaders },
      )
      assert.equal(register.status, 200)
      assert.equal(((await register.json()) as { total: number }).total, 0)
    }
    const failedRegisterFilter = await fetch(
      base + "/billing/payments?status=FAILED",
      { headers: adminHeaders },
    )
    assert.equal(failedRegisterFilter.status, 400)
    assert.equal(await prisma.invoicePayment.count(), 1)
    delete process.env.BILLING_LOCAL_SIMULATOR
    assert.equal((await post("start")).status, 403)
  },
)
