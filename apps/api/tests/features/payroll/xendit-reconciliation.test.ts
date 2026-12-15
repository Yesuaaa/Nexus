import { processNextPayrollWebhook } from "../../../src/features/payroll/payroll-xendit-payout.js"
import {
  payrollPayoutRequestHash,
  payrollXenditConfig,
  sendPayrollAttempt,
} from "../../../src/features/payroll/payroll-xendit-payout.js"
import { encryptPayrollDestination } from "../../../src/features/payroll/payroll-destination-encryption.js"
import { billingPayrollReport } from "../../../src/features/billing/billing-payroll-report.js"
import { billingCashPlanning } from "../../../src/features/billing/billing-cash-planning.js"
import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import { test, type TestContext } from "node:test"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { closeServer, listen } from "../../support/pglite-app.js"
import {
  actor,
  seedBatch,
  sourceRun,
  startDisbursements,
} from "../../support/pg035-disbursements.js"

async function startProviderFixture(t: TestContext) {
  if (process.env.PAYROLL_R0172_NATIVE !== "1") return startDisbursements(t)
  const url = new URL(process.env.DATABASE_URL ?? "")
  assert.equal(process.env.NODE_ENV, "test")
  assert.equal(process.env.DIRECT_URL, url.href)
  assert.equal(url.host, "127.0.0.1:5433")
  assert.equal(url.username, "nexus")
  assert.match(
    url.pathname,
    /^\/nexus_(?:r0172_test_(?:exact|mismatch)|r0175_test)$/,
  )
  const prisma = getPrisma()!
  t.after(disconnectPrisma)
  const [identity] = await prisma.$queryRaw<{ name: string; role: string }[]>`
    SELECT current_database() AS name, current_user AS role
  `
  assert.deepEqual(identity, { name: url.pathname.slice(1), role: "nexus" })
  assert.equal(await prisma.user.count(), 0)
  const originalSecret = process.env.JWT_SECRET
  process.env.JWT_SECRET = randomBytes(32).toString("base64url")
  const { server, origin } = await listen(createApp())
  t.after(async () => {
    await closeServer(server)
    if (originalSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = originalSecret
  })
  return { prisma, base: origin + "/api" }
}

test(
  "reconciliation reads verified test payouts, reversals and scoped roles",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startProviderFixture(t)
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
      outstanding: string
      employees: { rows: { outstanding: string }[] }
      amounts: {
        approved: string
        providerConfirmed: string
        simulatedConfirmed: string
        unresolved: string
      }
    }
    assert.equal(result.status, "MATCHED")
    assert.equal(result.outstanding, "18.05")
    assert.equal(result.employees.rows[0]?.outstanding, "18.05")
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
    for (const reply of await Promise.all([succeeded(), succeeded()]))
      assert.equal(reply.status, 200)
    assert.equal(await prisma.payrollXenditWebhookEvent.count(), 1)
    await Promise.all([
      processNextPayrollWebhook(),
      processNextPayrollWebhook(),
    ])
    assert.equal(
      await prisma.payrollXenditWebhookEvent.count({
        where: { attemptId: attempt.id, processingState: "PROCESSED" },
      }),
      1,
    )
    assert.equal(await prisma.payrollVerifiedSettlement.count(), 0)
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
    assert.equal(await prisma.payrollVerifiedSettlement.count(), 0)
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
    const legacyEvidence = {
      payout_id: "po-legacy",
      status: "SUCCEEDED",
      updated: reversedAt,
      destination_currency: "PHP",
      destination_amount: 1805,
    }
    const postLegacy = (evidence: object) =>
      fetch(base + "/webhooks/xendit/payroll-test", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-callback-token": "phase3-token",
        },
        body: JSON.stringify({
          event: "v3_payout.succeeded",
          business_id: "test-business",
          created: reversedAt,
          data: evidence,
        }),
      })
    const reference_id = "payroll-test-" + legacy.id
    const storedLegacy = { ...legacyEvidence, reference_id }
    for (const receipt of await Promise.all([
      postLegacy(storedLegacy),
      postLegacy(storedLegacy),
    ]))
      assert.equal(receipt.status, 200)
    await Promise.all([
      processNextPayrollWebhook(),
      processNextPayrollWebhook(),
    ])
    assert.equal(
      await prisma.payrollXenditWebhookEvent.count({
        where: {
          attemptId: null,
          processingState: "INVESTIGATE_LEGACY_REFERENCE",
        },
      }),
      1,
    )

    const evidenceCases = [
      [legacyEvidence, "INVESTIGATE_MISSING_ATTEMPT"],
      [{ ...storedLegacy, destination_amount: 1804 }, "INVESTIGATE_AMOUNT"],
      [
        { ...storedLegacy, destination_currency: "USD" },
        "INVESTIGATE_CURRENCY",
      ],
      [
        {
          ...legacyEvidence,
          reference_id: "payroll-test-attempt-" + randomUUID(),
        },
        "INVESTIGATE_UNKNOWN_ATTEMPT",
      ],
      [
        {
          ...legacyEvidence,
          reference_id: "payroll-test-attempt-" + attempt.id,
        },
        "INVESTIGATE_PROVIDER_REFERENCE",
      ],
    ] as const
    for (const [evidence, classification] of evidenceCases) {
      assert.equal((await postLegacy(evidence)).status, 200)
      await processNextPayrollWebhook()
      const event = await prisma.payrollXenditWebhookEvent.findFirstOrThrow({
        where: { attemptId: null, processingState: classification },
      })
      assert.equal(
        (event.evidence as { payout_id: string }).payout_id,
        "po-legacy",
      )
    }
    const originalEvents = await prisma.payrollXenditWebhookEvent.findMany({
      orderBy: { id: "asc" },
    })
    const heldEvent = originalEvents.find(
      ({ processingState }) =>
        processingState === "INVESTIGATE_LEGACY_REFERENCE",
    )!
    assert.equal((await reprocess(heldEvent.id, admin.headers)).status, 409)
    assert.equal((await postLegacy(storedLegacy)).status, 200)
    await processNextPayrollWebhook()
    assert.deepEqual(
      await prisma.payrollXenditWebhookEvent.findMany({
        orderBy: { id: "asc" },
      }),
      originalEvents,
    )

    for (const { headers } of [admin, reader]) {
      const response = await fetch(investigations, { headers })
      assert.equal(response.status, 200)
      const queue = (await response.json()) as {
        rows: { providerReference: string; attribution: string }[]
      }
      assert.equal(
        queue.rows.filter(
          ({ providerReference }) => providerReference === "po-legacy",
        ).length,
        6,
      )
      assert.ok(
        queue.rows.every(({ attribution }) => attribution === "UNVERIFIED"),
      )
    }
    const limited = await actor(prisma, "legacy-limited")
    await prisma.user.update({
      where: { id: limited.user.id },
      data: { adminPageAccess: ["payroll-runs:read"] },
    })
    for (const { headers } of [staff, client, limited])
      assert.equal((await fetch(investigations, { headers })).status, 403)

    const payoutPath =
      base +
      "/payroll/disbursements/" +
      legacyBatch.id +
      "/items/" +
      legacyBatch.items[0]!.id +
      "/xendit-test"
    for (const body of [
      { retry: true },
      { resume: true },
      {},
      { residual: { requestId: randomUUID(), expectedAmount: "18.05" } },
    ]) {
      const response = await fetch(payoutPath, {
        method: "POST",
        headers: { ...admin.headers, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      assert.equal(response.status, 409)
    }
    assert.deepEqual(
      await prisma.payrollXenditPayout.findUniqueOrThrow({
        where: { id: legacy.id },
      }),
      legacy,
    )
    assert.equal(
      await prisma.payrollXenditAttempt.count({
        where: { payoutId: legacy.id },
      }),
      0,
    )
    assert.equal(await prisma.payrollVerifiedSettlement.count(), 0)
    const legacyReconciliation = await fetch(
      base + "/payroll/runs/" + legacySource.run.id + "/reconciliation",
      { headers: admin.headers },
    )
    assert.equal(legacyReconciliation.status, 200)
    const legacyView = (await legacyReconciliation.json()) as typeof reversed
    assert.equal(legacyView.amounts.providerConfirmed, "0.00")
    assert.equal(legacyView.amounts.unresolved, "18.05")
    assert.ok(
      legacyView.exceptions.rows.some(
        ({ category }) => category === "UNCERTAIN_PAYOUT",
      ),
    )
    assert.equal(
      (await postLegacy({ ...legacyEvidence, payout_id: "po-phase3" })).status,
      200,
    )
    await processNextPayrollWebhook()
    const blockedRetry = await fetch(
      base +
        "/payroll/disbursements/" +
        batch.id +
        "/items/" +
        item.id +
        "/xendit-test",
      {
        method: "POST",
        headers: { ...admin.headers, "Content-Type": "application/json" },
        body: JSON.stringify({ retry: true }),
      },
    )
    assert.equal(blockedRetry.status, 409)
    assert.match(
      ((await blockedRetry.json()) as { error: string }).error,
      /Finance review/,
    )
    assert.equal(
      await prisma.payrollXenditAttempt.count({
        where: { payoutId: attempt.payoutId },
      }),
      1,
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
    const { prisma, base } = await startProviderFixture(t)
    const admin = await actor(prisma, "mismatch-admin")
    const reader = await actor(prisma, "mismatch-reader", "SUPERADMIN")
    const finance = await actor(prisma, "mismatch-finance")
    const source = await sourceRun(
      prisma,
      admin.user.id,
      reader.user.id,
      "provider-mismatch",
      [{ amount: "0.10" }],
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
    const attempt = await prisma.payrollXenditAttempt.create({
      data: {
        payoutId: payout.id,
        destinationId: destination.id,
        amount: "0.10",
        currency: "PHP",
        status: "SUCCEEDED",
        providerId: "po-mismatch",
        providerUpdatedAt: timestamp,
        requestedBy: admin.user.id,
        requestHash: "synthetic",
      },
    })
    for (const [key, value] of Object.entries({
      NODE_ENV: "test",
      PAYROLL_XENDIT_TEST_ENABLED: "true",
      PAYROLL_XENDIT_TEST_WALLET: "09000000000",
      XENDIT_TEST_SECRET_KEY: "xnd_development_mock",
      XENDIT_TEST_WEBHOOK_TOKEN: "mismatch-token",
      PAYROLL_XENDIT_TEST_BUSINESS_ID: "test-business",
    })) {
      const previous = process.env[key]
      process.env[key] = value
      t.after(() => {
        if (previous === undefined) delete process.env[key]
        else process.env[key] = previous
      })
    }
    const originalFetch = globalThis.fetch
    t.mock.method(
      globalThis,
      "fetch",
      async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
        assert.equal(
          new URL(String(input)).hostname,
          "127.0.0.1",
          "Only the fixture API may be contacted",
        )
        return originalFetch(input, init)
      },
    )
    const webhook = (currency = "PHP") =>
      fetch(base + "/webhooks/xendit/payroll-test", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-callback-token": "mismatch-token",
        },
        body: JSON.stringify({
          event: "v3_payout.succeeded",
          business_id: "test-business",
          created: timestamp.toISOString(),
          data: {
            reference_id: "payroll-test-attempt-" + attempt.id,
            payout_id: "po-mismatch",
            destination_currency: currency,
            destination_amount: 9,
            status: "SUCCEEDED",
            updated: timestamp.toISOString(),
          },
        }),
      })
    for (const reply of await Promise.all([webhook(), webhook()]))
      assert.equal(reply.status, 200)
    await processNextPayrollWebhook()
    const event = await prisma.payrollXenditWebhookEvent.findFirstOrThrow()
    assert.equal(event.processingState, "INVESTIGATE_AMOUNT")
    assert.equal(event.attemptId, attempt.id)
    assert.equal(await prisma.payrollXenditWebhookEvent.count(), 1)
    assert.equal(await prisma.payrollVerifiedSettlement.count(), 0)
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
    assert.equal(result.amounts.unresolved, "0.10")
    assert.ok(
      result.exceptions.rows.some(
        (entry) => entry.category === "AMOUNT_MISMATCH",
      ),
    )

    const retry = await fetch(
      base +
        "/payroll/disbursements/" +
        batch.id +
        "/items/" +
        batch.items[0]!.id +
        "/xendit-test",
      {
        method: "POST",
        headers: { ...admin.headers, "Content-Type": "application/json" },
        body: JSON.stringify({ retry: true }),
      },
    )
    assert.equal(retry.status, 409)
    assert.match(
      ((await retry.json()) as { error: string }).error,
      /Finance review/,
    )
    assert.equal(await prisma.payrollXenditAttempt.count(), 1)

    const settlementPath =
      base +
      "/payroll/runs/" +
      source.run.id +
      "/reconciliation/verified-settlements"
    const facts = {
      itemId: source.items[0]!.id,
      providerAttemptId: attempt.id,
      currency: "PHP",
      amount: "0.09",
      paymentDate: "2026-01-01",
      method: "BANK_TRANSFER",
      reference: "synthetic-bank-receipt",
      evidence: "Independently inspected synthetic bank statement",
      reason: "Fixture evidence independently verified",
      confirmedLive: true,
    }
    const confirm = (headers: Record<string, string>, evidence: object) =>
      fetch(settlementPath, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(evidence),
      })
    assert.equal((await confirm(reader.headers, facts)).status, 403)
    assert.equal((await confirm(admin.headers, facts)).status, 403)
    assert.equal(
      (
        await confirm(finance.headers, {
          ...facts,
          providerAttemptId: randomUUID(),
        })
      ).status,
      409,
    )
    const confirmations = await Promise.all([
      confirm(finance.headers, facts),
      confirm(finance.headers, {
        ...facts,
        reference: "concurrent-bank-receipt",
      }),
    ])
    assert.deepEqual(
      confirmations.map(({ status }) => status).sort(),
      [201, 409],
      await Promise.all(confirmations.map((response) => response.text())).then(
        JSON.stringify,
      ),
    )
    const original = await prisma.payrollVerifiedSettlement.findFirstOrThrow()
    assert.equal(original.amount.toFixed(2), "0.09")
    assert.equal(original.verifiedById, finance.user.id)
    assert.ok(original.evidence.includes(attempt.id))
    assert.equal(
      await prisma.workforceManagementChange.count({
        where: {
          subjectId: facts.itemId,
          subjectType: "PAYROLL_VERIFIED_SETTLEMENT",
        },
      }),
      1,
    )
    assert.equal(
      (
        await confirm(finance.headers, {
          ...facts,
          reference: "different-reference",
        })
      ).status,
      409,
    )
    assert.equal((await webhook()).status, 200)
    assert.equal(await prisma.payrollXenditWebhookEvent.count(), 1)
    assert.equal(await prisma.payrollVerifiedSettlement.count(), 1)
    const after = await fetch(
      base + "/payroll/runs/" + source.run.id + "/reconciliation",
      { headers: finance.headers },
    )
    assert.equal(
      ((await after.json()) as typeof result).amounts.unresolved,
      "0.01",
    )
    const reversal = {
      ...facts,
      providerAttemptId: null,
      reversesId: original.id,
      reference: "synthetic-reversal",
    }
    assert.equal((await confirm(finance.headers, reversal)).status, 201)
    assert.equal(
      (
        await confirm(finance.headers, {
          ...reversal,
          reference: "second-reversal",
        })
      ).status,
      409,
    )
    assert.equal((await webhook("USD")).status, 200)
    await processNextPayrollWebhook()
    assert.equal(
      await prisma.payrollXenditWebhookEvent.count({
        where: { processingState: "INVESTIGATE_CURRENCY" },
      }),
      1,
    )
    assert.equal(await prisma.payrollVerifiedSettlement.count(), 2)
    const reversed = await fetch(
      base + "/payroll/runs/" + source.run.id + "/reconciliation",
      { headers: finance.headers },
    )
    assert.equal(
      ((await reversed.json()) as typeof result).amounts.unresolved,
      "0.10",
    )
  },
)

