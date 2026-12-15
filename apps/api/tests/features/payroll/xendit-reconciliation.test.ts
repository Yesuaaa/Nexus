import { processNextPayrollWebhook } from "../../../src/features/payroll/payroll-xendit-payout.js"
import {
  payrollPayoutRequestHash,
  payrollXenditConfig,
} from "../../../src/features/payroll/payroll-xendit-payout.js"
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
      PAYROLL_XENDIT_TEST_BUSINESS_ID: "test-business",
    }
    for (const [key, value] of Object.entries(settings)) {
      const before = process.env[key]
      process.env[key] = value
      t.after(() => {
        if (before === undefined) delete process.env[key]
        else process.env[key] = before
      })
    }
    const originalFetch = globalThis.fetch
    const legacyLookup: { evidence?: Record<string, unknown> } = {}
    let legacyLookups = 0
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
        if (
          legacyLookup.evidence &&
          target.pathname === "/v3/payouts/po-legacy"
        ) {
          legacyLookups++
          return Response.json(legacyLookup.evidence)
        }
        throw new Error("An authenticated webhook must not query Xendit")
      },
    )
    const webhook = (
      event: string,
      status: string,
      updated: string,
      businessId = "test-business",
    ) =>
      fetch(`${base}/webhooks/xendit/payroll-test`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-callback-token": "phase3-token",
        },
        body: JSON.stringify({
          event,
          business_id: businessId,
          created: updated,
          data: {
            reference_id: `payroll-test-attempt-${attempt.id}`,
            payout_id: "po-phase3",
            destination_currency: "PHP",
            destination_amount: 1805,
            status,
            updated,
          },
        }),
      })
    const succeeded = () =>
      webhook("v3_payout.succeeded", "SUCCEEDED", "2026-12-01T00:00:01.000Z")
    assert.equal((await succeeded()).status, 200)
    assert.equal((await succeeded()).status, 200)
    assert.equal(await prisma.payrollXenditWebhookEvent.count(), 1)
    assert.equal(
      (
        await webhook(
          "v3_payout.pending_compliance",
          "PENDING_COMPLIANCE_ASSESSMENT",
          "2026-12-01T00:00:02.000Z",
        )
      ).status,
      200,
    )
    assert.equal(await prisma.payrollXenditWebhookEvent.count(), 2)
    await processNextPayrollWebhook()
    await processNextPayrollWebhook()
    const afterWebhook = (await (await get(admin.headers)).json()) as {
      status: string
      amounts: { providerConfirmed: string; unresolved: string }
    }
    assert.equal(afterWebhook.status, "MATCHED")
    assert.equal(afterWebhook.amounts.providerConfirmed, "18.05")
    assert.equal(afterWebhook.amounts.unresolved, "0.00")
    assert.equal(
      (
        await webhook(
          "v3_payout.failed",
          "FAILED",
          "2026-12-01T00:00:04.000Z",
          "unexpected-business",
        )
      ).status,
      200,
    )
    await processNextPayrollWebhook()
    const investigations = `${base}/payroll/disbursements/webhook-investigations`
    assert.equal(
      (await fetch(investigations, { headers: staff.headers })).status,
      403,
    )
    const investigation = await fetch(investigations, {
      headers: reader.headers,
    })
    assert.equal(investigation.status, 200)
    const review = (await investigation.json()) as {
      rows: { processingState: string }[]
    }
    assert.deepEqual(
      review.rows.map((row) => row.processingState),
      ["INVESTIGATE_BUSINESS"],
    )
    assert.equal(
      (
        await prisma.payrollXenditAttempt.findUniqueOrThrow({
          where: { id: attempt.id },
        })
      ).status,
      "SUCCEEDED",
    )
    const heldId = "e".repeat(64)
    const reversedAt = "2026-12-01T00:00:03.000Z"
    await prisma.payrollXenditWebhookEvent.create({
      data: {
        id: heldId,
        attemptId: attempt.id,
        event: "v3_payout.reversed",
        processingState: "INVESTIGATE_REVERSAL_ORDER",
        providerUpdatedAt: new Date(reversedAt),
        evidence: {
          business_id: "test-business",
          reference_id: "payroll-test-attempt-" + attempt.id,
          payout_id: "po-phase3",
          destination_currency: "PHP",
          destination_amount: 1805,
          updated: reversedAt,
          status: "REVERSED",
        },
      },
    })
    const reprocess = (id: string, headers: Record<string, string>) =>
      fetch(`${investigations}/${id}/reprocess`, { method: "POST", headers })
    assert.equal((await reprocess(heldId, reader.headers)).status, 403)
    assert.equal((await reprocess(heldId, admin.headers)).status, 202)
    assert.equal((await reprocess(heldId, admin.headers)).status, 409)
    assert.equal(
      await prisma.workforceManagementChange.count({
        where: {
          actorAccountId: admin.user.id,
          changes: { path: ["eventId"], equals: heldId },
        },
      }),
      1,
    )
    await processNextPayrollWebhook()
    assert.equal(
      (
        await prisma.payrollXenditWebhookEvent.findUniqueOrThrow({
          where: { id: heldId },
        })
      ).processingState,
      "PROCESSED",
    )
    assert.equal(
      (
        await webhook(
          "v3_payout.reversed",
          "REVERSED",
          "2026-12-01T00:00:03.000Z",
        )
      ).status,
      200,
    )
    await processNextPayrollWebhook()
    assert.deepEqual(
      (
        await prisma.payrollXenditWebhookEvent.findMany({
          where: { attemptId: attempt.id },
          orderBy: { providerUpdatedAt: "asc" },
        })
      ).map(({ event }) => event),
      [
        "v3_payout.succeeded",
        "v3_payout.pending_compliance",
        "v3_payout.reversed",
        "v3_payout.reversed",
      ],
    )
    const reversed = (await (await get(admin.headers)).json()) as {
      amounts: {
        providerConfirmed: string
        reversed: string
        unresolved: string
      }
      exceptions: { rows: { category: string }[] }
    }
    assert.equal(reversed.amounts.providerConfirmed, "0.00")
    const legacySource = await sourceRun(
      prisma,
      admin.user.id,
      reader.user.id,
      "legacy-webhook",
      [{ amount: "18.05" }],
    )
    const legacyBatch = await seedBatch(
      prisma,
      legacySource,
      admin.user.id,
      "legacy-webhook",
    )
    const legacy = await prisma.payrollXenditPayout.create({
      data: {
        itemId: legacyBatch.items[0]!.id,
        providerId: "po-legacy",
        status: "ACCEPTED",
        requestHash: payrollPayoutRequestHash(
          payrollXenditConfig()!,
          legacyBatch.items[0]!.amount,
        ),
      },
    })
    legacyLookup.evidence = {
      business_id: "test-business",
      payout_id: "po-legacy",
      reference_id: "payroll-test-" + legacy.id,
      status: "SUCCEEDED",
      updated: reversedAt,
      destination_currency: "PHP",
      destination_amount: 1805,
    }
    const legacyReceipt = await fetch(`${base}/webhooks/xendit/payroll-test`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-callback-token": "phase3-token",
      },
      body: JSON.stringify({
        event: "v3_payout.succeeded",
        business_id: "test-business",
        created: reversedAt,
        data: legacyLookup.evidence,
      }),
    })
    assert.equal(legacyReceipt.status, 200)
    assert.equal(legacyLookups, 0)
    await processNextPayrollWebhook()
    assert.equal(legacyLookups, 1)
    assert.equal(
      (
        await prisma.payrollXenditPayout.findUniqueOrThrow({
          where: { id: legacy.id },
        })
      ).status,
      "SUCCEEDED",
    )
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

