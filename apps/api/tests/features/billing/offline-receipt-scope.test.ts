import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { Role } from "../../../src/generated/prisma/client.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { manilaCalendarDay } from "../../../src/shared/calendar-date.js"
import { startPgliteApp } from "../../support/pglite-app.js"

type PaymentResponse = {
  error?: string
  created?: boolean
  payment?: { id: string }
}

const duplicateReceipt =
  "This receipt reference is already recorded. If one transfer pays several invoices, record each part with its own reference suffix (for example BDO-555-A and BDO-555-B)."

test(
  "an offline receipt reference is recorded once across all invoices and only replays on its own invoice",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const user = (name: string, role: Role) =>
      prisma.user.create({
        data: {
          email: name + "@example.test",
          passwordHash: "test-only",
          role,
        },
      })
    const admin = await user("receipt-scope-admin", Role.ADMIN)
    const otherAdmin = await user("receipt-scope-admin-b", Role.ADMIN)
    const client = await user("receipt-scope-client", Role.USER)
    const otherClient = await user("receipt-scope-other-client", Role.USER)
    const service = await prisma.service.create({
      data: { name: "Receipt scope", description: "Test" },
    })
    const issuedInvoice = async (
      owner: typeof client,
      invoiceNumber: string,
    ) => {
      const request = await prisma.serviceRequest.create({
        data: {
          clientId: owner.id,
          serviceId: service.id,
          title: invoiceNumber,
        },
      })
      return prisma.invoice.create({
        data: {
          requestId: request.id,
          clientId: owner.id,
          createdById: admin.id,
          invoiceNumber,
          description: "Receipt scope fixture",
          issueDate: new Date("2026-01-01"),
          dueDate: new Date("2099-01-01"),
          total: "1000.00",
          status: "ISSUED",
        },
      })
    }
    const first = await issuedInvoice(client, "RECEIPT-SCOPE-1")
    const second = await issuedInvoice(client, "RECEIPT-SCOPE-2")
    const foreign = await issuedInvoice(otherClient, "RECEIPT-SCOPE-3")
    const bank = await prisma.billingPaymentMethod.create({
      data: { label: "Bank transfer QA" },
    })
    const cash = await prisma.billingPaymentMethod.create({
      data: { label: "Cash QA" },
    })
    const tokens = new Map([
      [admin.id, (await issueSession(admin)).token],
      [otherAdmin.id, (await issueSession(otherAdmin)).token],
    ])
    const paidAt = manilaCalendarDay().toISOString().slice(0, 10)
    const pay = async (
      invoiceId: string,
      payment: { amount: string; reference: string; methodId: string },
      actor = admin,
    ) => {
      const response = await fetch(
        `${base}/billing/invoices/${invoiceId}/payments`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokens.get(actor.id)}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            ...payment,
            paidAt,
            idempotencyKey: randomUUID(),
          }),
        },
      )
      return {
        status: response.status,
        body: (await response.json()) as PaymentResponse,
      }
    }

    // QA reproduction: one PHP 1,000.00 transfer is recorded on one invoice.
    const transfer = { reference: "BDO-778120", methodId: bank.id }
    const recorded = await pay(first.id, { ...transfer, amount: "1000.00" })
    assert.equal(recorded.status, 201, JSON.stringify(recorded.body))

    // It can no longer be recorded at full value on another invoice of the
    // same client (trimmed, in any case), by another admin, or for another client.
    for (const [invoiceId, reference, actor] of [
      [second.id, "BDO-778120", admin],
      [second.id, " BDO-778120 ", otherAdmin],
      [second.id, "bdo-778120", admin],
      [foreign.id, "BDO-778120", otherAdmin],
    ] as const) {
      const duplicate = await pay(
        invoiceId,
        { ...transfer, reference, amount: "1000.00" },
        actor,
      )
      assert.equal(duplicate.status, 409, invoiceId)
      assert.equal(duplicate.body.error, duplicateReceipt)
    }
    // A different amount on the same invoice is refused with the same advice.
    const changed = await pay(first.id, { ...transfer, amount: "999.00" })
    assert.equal(changed.status, 409)
    assert.equal(changed.body.error, duplicateReceipt)
    // An exact resubmission under a new request key, by any admin, returns
    // the original payment without recording it again.
    const replay = await pay(
      first.id,
      { ...transfer, amount: "1000.00" },
      otherAdmin,
    )
    assert.equal(replay.status, 200)
    assert.equal(replay.body.created, false)
    assert.equal(replay.body.payment?.id, recorded.body.payment?.id)

    // One transfer that pays several invoices is split into suffixed parts.
    const split = { reference: "BDO-555", methodId: bank.id }
    for (const [invoiceId, suffix, amount] of [
      [second.id, "A", "600.00"],
      [foreign.id, "B", "400.00"],
    ])
      assert.equal(
        (
          await pay(invoiceId, {
            ...split,
            reference: `${split.reference}-${suffix}`,
            amount,
          })
        ).status,
        201,
      )
    // The same reference under a different method is a different receipt.
    assert.equal(
      (
        await pay(second.id, {
          ...transfer,
          methodId: cash.id,
          amount: "1.00",
        })
      ).status,
      201,
    )

    // Concurrent writers of one receipt on different invoices create one row.
    const race = await Promise.all(
      [first.id, second.id].map((invoiceId, index) =>
        pay(
          invoiceId,
          { reference: "RACE-QA-01", methodId: cash.id, amount: "5.00" },
          index ? otherAdmin : admin,
        ),
      ),
    )
    assert.deepEqual(race.map(({ status }) => status).sort(), [201, 409])

    // PostgreSQL enforces the global receipt identity too.
    const [index] = await prisma.$queryRaw<{ global: string | null }[]>`
      SELECT to_regclass('public."InvoicePayment_offline_receipt_key"')::text AS global`
    assert.equal(index.global, '"InvoicePayment_offline_receipt_key"')
    const inserted = await prisma.$executeRaw`
      INSERT INTO "InvoicePayment" ("id", "invoiceId", "amount", "paidAt", "reference", "methodLabel", "createdById", "idempotencyKey")
      VALUES (${randomUUID()}, ${second.id}, 1, ${new Date(paidAt)}, ${" BDO-778120"}, ${bank.label}, ${admin.id}, ${randomUUID()})
      ON CONFLICT DO NOTHING`
    assert.equal(inserted, 0)

    const payments = await prisma.invoicePayment.groupBy({
      by: ["invoiceId"],
      _count: true,
      _sum: { amount: true },
    })
    const byInvoice = new Map(
      payments.map((row) => [
        row.invoiceId,
        [row._count, row._sum.amount?.toFixed(2)],
      ]),
    )
    // Collected once: 1,000.00 (+ one race row of 5.00 on either invoice).
    const raced = byInvoice.get(first.id)?.[0] === 2 ? first.id : second.id
    assert.deepEqual(
      byInvoice.get(first.id),
      raced === first.id ? [2, "1005.00"] : [1, "1000.00"],
    )
    assert.deepEqual(
      byInvoice.get(second.id),
      raced === second.id ? [3, "606.00"] : [2, "601.00"],
    )
    assert.deepEqual(byInvoice.get(foreign.id), [1, "400.00"])
    assert.equal(
      await prisma.serviceOperationLog.count({
        where: { event: "INVOICE_PAYMENT_RECORDED" },
      }),
      5,
    )
  },
)
