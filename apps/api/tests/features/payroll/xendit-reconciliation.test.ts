import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import {
  actor,
  seedBatch,
  sourceRun,
  startDisbursements,
} from "../../support/pg035-disbursements.js"

test(
  "reconciliation reads verified test payouts, reversals and scoped roles",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startDisbursements(t)
    const admin = await actor(prisma, "phase3-admin")
    const reader = await actor(prisma, "phase3-reader", "SUPERADMIN")
    const staff = await actor(prisma, "phase3-staff", "STAFF")
    const client = await actor(prisma, "phase3-client", "USER")
    const reviewer = await actor(prisma, "phase3-reviewer")
    const source = await sourceRun(
      prisma,
      admin.user.id,
      reader.user.id,
      "phase3",
      [{ amount: "18.05" }],
    )
    const batch = await seedBatch(
      prisma,
      source,
      admin.user.id,
      "phase3-batch",
      "BLOCKED",
    )
    const item = batch.items[0]!
    const destination = await prisma.payrollEmployeeDestination.create({
      data: {
        id: "phase3-synthetic-destination",
        employeeId: source.items[0]!.employeeId,
        channel: "PH_GCASH",
        holderName: "Synthetic",
        masked: "•••• 0001",
        ciphertext: "synthetic-private-ciphertext",
        nonce: "synthetic",
        tag: "synthetic",
        status: "APPROVED",
        submittedBy: admin.user.id,
      },
    })
    const date = new Date("2026-12-01T00:00:00Z")
    const provider = await prisma.payrollXenditPayout.create({
      data: {
        itemId: item.id,
        status: "SUCCEEDED",
        providerId: "po-phase3",
        providerUpdatedAt: date,
        requestHash: "synthetic",
      },
    })
    const attempt = await prisma.payrollXenditAttempt.create({
      data: {
        payoutId: provider.id,
        destinationId: destination.id,
        amount: "18.05",
        status: "SUCCEEDED",
        providerId: "po-phase3",
        providerUpdatedAt: date,
        requestedBy: admin.user.id,
        requestHash: "synthetic",
      },
    })
    const url = `${base}/payroll/runs/${source.run.id}/reconciliation`
    const get = (headers: Record<string, string>) => fetch(url, { headers })
    assert.equal((await get(staff.headers)).status, 403)
    assert.equal((await get(client.headers)).status, 403)
    assert.equal(
      (
        await fetch(url + "/observations", {
          method: "POST",
          headers: reader.headers,
        })
      ).status,
      403,
    )
    const first = await get(admin.headers)
    assert.equal(first.status, 200)
    const result = (await first.json()) as {
      status: string
      amounts: {
        approved: string
        providerConfirmed: string
        simulatedConfirmed: string
        unresolved: string
      }
    }
    assert.equal(result.status, "MATCHED")
    assert.deepEqual(result.amounts, {
      ...result.amounts,
      approved: "18.05",
      providerConfirmed: "18.05",
      simulatedConfirmed: "0.00",
      unresolved: "0.00",
    })
    assert.equal(
      JSON.stringify(result).includes("synthetic-private-ciphertext"),
      false,
    )
    const repeat = await (await get(reader.headers)).json()
    assert.deepEqual(repeat, result)
    const settings = {
      NODE_ENV: "test",
      PAYROLL_XENDIT_TEST_ENABLED: "true",
      PAYROLL_XENDIT_TEST_WALLET: "09000000000",
      XENDIT_TEST_SECRET_KEY: "xnd_development_mock",
      XENDIT_TEST_WEBHOOK_TOKEN: "phase3-token",
    }
    for (const [key, value] of Object.entries(settings)) {
      const before = process.env[key]
      process.env[key] = value
      t.after(() => {
        if (before === undefined) delete process.env[key]
        else process.env[key] = before
      })
    }
    let oldResponse = false
    const originalFetch = globalThis.fetch
    t.mock.method(
      globalThis,
      "fetch",
      async (
        input: Parameters<typeof originalFetch>[0],
        init?: RequestInit,
      ) => {
        const target = new URL(String(input))
        if (target.hostname !== "api.xendit.co")
          return originalFetch(input, init)
        assert.equal(target.pathname, "/v3/payouts/po-phase3")
        return Response.json({
          payout_id: "po-phase3",
          reference_id: `payroll-test-attempt-${attempt.id}`,
          destination_currency: "PHP",
          destination_amount: 1805,
          status: oldResponse ? "ACCEPTED" : "SUCCEEDED",
          updated: oldResponse
            ? "2026-11-30T00:00:00.000Z"
            : "2026-12-01T00:00:01.000Z",
        })
      },
    )
    const webhook = (event: string) =>
      fetch(`${base}/webhooks/xendit/payroll-test`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-callback-token": "phase3-token",
        },
        body: JSON.stringify({
          event,
          data: {
            reference_id: `payroll-test-attempt-${attempt.id}`,
            payout_id: "po-phase3",
          },
        }),
      })
    assert.equal((await webhook("v3_payout.succeeded")).status, 200)
    assert.equal((await webhook("v3_payout.succeeded")).status, 200)
    assert.equal(await prisma.payrollXenditWebhookEvent.count(), 1)
    oldResponse = true
    assert.equal((await webhook("v3_payout.updated")).status, 200)
    assert.equal(await prisma.payrollXenditWebhookEvent.count(), 2)
    const afterWebhook = (await (await get(admin.headers)).json()) as {
      status: string
      amounts: { providerConfirmed: string; unresolved: string }
    }
    assert.equal(afterWebhook.status, "MATCHED")
    assert.equal(afterWebhook.amounts.providerConfirmed, "18.05")
    assert.equal(afterWebhook.amounts.unresolved, "0.00")
    await prisma.$transaction([
      prisma.payrollXenditAttempt.update({
        where: { id: attempt.id },
        data: {
          status: "REVERSED",
          providerUpdatedAt: new Date(date.getTime() + 1000),
        },
      }),
      prisma.payrollXenditPayout.update({
        where: { id: provider.id },
        data: {
          status: "REVERSED",
          providerUpdatedAt: new Date(date.getTime() + 1000),
        },
      }),
    ])
    const reversed = (await (await get(admin.headers)).json()) as {
      amounts: {
        providerConfirmed: string
        reversed: string
        unresolved: string
      }
      exceptions: { rows: { category: string }[] }
    }
    assert.equal(reversed.amounts.providerConfirmed, "0.00")
    assert.equal(reversed.amounts.reversed, "18.05")
    assert.equal(reversed.amounts.unresolved, "18.05")
    assert.ok(
      reversed.exceptions.rows.some(
        ({ category }) => category === "REVERSED_PAYOUT",
      ),
    )
    assert.equal(
      (
        await fetch(url + "/observations", {
          method: "POST",
          headers: admin.headers,
        })
      ).status,
      200,
    )
    const exception =
      await prisma.payrollReconciliationException.findFirstOrThrow({
        where: {
          calculationId: source.revision.id,
          category: "REVERSED_PAYOUT",
        },
      })
    const decision = await fetch(url + "/decisions", {
      method: "POST",
      headers: { ...reviewer.headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        category: exception.category,
        subjectId: exception.subjectId,
        version: exception.version,
        action: "RESOLVE",
        requestId: randomUUID(),
        reason: "Synthetic reversal reviewed",
        classification: "INVESTIGATION_CONCLUDED",
      }),
    })
    assert.equal(decision.status, 200)
    assert.equal(
      (
        await prisma.payrollReconciliationException.findUniqueOrThrow({
          where: {
            calculationId_category_subjectId: {
              calculationId: exception.calculationId,
              category: exception.category,
              subjectId: exception.subjectId,
            },
          },
        })
      ).status,
      "RESOLVED",
    )
    assert.equal(
      (
        await prisma.payrollRunItem.findUniqueOrThrow({
          where: { id: source.items[0]!.id },
        })
      ).netAmount?.toFixed(2),
      "18.05",
    )
  },
)