test(
  "reconciliation does not count a mismatched provider amount as confirmed",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startDisbursements(t)
    const admin = await actor(prisma, "mismatch-admin")
    const reader = await actor(prisma, "mismatch-reader", "SUPERADMIN")
    const source = await sourceRun(
      prisma,
      admin.user.id,
      reader.user.id,
      "provider-mismatch",
      [{ amount: "18.05" }],
    )
    const batch = await seedBatch(
      prisma,
      source,
      admin.user.id,
      "provider-mismatch-batch",
      "BLOCKED",
    )
    const destination = await prisma.payrollEmployeeDestination.create({
      data: {
        id: "provider-mismatch-destination",
        employeeId: source.items[0]!.employeeId,
        channel: "PH_GCASH",
        holderName: "Test",
        masked: "•••• 0001",
        ciphertext: "test",
        nonce: "test",
        tag: "test",
        status: "APPROVED",
        submittedBy: admin.user.id,
      },
    })
    const timestamp = new Date("2026-12-01T00:00:00Z")
    const payout = await prisma.payrollXenditPayout.create({
      data: {
        itemId: batch.items[0]!.id,
        status: "SUCCEEDED",
        providerId: "po-mismatch",
        providerUpdatedAt: timestamp,
        requestHash: "synthetic",
      },
    })
    await prisma.payrollXenditAttempt.create({
      data: {
        payoutId: payout.id,
        destinationId: destination.id,
        amount: "12.00",
        currency: "PHP",
        status: "SUCCEEDED",
        providerId: "po-mismatch",
        providerUpdatedAt: timestamp,
        requestedBy: admin.user.id,
        requestHash: "synthetic",
      },
    })
    const response = await fetch(
      `${base}/payroll/runs/${source.run.id}/reconciliation`,
      { headers: admin.headers },
    )
    assert.equal(response.status, 200)
    const result = (await response.json()) as {
      amounts: { providerConfirmed: string; unresolved: string }
      exceptions: { rows: { category: string }[] }
    }
    assert.equal(result.amounts.providerConfirmed, "0.00")
    assert.equal(result.amounts.unresolved, "18.05")
    assert.ok(
      result.exceptions.rows.some(
        (entry) => entry.category === "AMOUNT_MISMATCH",
      ),
    )
  },
)