test(
  "authorized residual payout reserves and dispatches only the verified balance",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startProviderFixture(t)
    const admin = await actor(prisma, "residual-admin")
    const finance = await actor(prisma, "residual-finance")
    const superadmin = await actor(prisma, "residual-super", "SUPERADMIN")
    const staff = await actor(prisma, "residual-staff", "STAFF")
    const client = await actor(prisma, "residual-client", "USER")
    const limited = await actor(prisma, "residual-limited")
    await prisma.user.update({
      where: { id: limited.user.id },
      data: { adminPageAccess: ["payroll-runs:read"] },
    })
    const source = await sourceRun(
      prisma,
      admin.user.id,
      finance.user.id,
      "residual",
      [{ amount: "10000.00" }],
    )
    const batch = await seedBatch(
      prisma,
      source,
      admin.user.id,
      "residual-test",
      "BLOCKED",
    )
    const item = batch.items[0]!
    const obligation = source.items[0]!
    const settings = {
      NODE_ENV: "test",
      PAYROLL_XENDIT_TEST_ENABLED: "true",
      PAYROLL_XENDIT_TEST_WALLET: "09000000000",
      XENDIT_TEST_SECRET_KEY: "xnd_development_mock",
      XENDIT_TEST_WEBHOOK_TOKEN: "residual-token",
      PAYROLL_XENDIT_TEST_BUSINESS_ID: "test-business",
      PAYROLL_XENDIT_PAUSE_NEW_DISPATCH: "false",
      PAYROLL_DESTINATION_ENCRYPTION_KEY: "12".repeat(32),
    }
    for (const [key, value] of Object.entries(settings)) {
      const previous = process.env[key]
      process.env[key] = value
      t.after(() => {
        if (previous === undefined) delete process.env[key]
        else process.env[key] = previous
      })
    }
    const config = payrollXenditConfig()!
    const destinationId = "residual-synthetic-destination"
    const encrypted = encryptPayrollDestination(
      "TEST-GCASH-0001",
      obligation.employeeId,
      destinationId,
    )
    await prisma.payrollEmployeeDestination.create({
      data: {
        id: destinationId,
        employeeId: obligation.employeeId,
        channel: "PH_GCASH",
        holderName: "Synthetic",
        masked: "•••• 0001",
        status: "APPROVED",
        submittedBy: admin.user.id,
        ciphertext: encrypted.ciphertext,
        nonce: encrypted.nonce,
        tag: encrypted.tag,
        keyVersion: encrypted.version,
      },
    })
    const payout = await prisma.payrollXenditPayout.create({
      data: {
        itemId: item.id,
        status: "ACCEPTED",
        providerId: "po-residual-original",
        providerUpdatedAt: new Date("2026-01-01T00:00:00Z"),
        requestHash: payrollPayoutRequestHash(config, item.amount),
      },
    })
    const original = await prisma.payrollXenditAttempt.create({
      data: {
        payoutId: payout.id,
        destinationId,
        status: "ACCEPTED",
        providerId: payout.providerId,
        providerUpdatedAt: payout.providerUpdatedAt,
        amount: item.amount,
        requestedBy: admin.user.id,
        requestHash: "synthetic-original",
      },
    })
    const dispatches: { key: string | null; amount: number }[] = []
    const realFetch = globalThis.fetch
    t.mock.method(
      globalThis,
      "fetch",
      async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
        const url = new URL(String(input))
        if (url.hostname !== "api.xendit.co") {
          assert.equal(url.hostname, "127.0.0.1")
          return realFetch(input, init)
        }
        assert.equal(url.pathname, "/v3/payouts")
        assert.equal(init?.method, "POST")
        const body = JSON.parse(String(init.body)) as {
          reference_id: string
          payout_details: { source_amount: number }
        }
        const key = new Headers(init.headers).get("idempotency-key")
        dispatches.push({ key, amount: body.payout_details.source_amount })
        return Response.json({
          payout_id: "po-" + key,
          reference_id: body.reference_id,
          destination_currency: "PHP",
          destination_amount: body.payout_details.source_amount,
          status: "ACCEPTED",
          updated: "2026-01-02T00:00:00Z",
        })
      },
    )
    const post = (url: string, body: object, headers: Record<string, string>) =>
      fetch(base + url, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
    const route =
      "/payroll/disbursements/" +
      batch.id +
      "/items/" +
      item.id +
      "/xendit-test"
    const authorize = (
      expectedAmount: string,
      requestId = randomUUID(),
      headers = admin.headers,
    ) => post(route, { residual: { requestId, expectedAmount } }, headers)
    const success = async (
      attemptId: string,
      providerId: string,
      minor: number,
    ) => {
      const time = "2026-01-03T00:00:00Z"
      const response = await post(
        "/webhooks/xendit/payroll-test",
        {
          event: "v3_payout.succeeded",
          business_id: "test-business",
          created: time,
          data: {
            payout_id: providerId,
            reference_id: "payroll-test-attempt-" + attemptId,
            destination_amount: minor,
            destination_currency: "PHP",
            status: "SUCCEEDED",
            updated: time,
          },
        },
        { "x-callback-token": "residual-token" },
      )
      assert.equal(response.status, 200)
      await processNextPayrollWebhook()
    }
    const settlementPath =
      "/payroll/runs/" + source.run.id + "/reconciliation/verified-settlements"
    const confirm = (
      attemptId: string,
      amount: string,
      headers = finance.headers,
    ) =>
      post(
        settlementPath,
        {
          itemId: obligation.id,
          providerAttemptId: attemptId,
          currency: "PHP",
          amount,
          paymentDate: "2026-01-03",
          method: "BANK_TRANSFER",
          reference: "receipt-" + attemptId,
          evidence: "Synthetic independently verified payment",
          reason: "Independent verification",
          confirmedLive: true,
        },
        headers,
      )
    const counts = () =>
      prisma.payrollXenditAttempt.count({ where: { payoutId: payout.id } })
    const assertOutstanding = async (outstanding: string, settled: string) => {
      const report = await billingPayrollReport({
        from: "0001-01-01",
        to: "9999-12-31",
        asOf: "",
      })
      const row = report.rows.find(({ id }) => id === source.run.id)
      assert.deepEqual(
        [row?.payroll.outstanding, row?.payroll.confirmed],
        [outstanding, settled],
      )
      const planning = await billingCashPlanning({
        from: "",
        to: "",
        search: "",
        type: "",
        direction: "",
        status: "",
        sortBy: "",
        sortOrder: "",
      })
      const planned = planning.rows.find(({ id }) => id === source.run.id)
      assert.equal(
        planned?.cells[5],
        outstanding === "0.00" ? undefined : outstanding,
      )
      if (planned) assert.equal(planned.verifiedSettlements, settled)
      const reconciliation = await fetch(
        base + "/payroll/runs/" + source.run.id + "/reconciliation",
        {
          headers: finance.headers,
        },
      )
      assert.equal(reconciliation.status, 200)
      const snapshot = (await reconciliation.json()) as {
        outstanding: string
        amounts: { realPaid: string }
        employees: { rows: { outstanding: string }[] }
      }
      assert.deepEqual(
        [
          snapshot.outstanding,
          snapshot.amounts.realPaid,
          snapshot.employees.rows[0]?.outstanding,
        ],
        [outstanding, settled, outstanding],
      )
    }

    await assertOutstanding("10000.00", "0.00")
    await success(original.id, original.providerId!, 400000)
    assert.equal((await authorize("6000.00")).status, 409)
    assert.equal(
      (await post(route, { retry: true }, admin.headers)).status,
      409,
    )
    assert.equal(
      (await confirm(original.id, "4000.00", admin.headers)).status,
      403,
    )
    assert.equal((await confirm(original.id, "4000.00")).status, 201)
    await assertOutstanding("6000.00", "4000.00")
    assert.equal((await authorize("10000.00")).status, 409)
    for (const { headers } of [superadmin, staff, client, limited])
      assert.equal(
        (await authorize("6000.00", randomUUID(), headers)).status,
        403,
      )

    const requestIds = [randomUUID(), randomUUID()]
    const approvals = await Promise.all(
      requestIds.map((id) => authorize("6000.00", id)),
    )
    assert.deepEqual(
      approvals.map(({ status }) => status).sort(),
      [202, 409],
      await Promise.all(approvals.map((response) => response.text())).then(
        JSON.stringify,
      ),
    )
    const first =
      requestIds[approvals.findIndex(({ status }) => status === 202)]!
    assert.equal((await authorize("6000.00", first)).status, 202)
    assert.equal(await counts(), 2)
    assert.equal(dispatches.length, 0)
    assert.deepEqual(
      await prisma.payrollXenditAttempt.findUnique({
        where: { id: original.id },
      }),
      original,
    )
    assert.equal(await prisma.payrollVerifiedSettlement.count(), 1)
    const abandonedClaim = randomUUID()
    await prisma.payrollXenditAttempt.update({
      where: { id: first },
      data: {
        claimToken: abandonedClaim,
        claimExpiresAt: new Date(Date.now() - 1000),
      },
    })
    const claimed = await Promise.allSettled([
      sendPayrollAttempt(config, first),
      sendPayrollAttempt(config, first),
    ])
    assert.equal(
      claimed.filter(({ status }) => status === "fulfilled").length,
      1,
    )
    assert.deepEqual(dispatches, [{ key: first, amount: 600000 }])
    await assertOutstanding("6000.00", "4000.00")
    await success(first, "po-" + first, 550000)
    assert.equal((await authorize("500.00")).status, 409)
    assert.equal((await confirm(first, "5500.00")).status, 201)
    await assertOutstanding("500.00", "9500.00")
    assert.equal(await counts(), 2)

    const second = randomUUID()
    assert.equal((await authorize("500.00", second)).status, 202)
    await sendPayrollAttempt(config, second)
    await success(second, "po-" + second, 50000)
    const beforeFinance = await fetch(
      base + "/payroll/runs/" + source.run.id + "/reconciliation",
      {
        headers: finance.headers,
      },
    )
    assert.equal(beforeFinance.status, 200)
    const reconciliation = (await beforeFinance.json()) as {
      amounts: { unresolved: string }
    }
    assert.equal(reconciliation.amounts.unresolved, "500.00")
    assert.equal((await confirm(second, "500.00")).status, 201)
    await assertOutstanding("0.00", "10000.00")
    assert.equal((await authorize("500.00")).status, 409)
    const recorded = await prisma.payrollVerifiedSettlement.findUniqueOrThrow({
      where: { reference: "receipt-" + second },
    })
    assert.equal(
      (
        await post(
          settlementPath,
          {
            itemId: obligation.id,
            reversesId: recorded.id,
            amount: "500.00",
            paymentDate: "2026-01-03",
            method: "BANK_TRANSFER",
            reference: "residual-reversal",
            evidence: "Synthetic reversal",
            reason: "Independent verification",
            confirmedLive: true,
          },
          finance.headers,
        )
      ).status,
      201,
    )
    await assertOutstanding("500.00", "9500.00")
    assert.equal((await authorize("500.00")).status, 409)
    assert.equal(await counts(), 3)
    assert.deepEqual(dispatches, [
      { key: first, amount: 600000 },
      { key: second, amount: 50000 },
    ])
  },
)
