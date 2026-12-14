import { processNextPayrollWebhook } from "../../../src/features/payroll/payroll-xendit-payout.js"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test, type TestContext } from "node:test"
import { encryptPayrollDestination } from "../../../src/features/payroll/payroll-destination-encryption.js"
import { canRetryPayrollPayout } from "../../../src/features/payroll/payroll-xendit-payout.js"
import {
  actor,
  assertError,
  call,
  enableSimulator,
  itemAction,
  payload,
  seedBatch,
  simulationKey,
  snapshot,
  sourceRun,
  startDisbursements,
  testDestination,
  upstream,
} from "../../support/pg035-disbursements.js"

async function setup(t: TestContext) {
  const { prisma, base } = await startDisbursements(t)
  const admin = await actor(prisma, "admin")
  const reader = await actor(prisma, "reader", "SUPERADMIN")
  const source = (label: string, items?: Parameters<typeof sourceRun>[4]) =>
    sourceRun(prisma, admin.user.id, reader.user.id, label, items)
  const seed = async (
    label: string,
    items?: Parameters<typeof sourceRun>[4],
    status?: Parameters<typeof seedBatch>[4],
  ) =>
    seedBatch(prisma, await source(label, items), admin.user.id, label, status)
  return { prisma, base, admin, reader, source, seed }
}

test("only confirmed temporary payout failures can be retried", () => {
  assert.equal(
    canRetryPayrollPayout("FAILED", "TEMPORARY_TRANSFER_ERROR"),
    true,
  )
  for (const code of [
    null,
    "INVALID_DESTINATION",
    "INSUFFICIENT_BALANCE",
    "REJECTED_BY_CHANNEL",
    "SLS_RECIPIENT",
    "UNKNOWN",
  ]) {
    assert.equal(canRetryPayrollPayout("FAILED", code), false)
  }
  for (const status of ["REJECTED", "REVERSED", "SUCCEEDED", "SUBMITTING"]) {
    assert.equal(
      canRetryPayrollPayout(status, "TEMPORARY_TRANSFER_ERROR"),
      false,
    )
  }
})

function rows(json: Record<string, unknown>) {
  return json.rows as {
    id: string
    totalNet: string
    proposedAmount: string
    status: string
  }[]
}

test(
  "batch submission persists one attempt without contacting Xendit",
  { timeout: 90_000 },
  async (t) => {
    const { base, prisma, admin, reader, seed } = await setup(t)
    for (const [name, value] of Object.entries({
      NODE_ENV: "test",
      PAYROLL_XENDIT_TEST_ENABLED: "true",
      PAYROLL_XENDIT_TEST_WALLET: "09000000000",
      XENDIT_TEST_SECRET_KEY: "xnd_development_mock",
      XENDIT_TEST_WEBHOOK_TOKEN: "payroll-token",
    })) {
      const previous = process.env[name]
      process.env[name] = value
      t.after(() => {
        if (previous === undefined) delete process.env[name]
        else process.env[name] = previous
      })
    }
    const batch = await seed(
      "explicit-submission",
      [{ amount: "18.05" }],
      "BLOCKED",
    )
    const item = await prisma.payrollDisbursementItem.findFirstOrThrow({
      where: { batchId: batch.id },
      include: { payrollItem: true },
    })
    const path = "/" + batch.id + "/submit"
    assert.equal((await call(base, reader.headers, path, {})).status, 403)
    assert.equal((await call(base, admin.headers, path, {})).status, 409)
    assert.equal(await prisma.payrollXenditAttempt.count(), 0)
    await prisma.payrollEmployeeDestination.create({
      data: {
        id: "explicit-test-destination",
        employeeId: item.payrollItem.employeeId,
        channel: "PH_GCASH",
        holderName: "Test",
        masked: "•••• 0001",
        ciphertext: "fixture",
        nonce: "fixture",
        tag: "fixture",
        submittedBy: admin.user.id,
        status: "APPROVED",
      },
    })
    const originalFetch = globalThis.fetch
    t.mock.method(
      globalThis,
      "fetch",
      (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
        assert.notEqual(new URL(String(input)).hostname, "api.xendit.co")
        return originalFetch(input, init)
      },
    )
    const results = await Promise.all([
      call(base, admin.headers, path, {}),
      call(base, admin.headers, path, {}),
    ])
    assert.deepEqual(
      results.map((result) => result.status),
      [202, 202],
    )
    assert.deepEqual(results[0]?.json, results[1]?.json)
    const attempts = await prisma.payrollXenditAttempt.findMany()
    assert.equal(attempts.length, 1)
    assert.ok(attempts[0]?.nextDispatchAt)
    assert.equal(attempts[0]?.providerId, null)
    await prisma.payrollXenditAttempt.update({
      where: { id: attempts[0]!.id },
      data: { firstDispatchAt: new Date(Date.now() - 16 * 60_000) },
    })
    const detail = await fetch(base + "/payroll/disbursements/" + batch.id, {
      headers: admin.headers,
    })
    assert.equal(detail.status, 200)
    const { items } = (await detail.json()) as {
      items: {
        xenditPayout: { attempts: { requiresProviderInvestigation: boolean }[] }
      }[]
    }
    assert.equal(
      items[0].xenditPayout.attempts[0].requiresProviderInvestigation,
      true,
    )
  },
)
function items(json: Record<string, unknown>) {
  return json.items as {
    id: string
    approvedNet: string
    amount: string
    status: string
    destination: unknown
    attempt: { id: string } | null
  }[]
}

test(
  "Xendit payroll sandbox retries the same payout and reconciles verified webhooks",
  { timeout: 120_000 },
  async (t) => {
    const { base, prisma, admin, reader, seed } = await setup(t)
    const batch = await seed("xendit", [{ amount: "18.05" }], "BLOCKED")
    const item = await prisma.payrollDisbursementItem.findFirstOrThrow({
      where: { batchId: batch.id },
    })
    const path = `/${batch.id}/items/${item.id}/xendit-test`
    const settings = {
      NODE_ENV: "test",
      PAYROLL_XENDIT_TEST_ENABLED: "true",
      PAYROLL_XENDIT_TEST_WALLET: "09000000000",
      XENDIT_TEST_SECRET_KEY: "xnd_development_mock",
      XENDIT_TEST_WEBHOOK_TOKEN: "payroll-token",
      PAYROLL_XENDIT_TEST_BUSINESS_ID: "test-business",
      PAYROLL_DESTINATION_ENCRYPTION_KEY: "12".repeat(32),
    }
    for (const [key, value] of Object.entries(settings)) {
      const original = process.env[key]
      process.env[key] = value
      t.after(() => {
        if (original === undefined) delete process.env[key]
        else process.env[key] = original
      })
    }
    const payrollItem = await prisma.payrollRunItem.findUniqueOrThrow({
      where: { id: item.payrollItemId },
      select: { employeeId: true },
    })
    const destinationId = "synthetic-approved-destination"
    const encrypted = encryptPayrollDestination(
      "TEST-GCASH-0001",
      payrollItem.employeeId,
      destinationId,
    )
    await prisma.payrollEmployeeDestination.create({
      data: {
        id: destinationId,
        employeeId: payrollItem.employeeId,
        channel: "PH_GCASH",
        holderName: "Payroll test",
        masked: "•••• 0001",
        ciphertext: encrypted.ciphertext,
        nonce: encrypted.nonce,
        tag: encrypted.tag,
        keyVersion: encrypted.version,
        status: "APPROVED",
        submittedBy: admin.user.id,
      },
    })
    const keys: (string | null)[] = []
    const bodies: string[] = []
    let reference = ""
    let succeeded = false
    const providerId = "po-4a30874e-ecf4-4af0-b48e-57738bd49c9e"
    const originalFetch = globalThis.fetch
    t.mock.method(
      globalThis,
      "fetch",
      async (
        input: Parameters<typeof originalFetch>[0],
        init?: RequestInit,
      ) => {
        const url = new URL(String(input))
        if (url.hostname !== "api.xendit.co") return originalFetch(input, init)
        assert.equal(
          new Headers(init?.headers).get("api-version"),
          "2025-09-01",
        )
        if (init?.method === "POST") {
          assert.equal(url.pathname, "/v3/payouts")
          keys.push(new Headers(init.headers).get("idempotency-key"))
          bodies.push(String(init.body))
          const body = JSON.parse(String(init.body)) as {
            reference_id: string
            payout_details: { source_amount: number }
          }
          reference = body.reference_id
          assert.equal(body.payout_details.source_amount, 1805)
          if (keys.length === 1)
            throw new DOMException("Synthetic timeout", "TimeoutError")
          if (keys.length === 2)
            return Response.json(
              { error_code: "SERVER_ERROR" },
              { status: 503 },
            )
        } else {
          assert.equal(url.pathname, "/v3/payouts/" + providerId)
        }
        return Response.json({
          payout_id: providerId,
          reference_id: reference,
          destination_currency: "PHP",
          destination_amount: 1805,
          status: succeeded ? "SUCCEEDED" : "ACCEPTED",
          updated: succeeded
            ? "2026-12-06T01:00:00.000Z"
            : "2026-12-06T00:00:00.000Z",
        })
      },
    )
    assert.equal((await call(base, reader.headers, path, {})).status, 403)
    process.env.NODE_ENV = "production"
    assert.equal((await call(base, admin.headers, path, {})).status, 403)
    process.env.NODE_ENV = "test"
    assert.equal((await call(base, admin.headers, path, {})).status, 502)
    const uncertainCancellation = await call(
      base,
      admin.headers,
      `/${batch.id}/cancel`,
      {},
    )
    assert.equal(uncertainCancellation.status, 409)
    assert.equal(
      (
        await prisma.payrollDisbursementBatch.findUniqueOrThrow({
          where: { id: batch.id },
        })
      ).status,
      "BLOCKED",
    )
    const repeated = await call(base, admin.headers, path, {})
    assert.equal(repeated.status, 200)
    assert.equal(
      (repeated.json.payout as { status: string }).status,
      "SUBMITTING",
    )
    assert.equal(keys.length, 1)
    assert.ok(keys[0])
    const unavailable = await call(base, admin.headers, path, { resume: true })
    assert.equal(unavailable.status, 502)
    assert.match(String(unavailable.json.error), /temporary payout error/)
    const resume = await call(base, admin.headers, path, { resume: true })
    assert.equal(resume.status, 200)
    assert.equal((resume.json.payout as { status: string }).status, "ACCEPTED")
    assert.deepEqual(keys, [keys[0], keys[0], keys[0]])
    assert.deepEqual(bodies, [bodies[0], bodies[0], bodies[0]])
    const [savedAttempt] = await prisma.payrollXenditAttempt.findMany()
    assert.equal(savedAttempt?.requestPayload, bodies[0])
    const webhookData = {
      reference_id: reference,
      payout_id: providerId,
      destination_currency: "PHP",
      destination_amount: 1805,
      status: "SUCCEEDED",
      updated: "2026-12-06T01:00:00.000Z",
    }
    succeeded = true
    const callback = await fetch(base + "/webhooks/xendit/payroll-test", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-callback-token": "payroll-token",
      },
      body: JSON.stringify({
        event: "v3_payout.succeeded",
        business_id: "test-business",
        created: webhookData.updated,
        data: webhookData,
      }),
    })
    assert.equal(callback.status, 200)
    assert.equal(
      await prisma.payrollXenditWebhookEvent.count({
        where: { processingState: "PENDING" },
      }),
      1,
    )
    assert.equal(
      (
        await prisma.payrollXenditAttempt.findUniqueOrThrow({
          where: { id: savedAttempt!.id },
        })
      ).status,
      "ACCEPTED",
    )
    await processNextPayrollWebhook()
    const duplicate = await fetch(base + "/webhooks/xendit/payroll-test", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-callback-token": "payroll-token",
      },
      body: JSON.stringify({
        event: "v3_payout.succeeded",
        business_id: "test-business",
        created: webhookData.updated,
        data: webhookData,
      }),
    })
    assert.equal(duplicate.status, 200)
    assert.equal(await prisma.payrollXenditWebhookEvent.count(), 1)
    const forged = await fetch(base + "/webhooks/xendit/payroll-test", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-callback-token": "wrong",
      },
      body: JSON.stringify({
        event: "v3_payout.succeeded",
        data: { reference_id: reference, payout_id: providerId },
      }),
    })
    assert.equal(forged.status, 401)
    assert.equal(await prisma.payrollXenditWebhookEvent.count(), 1)
    succeeded = false
    const older = await fetch(base + "/webhooks/xendit/payroll-test", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-callback-token": "payroll-token",
      },
      body: JSON.stringify({
        event: "v3_payout.pending_compliance",
        business_id: "test-business",
        created: "2026-12-06T00:30:00.000Z",
        data: {
          ...webhookData,
          status: "PENDING_COMPLIANCE_ASSESSMENT",
          updated: "2026-12-06T00:30:00.000Z",
        },
      }),
    })
    assert.equal(older.status, 200)
    await processNextPayrollWebhook()
    assert.equal(await prisma.payrollXenditWebhookEvent.count(), 2)
    const projected = await call(base, admin.headers, `/${batch.id}`)
    assert.equal(
      JSON.stringify(projected.json).includes("TEST-GCASH-0001"),
      false,
    )
    assert.equal(
      (
        await prisma.payrollXenditPayout.findUniqueOrThrow({
          where: { itemId: item.id },
        })
      ).status,
      "SUCCEEDED",
    )
    assert.equal(
      (
        await prisma.payrollDisbursementBatch.findUniqueOrThrow({
          where: { id: batch.id },
        })
      ).status,
      "BLOCKED",
    )
    const cancellation = await call(
      base,
      admin.headers,
      `/${batch.id}/cancel`,
      {},
    )
    assert.equal(cancellation.status, 409)
    assert.equal(
      (
        await prisma.payrollDisbursementBatch.findUniqueOrThrow({
          where: { id: batch.id },
        })
      ).status,
      "BLOCKED",
    )
    assert.equal(await prisma.payrollTransferAttempt.count(), 0)
  },
)

test(
  "Xendit sandbox requires an approved destination and preserves failed retries",
  { timeout: 120_000 },
  async (t) => {
    const { base, prisma, admin, seed } = await setup(t)
    const batch = await seed("xendit-retry", [{ amount: "18.05" }], "BLOCKED")
    const item = await prisma.payrollDisbursementItem.findFirstOrThrow({
      where: { batchId: batch.id },
    })
    const employee = await prisma.payrollRunItem.findUniqueOrThrow({
      where: { id: item.payrollItemId },
      select: { employeeId: true },
    })
    const settings = {
      NODE_ENV: "test",
      PAYROLL_XENDIT_TEST_ENABLED: "true",
      PAYROLL_XENDIT_TEST_WALLET: "09000000000",
      XENDIT_TEST_SECRET_KEY: "xnd_development_mock",
      XENDIT_TEST_WEBHOOK_TOKEN: "payroll-token",
      PAYROLL_DESTINATION_ENCRYPTION_KEY: "12".repeat(32),
    }
    for (const [key, value] of Object.entries(settings)) {
      const original = process.env[key]
      process.env[key] = value
      t.after(() => {
        if (original === undefined) delete process.env[key]
        else process.env[key] = original
      })
    }
    const destinationId = "retry-synthetic-destination"
    const encrypted = encryptPayrollDestination(
      "TEST-GCASH-0001",
      employee.employeeId,
      destinationId,
    )
    await prisma.payrollEmployeeDestination.create({
      data: {
        id: destinationId,
        employeeId: employee.employeeId,
        channel: "PH_GCASH",
        holderName: "Payroll test",
        masked: "•••• 0001",
        ciphertext: encrypted.ciphertext,
        nonce: encrypted.nonce,
        tag: encrypted.tag,
        keyVersion: encrypted.version,
        status: "PENDING",
        submittedBy: admin.user.id,
      },
    })
    const path = `/${batch.id}/items/${item.id}/xendit-test`
    let submissions = 0
    let lastReference = ""
    let currentProviderId = ""
    const originalFetch = globalThis.fetch
    t.mock.method(
      globalThis,
      "fetch",
      async (
        input: Parameters<typeof originalFetch>[0],
        init?: RequestInit,
      ) => {
        const url = new URL(String(input))
        if (url.hostname !== "api.xendit.co") return originalFetch(input, init)
        if (init?.method === "POST") {
          submissions++
          lastReference = (
            JSON.parse(String(init.body)) as { reference_id: string }
          ).reference_id
          currentProviderId = `po-${randomUUID()}`
        }
        return Response.json({
          payout_id: currentProviderId,
          reference_id: lastReference,
          destination_currency: "PHP",
          destination_amount: 1805,
          status: submissions === 1 ? "FAILED" : "ACCEPTED",
          ...(submissions === 1
            ? { failure_code: "TEMPORARY_TRANSFER_ERROR" }
            : {}),
          updated:
            submissions === 1
              ? "2026-12-06T00:00:00.000Z"
              : "2026-12-06T01:00:00.000Z",
        })
      },
    )
    assert.equal((await call(base, admin.headers, path, {})).status, 409)
    await prisma.payrollEmployeeDestination.update({
      where: { id: destinationId },
      data: { status: "INACTIVE" },
    })
    assert.equal((await call(base, admin.headers, path, {})).status, 409)
    assert.equal(submissions, 0)
    await prisma.payrollEmployeeDestination.update({
      where: { id: destinationId },
      data: { status: "APPROVED" },
    })
    const simultaneous = await Promise.all([
      call(base, admin.headers, path, {}),
      call(base, admin.headers, path, {}),
    ])
    assert.deepEqual(
      simultaneous.map((response) => response.status),
      [200, 200],
    )
    assert.equal(submissions, 1)
    assert.equal((await call(base, admin.headers, path, {})).status, 200)
    assert.equal(submissions, 1)
    await prisma.payrollXenditAttempt.updateMany({
      where: { payout: { itemId: item.id } },
      data: { failureCode: "INVALID_DESTINATION" },
    })
    assert.equal(
      (await call(base, admin.headers, path, { retry: true })).status,
      409,
    )
    assert.equal(submissions, 1)
    await prisma.payrollXenditAttempt.updateMany({
      where: { payout: { itemId: item.id } },
      data: { failureCode: "TEMPORARY_TRANSFER_ERROR" },
    })
    assert.equal(
      (await call(base, admin.headers, path, { retry: true })).status,
      202,
    )
    assert.equal(submissions, 1)
    assert.equal(
      (await call(base, admin.headers, path, { resume: true })).status,
      409,
    )
    assert.equal(submissions, 1)
    const scheduled = await prisma.payrollXenditAttempt.findFirstOrThrow({
      where: { payout: { itemId: item.id }, status: "SUBMITTING" },
    })
    assert.ok(
      scheduled.nextDispatchAt &&
        scheduled.nextDispatchAt.getTime() - Date.now() > 3_500_000,
    )
    await prisma.payrollXenditAttempt.update({
      where: { id: scheduled.id },
      data: { nextDispatchAt: new Date(Date.now() - 1000) },
    })
    assert.equal(
      (await call(base, admin.headers, path, { resume: true })).status,
      200,
    )
    assert.equal(submissions, 2)
    assert.equal(
      (await call(base, admin.headers, path, { retry: true })).status,
      409,
    )
    const attempts = await prisma.payrollXenditAttempt.findMany({
      where: { payout: { itemId: item.id } },
      orderBy: { createdAt: "asc" },
    })
    assert.deepEqual(
      attempts.map((attempt) => attempt.status),
      ["FAILED", "ACCEPTED"],
    )
    assert.notEqual(attempts[0]?.providerId, attempts[1]?.providerId)
    assert.equal(await prisma.payrollTransferAttempt.count(), 0)
  },
)

test(
  "BPI test payout enforces staff and client authorization and rolls back on audit failure",
  { timeout: 120_000 },
  async (t) => {
    const { base, prisma, admin, reader, seed } = await setup(t)
    const staff = await actor(prisma, "bpi-staff", "STAFF")
    const client = await actor(prisma, "bpi-client", "USER")
    const batch = await seed("xendit-bpi", [{ amount: "18.05" }], "BLOCKED")
    const item = await prisma.payrollDisbursementItem.findFirstOrThrow({
      where: { batchId: batch.id },
    })
    const employee = await prisma.payrollRunItem.findUniqueOrThrow({
      where: { id: item.payrollItemId },
      select: { employeeId: true },
    })
    const settings = {
      NODE_ENV: "test",
      PAYROLL_XENDIT_TEST_ENABLED: "true",
      PAYROLL_XENDIT_TEST_WALLET: "09000000000",
      XENDIT_TEST_SECRET_KEY: "xnd_development_mock",
      XENDIT_TEST_WEBHOOK_TOKEN: "payroll-token",
      PAYROLL_DESTINATION_ENCRYPTION_KEY: "12".repeat(32),
    }
    for (const [key, value] of Object.entries(settings)) {
      const original = process.env[key]
      process.env[key] = value
      t.after(() => {
        if (original === undefined) delete process.env[key]
        else process.env[key] = original
      })
    }
    const destinationId = "bpi-synthetic-approved-destination"
    const encrypted = encryptPayrollDestination(
      "TEST-BPI-5789",
      employee.employeeId,
      destinationId,
    )
    await prisma.payrollEmployeeDestination.create({
      data: {
        id: destinationId,
        employeeId: employee.employeeId,
        channel: "PH_BPI",
        holderName: "Payroll test",
        masked: "•••• 0001",
        ciphertext: encrypted.ciphertext,
        nonce: encrypted.nonce,
        tag: encrypted.tag,
        keyVersion: encrypted.version,
        status: "APPROVED",
        submittedBy: admin.user.id,
      },
    })
    const path = `/${batch.id}/items/${item.id}/xendit-test`
    const originalFetch = globalThis.fetch
    const sent: {
      reference_id: string
      recipient: {
        account_details: {
          account_number: string
          routing_type_1: string
          routing_value_1: string
        }
      }
      payout_details: { source_amount: number }
    }[] = []
    t.mock.method(
      globalThis,
      "fetch",
      async (
        input: Parameters<typeof originalFetch>[0],
        init?: RequestInit,
      ) => {
        const url = new URL(String(input))
        if (url.hostname !== "api.xendit.co") return originalFetch(input, init)
        if (init?.method !== "POST" || url.pathname !== "/v3/payouts")
          throw new Error("Unexpected provider request")
        const body = JSON.parse(String(init.body)) as (typeof sent)[number]
        sent.push(body)
        return Response.json({
          payout_id: `po-${randomUUID()}`,
          reference_id: body.reference_id,
          destination_currency: "PHP",
          destination_amount: 1805,
          status: "ACCEPTED",
          updated: "2026-12-06T01:00:00.000Z",
        })
      },
    )
    for (const denied of [staff, client, reader]) {
      assert.equal((await call(base, denied.headers, path, {})).status, 403)
    }
    assert.equal(sent.length, 0)
    assert.equal(
      await prisma.payrollXenditPayout.count({ where: { itemId: item.id } }),
      0,
    )
    const historyBefore = await prisma.workforceManagementChange.count()
    await prisma.$executeRawUnsafe(
      `CREATE FUNCTION pg035_reject_payout_audit() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'synthetic payout audit failure'; END; $$ LANGUAGE plpgsql`,
    )
    await prisma.$executeRawUnsafe(
      `CREATE TRIGGER pg035_reject_payout_audit BEFORE INSERT ON "WorkforceManagementChange" FOR EACH ROW EXECUTE FUNCTION pg035_reject_payout_audit()`,
    )
    const failed = await call(base, admin.headers, path, {})
    assert.equal(failed.status, 500)
    assert.equal(sent.length, 0)
    assert.equal(
      await prisma.payrollXenditPayout.count({ where: { itemId: item.id } }),
      0,
    )
    assert.equal(await prisma.payrollXenditAttempt.count(), 0)
    assert.equal(await prisma.workforceManagementChange.count(), historyBefore)
    await prisma.$executeRawUnsafe(
      `DROP TRIGGER pg035_reject_payout_audit ON "WorkforceManagementChange"`,
    )
    const response = await call(base, admin.headers, path, {})
    assert.equal(response.status, 200)
    assert.equal(sent.length, 1)
    assert.deepEqual(sent[0]?.recipient.account_details, {
      currency: "PHP",
      account_country: "PH",
      account_holder_name: "Payroll Sandbox",
      account_number: "121212",
      routing_type_1: "BANK",
      routing_value_1: "PH_BPI",
    })
    assert.equal(sent[0]?.payout_details.source_amount, 1805)
    const attempt = await prisma.payrollXenditAttempt.findFirstOrThrow({
      where: { payout: { itemId: item.id } },
    })
    assert.equal(attempt.destinationId, destinationId)
    assert.equal(attempt.status, "ACCEPTED")
    assert.equal(JSON.stringify(response.json).includes("TEST-BPI-0001"), false)
    assert.equal(JSON.stringify(response.json).includes("121212"), false)
  },
)

test(
  "PG-035-F002-A001-T004 disbursement page order, isolated search and summary",
  { timeout: 90000 },
  async (t) => {
    const { base, prisma, admin, reader } = await setup(t)
    const ids = []
    const marker = "s".repeat(72) + "%_"
    for (let n = 1; n <= 12; n++) {
      const id =
        n === 12
          ? "batch-" + marker
          : n === 11
            ? "z".repeat(100)
            : "batch-" + String(n).padStart(2, "0")
      const approved = await sourceRun(
        prisma,
        admin.user.id,
        reader.user.id,
        n === 11
          ? "cap-fixture"
          : n === 1
            ? "Distinct Payroll Period Alpha"
            : id,
        [{ amount: "0.10" }, { amount: "0.20" }, { amount: "0.00" }],
      )
      ids.push(
        (
          await seedBatch(
            prisma,
            approved,
            admin.user.id,
            id,
            n === 12 ? "BLOCKED" : "DRAFT",
          )
        ).id,
      )
    }
    ids.sort().reverse()
    const before = await snapshot(prisma)
    for (const who of [admin, reader]) {
      const fetchPage = (suffix = "") => call(base, who.headers, suffix)
      const first = await fetchPage()
      const second = await fetchPage("?page=2")
      const filtered = await fetchPage(
        "?status=BLOCKED&search=" + encodeURIComponent("  %_  "),
      )
      const far = await fetchPage("?status=BLOCKED&page=100000")
      assert.deepEqual(
        [first.status, second.status, filtered.status, far.status],
        [200, 200, 200, 200],
      )
      assert.deepEqual(
        rows(first.json).map(({ id }) => id),
        ids.slice(0, 10),
      )
      assert.deepEqual(
        rows(second.json).map(({ id }) => id),
        ids.slice(10),
      )
      assert.deepEqual(
        [first.json.total, second.json.total, first.json.pageSize],
        [12, 12, 10],
      )
      assert.deepEqual(
        rows(filtered.json).map(({ id }) => id),
        ["batch-" + marker],
      )
      assert.deepEqual([far.json.total, rows(far.json)], [1, []])
      assert.deepEqual(
        rows((await fetchPage("?search=BATCH-01")).json).map(({ id }) => id),
        ["batch-01"],
      )
      assert.deepEqual(
        rows((await fetchPage("?search=pErIoD%20aLpHa")).json).map(
          ({ id }) => id,
        ),
        ["batch-01"],
      )
      assert.deepEqual(
        rows((await fetchPage("?search=%25_")).json).map(({ id }) => id),
        ["batch-" + marker],
      )
      assert.deepEqual(
        rows(
          (await fetchPage("?search=" + "z".repeat(100) + "ignored")).json,
        ).map(({ id }) => id),
        ["z".repeat(100)],
      )
      for (const row of [...rows(first.json), ...rows(second.json)]) {
        assert.equal(row.totalNet, "0.30")
        assert.equal(row.proposedAmount, "0.00")
        assert.equal(
          Object.hasOwn(row, "items") || Object.hasOwn(row, "history"),
          false,
        )
        assert.deepEqual(
          [Reflect.get(row, "employeeCount"), Reflect.get(row, "blockedCount")],
          [3, 2],
        )
      }
    }
    assert.deepEqual(await snapshot(prisma), before)
  },
)

test(
  "PG-035-F002-A002-T005 list input and batch identifier validation",
  { timeout: 90000 },
  async (t) => {
    const { base, prisma, admin, seed } = await setup(t)
    const batch = await seed("validation")
    const before = await snapshot(prisma)
    const failures = [
      ...["0", "100001", "%2B1", "1.2", "1&page=2"].map(
        (value) => ["?page=" + value, 400, "Invalid page"] as const,
      ),
      ["?status=UNKNOWN", 400, "Invalid status"],
      ["?status=DRAFT&status=BLOCKED", 400, "Invalid status"],
      ["/missing-batch", 404, "Disbursement batch not found"],
      ["/" + "x".repeat(81), 400, "Invalid disbursement reference"],
    ] as const
    const observed = []
    for (const [suffix] of failures)
      observed.push(await call(base, admin.headers, suffix))
    const high = await call(base, admin.headers, "?page=100000")
    const scalar = await call(base, admin.headers, "?search=VALIDATION")
    assert.deepEqual(await snapshot(prisma), before)
    for (const [i, [, status, error]] of failures.entries())
      assertError(observed[i]!, status, error)
    assert.deepEqual(
      [high.status, rows(high.json), high.json.total],
      [200, [], 1],
    )
    assert.deepEqual(
      rows(scalar.json).map(({ id }) => id),
      [batch.id],
    )
  },
)

test(
  "PG-035-F003-A001-T009 batch projection isolates financial records",
  { timeout: 90000 },
  async (t) => {
    const { base, prisma, admin, reader, seed } = await setup(t)
    const first = await seed("scoped", [{ amount: "0.10" }, { amount: "0.20" }])
    const foreign = await seed("sibling", [{ amount: "89.00" }])
    await testDestination(prisma, first.items[0]!.id, admin.user.id)
    await prisma.payrollTransferAttempt.create({
      data: {
        itemId: first.items[0]!.id,
        idempotencyKey: simulationKey,
        outcome: "SUCCEEDED",
        createdBy: admin.user.id,
      },
    })
    const validate = await call(
      base,
      admin.headers,
      "/" + first.id + "/validate",
      {},
    )
    const cancel = await call(
      base,
      admin.headers,
      "/" + foreign.id + "/cancel",
      {},
    )
    assert.equal(validate.status, 200)
    assert.equal(cancel.status, 200)
    const before = await snapshot(prisma)
    for (const who of [admin, reader]) {
      const detail = await call(base, who.headers, "/" + first.id)
      assert.equal(detail.status, 200)
      assert.equal(detail.cache, "private, no-store")
      const projected = items(detail.json)
      const itemsPage = detail.json.itemsPage as {
        rows: { id: string; destination: unknown }[]
        total: number
      }
      const history = detail.json.history as {
        actorAccountId: string
        changes: { activity: string; batchId: string }
      }[]
      assert.deepEqual(
        projected.map(({ id, approvedNet, amount, status }) => [
          id,
          approvedNet,
          amount,
          status,
        ]),
        [
          [first.items[0]!.id, "0.10", "0.10", "SUCCEEDED"],
          [first.items[1]!.id, "0.20", "0.20", "BLOCKED"],
        ],
      )
      assert.deepEqual(projected[0]?.destination, {
        kind: "TEST_BANK",
        masked: "•••• 0071",
      })
      assert.deepEqual(
        [
          detail.json.totalNet,
          detail.json.proposedAmount,
          detail.json.status,
          detail.json.period,
          detail.json.revision,
          itemsPage.total,
        ],
        ["0.30", "0.00", "BLOCKED", "scoped", 1, 2],
      )
      assert.deepEqual(
        itemsPage.rows.map(({ id }) => id),
        first.items.map(({ id }) => id),
      )
      assert.deepEqual(
        history.map(({ actorAccountId, changes }) => [
          actorAccountId,
          changes.activity,
          changes.batchId,
        ]),
        [[admin.user.id, "DISBURSEMENT_VALIDATED", first.id]],
      )
      const serialized = JSON.stringify(detail.json)
      for (const absent of [
        simulationKey,
        foreign.items[0]!.id,
        "idempotencyKey",
        "accountNumber",
        "passwordHash",
      ])
        assert.equal(serialized.includes(absent), false)
      t.diagnostic(
        JSON.stringify({
          actor: who.user.role,
          rawRowKeys: Object.keys(itemsPage.rows[0] ?? {}).sort(),
          rawDestinationKeys: Object.keys(
            itemsPage.rows[0]?.destination ?? {},
          ).sort(),
        }),
      )
    }
    assert.deepEqual(await snapshot(prisma), before)
  },
)

test(
  "PG-035-F003-A003-T011 payout filter, sort, page size and validation",
  { timeout: 90000 },
  async (t) => {
    const { base, prisma, admin, seed } = await setup(t)
    const seeds = Array.from({ length: 51 }, (_, i) => ({
      amount: ["0.00", "3.00", "3.00", "2.00", "1.00"][i] ?? "20.00",
      name: i < 2 ? "Same Name" : "Name " + String(i).padStart(2, "0"),
      ...(i === 3
        ? {
            number: "SN%_04",
            currentNumber: "LIVE%_04",
            email: "marker_04@example.test",
          }
        : i === 4
          ? {
              number: "SNxx04",
              currentNumber: "LIVExx04",
              email: "markerX04@example.test",
            }
          : {}),
    }))
    const batch = await seed("payout-filters", seeds)
    const ids = batch.items.map(({ id }) => id)
    for (const [n, outcome] of [
      [1, "SUCCEEDED"],
      [2, "FAILED"],
      [3, "PENDING"],
    ] as const)
      await prisma.payrollTransferAttempt.create({
        data: {
          itemId: ids[n]!,
          outcome,
          idempotencyKey: randomUUID(),
          createdBy: admin.user.id,
        },
      })
    const before = await snapshot(prisma)
    const read = (query = "") =>
      call(base, admin.headers, "/" + batch.id + query)
    for (const [status, expected] of [
      ["NO_PAYMENT", [ids[0]]],
      ["SUCCEEDED", [ids[1]]],
      ["FAILED", [ids[2]]],
      ["PENDING", [ids[3]]],
      ["BLOCKED", ids.slice(4)],
    ] as const) {
      const result = await read("?status=" + status + "&pageSize=50")
      assert.equal(result.status, 200)
      assert.deepEqual(
        items(result.json).map(({ id }) => id),
        expected,
      )
      assert.equal(
        Reflect.get(result.json.itemsPage as object, "total"),
        expected.length,
      )
      assert.equal(result.json.employeeCount, 51)
    }
    for (const sort of [
      "NAME_ASC",
      "NAME_DESC",
      "NET_ASC",
      "NET_DESC",
    ] as const) {
      const expected = seeds
        .map((seed, i) => ({ ...seed, id: ids[i]! }))
        .sort((a, b) => {
          const cmp = sort.startsWith("NAME")
            ? a.name.localeCompare(b.name)
            : Number(a.amount) - Number(b.amount)
          return (
            (sort.endsWith("DESC") ? -cmp : cmp) || a.id.localeCompare(b.id)
          )
        })
      const result = await read("?sort=" + sort + "&pageSize=20")
      assert.deepEqual(
        items(result.json).map(({ id }) => id),
        expected.slice(0, 20).map(({ id }) => id),
      )
    }
    for (const term of [
      "name 03",
      "SN%_04",
      "LIVE%_04",
      "MARKER_04@example.test",
    ])
      assert.deepEqual(
        items((await read("?search=" + encodeURIComponent(term))).json).map(
          ({ id }) => id,
        ),
        [ids[3]],
      )
    for (const size of [10, 20, 50]) {
      const result = await read("?page=2&pageSize=" + size)
      assert.deepEqual(
        [
          Reflect.get(result.json.itemsPage as object, "pageSize"),
          items(result.json).length,
        ],
        [size, Math.min(size, 51 - size)],
      )
    }
    const invalid = [
      ["page=0", "Invalid payout page"],
      ["page=1&page=2", "Invalid payout page"],
      ["pageSize=11", "Invalid payout page size"],
      ["pageSize=10&pageSize=20", "Invalid payout page size"],
      ["sort=OTHER", "Invalid payout sort"],
      ["sort=NET_ASC&sort=NET_DESC", "Invalid payout sort"],
      ["status=OTHER", "Invalid payout status"],
    ]
    const errors = []
    for (const [query] of invalid) errors.push(await read("?" + query))
    assert.deepEqual(await snapshot(prisma), before)
    for (const [i, [, error]] of invalid.entries())
      assertError(errors[i]!, 400, error!)
  },
)

test(
  "PG-035-F005-A004-T022 destination parent, validation, state and exact replay",
  { timeout: 90000 },
  async (t) => {
    const { base, prisma, admin, seed } = await setup(t)
    enableSimulator(t)
    const batch = await seed("destination", [
      { amount: "18.05" },
      { amount: "0.00" },
      { amount: "11.00" },
    ])
    const sibling = await seed("other-destination")
    const [positive, zero, unconfigured] = batch.items
    const action = (item: string, kind: string, extra: object = {}) =>
      call(base, admin.headers, itemAction(batch.id, item, "destination"), {
        kind,
        ...extra,
      })
    const before = await snapshot(prisma)
    const denied = await Promise.all([
      action(sibling.items[0]!.id, "TEST_BANK"),
      action("missing-item", "TEST_BANK"),
      action("x".repeat(81), "TEST_BANK"),
      action(zero!.id, "TEST_BANK"),
      action(positive!.id, "OTHER"),
    ])
    assert.deepEqual(await snapshot(prisma), before)
    for (const [i, [status, error]] of [
      [404, "Payout item not found"],
      [404, "Payout item not found"],
      [400, "Invalid payout item reference"],
      [409, "Zero net pay does not require a payout"],
      [400, "Select a test destination type"],
    ].entries())
      assertError(denied[i]!, Number(status), String(error))
    assert.equal(
      (
        await action(positive!.id, "TEST_EWALLET", {
          accountNumber: "12345678901",
        })
      ).status,
      400,
    )
    const created = await action(positive!.id, "TEST_EWALLET")
    const after = await snapshot(prisma)
    assert.equal(created.status, 200)
    assert.equal(after.destinations.length, 1)
    const saved = after.destinations[0]!
    assert.deepEqual(
      [saved.itemId, saved.createdBy, saved.kind],
      [positive!.id, admin.user.id, "TEST_EWALLET"],
    )
    assert.match(saved.lastFour, /^\d{4}$/)
    assert.deepEqual(
      items(created.json).find(({ id }) => id === positive!.id)?.destination,
      { kind: "TEST_EWALLET", masked: "•••• " + saved.lastFour },
    )
    assert.deepEqual(
      after.audit.map(({ actorAccountId, changes }) => [
        actorAccountId,
        changes,
      ]),
      [
        [
          admin.user.id,
          {
            activity: "DISBURSEMENT_TEST_DESTINATION",
            calculationId: batch.calculationId,
            batchId: batch.id,
          },
        ],
      ],
    )
    assert.deepEqual(
      { ...after, destinations: before.destinations, audit: before.audit },
      before,
    )
    assert.equal((await action(positive!.id, "TEST_EWALLET")).status, 200)
    const replacement = await action(positive!.id, "TEST_BANK")
    assert.deepEqual(await snapshot(prisma), after)
    assertError(replacement, 409, "This destination cannot be replaced")
    assert.equal(
      (await call(base, admin.headers, "/" + batch.id + "/cancel", {})).status,
      200,
    )
    const cancelled = await snapshot(prisma)
    assert.equal((await action(positive!.id, "TEST_EWALLET")).status, 200)
    const deniedNew = await action(unconfigured!.id, "TEST_BANK")
    assert.deepEqual(await snapshot(prisma), cancelled)
    assertError(deniedNew, 409, "This destination cannot be replaced")
  },
)

test(
  "PG-035-F006-A002-T024 simulator input and prerequisites",
  { timeout: 90000 },
  async (t) => {
    const { base, prisma, admin, seed } = await setup(t)
    enableSimulator(t)
    const batch = await seed("simulation", [
      { amount: "3.00" },
      { amount: "3.01" },
      { amount: "3.02" },
      { amount: "4.00" },
      { amount: "0.00" },
    ])
    const foreign = await seed("foreign")
    const cancelled = await seed("closed", undefined, "CANCELLED")
    const [a, b, c, unconfigured, zero] = batch.items
    for (const i of [a, b, c, cancelled.items[0]])
      await testDestination(prisma, i!.id, admin.user.id)
    const send = (id: string, body = payload(), parent = batch.id) =>
      call(base, admin.headers, itemAction(parent, id, "simulate"), body)
    const before = await snapshot(prisma)
    const errors = await Promise.all([
      send(foreign.items[0]!.id),
      send("missing"),
      send(zero!.id),
      send(a!.id, payload("INVALID")),
      send(a!.id, payload("FAILED", "not-uuid")),
      send(unconfigured!.id),
      send(cancelled.items[0]!.id, payload(), cancelled.id),
    ])
    assert.deepEqual(await snapshot(prisma), before)
    for (const [i, [status, error]] of [
      [404, "Payout item not found"],
      [404, "Payout item not found"],
      [409, "Zero net pay does not require a payout"],
      [400, "Select a simulation outcome"],
      [400, "A UUID v4 idempotency key is required"],
      [409, "This item cannot be simulated"],
      [409, "This item cannot be simulated"],
    ].entries())
      assertError(errors[i]!, Number(status), String(error))
    for (const [item, outcome] of [
      [a, "FAILED"],
      [b, "PENDING"],
      [c, "SUCCEEDED"],
    ] as const) {
      const key = randomUUID()
      const prior = await snapshot(prisma)
      const response = await send(item!.id, payload(outcome, key))
      const after = await snapshot(prisma)
      const attempt = after.attempts.find(({ itemId }) => itemId === item!.id)
      const audit = after.audit.filter(
        (entry) => !prior.audit.some(({ id }) => id === entry.id),
      )
      assert.equal(response.status, 200)
      assert.deepEqual(
        [attempt?.outcome, attempt?.idempotencyKey, attempt?.createdBy],
        [outcome, key, admin.user.id],
      )
      assert.deepEqual(
        audit.map(({ actorAccountId, changes }) => [actorAccountId, changes]),
        [
          [
            admin.user.id,
            {
              activity: "DISBURSEMENT_SIMULATED",
              calculationId: batch.calculationId,
              batchId: batch.id,
            },
          ],
        ],
      )
      assert.deepEqual(
        { ...after, attempts: prior.attempts, audit: prior.audit },
        prior,
      )
    }
  },
)

test(
  "PG-035-F006-A003-T025 simulation key scope, actor and replay",
  { timeout: 90000 },
  async (t) => {
    const { base, prisma, admin, reader, seed } = await setup(t)
    enableSimulator(t)
    const second = await actor(prisma, "second-admin")
    const batch = await seed("key-one")
    const other = await seed("key-two")
    const first = batch.items[0]!.id
    const sibling = other.items[0]!.id
    for (const item of [first, sibling])
      await testDestination(prisma, item, admin.user.id)
    const before = await snapshot(prisma)
    const send = (
      by: typeof admin,
      id: string,
      item: string,
      body = payload(),
    ) => call(base, by.headers, itemAction(id, item, "simulate"), body)
    const written = await send(admin, batch.id, first)
    const after = await snapshot(prisma)
    const detailPath = `/${batch.id}/items/${first}`
    const detail = await call(base, reader.headers, detailPath)
    assert.equal(detail.status, 200)
    const saved = detail.json.item as {
      id: string
      attempt: { id: string; outcome: string }
      destination: { masked: string }
    }
    assert.equal(saved.id, first)
    assert.equal(saved.attempt.id, after.attempts[0]?.id)
    assert.equal(saved.attempt.outcome, "FAILED")
    assert.match(saved.destination.masked, /^•••• \d{4}$/)
    assert.deepEqual(
      (await call(base, admin.headers, detailPath)).json,
      detail.json,
    )
    assert.equal(
      (await call(base, admin.headers, `/${other.id}/items/${first}`)).status,
      404,
    )
    const staff = await actor(prisma, "details-staff", "STAFF")
    assert.equal((await call(base, staff.headers, detailPath)).status, 403)
    const replay = await send(
      second,
      batch.id,
      first,
      payload("FAILED", simulationKey.toUpperCase()),
    )
    const conflicts = [
      await send(admin, batch.id, first, payload("PENDING")),
      await send(admin, other.id, sibling),
      await send(admin, batch.id, first, payload("FAILED", randomUUID())),
    ]
    assert.deepEqual(await snapshot(prisma), after)
    assert.equal(written.status, 200)
    assert.equal(replay.status, 200)
    assert.equal(
      items(replay.json)[0]?.attempt?.id,
      items(written.json)[0]?.attempt?.id,
    )
    assert.deepEqual(
      after.attempts.map(({ itemId, idempotencyKey, createdBy, outcome }) => [
        itemId,
        idempotencyKey,
        createdBy,
        outcome,
      ]),
      [[first, simulationKey, admin.user.id, "FAILED"]],
    )
    assert.deepEqual(upstream(after), upstream(before))
    assert.equal(after.audit.length, before.audit.length + 1)
    for (const conflict of conflicts.slice(0, 2))
      assertError(
        conflict,
        409,
        "The idempotency key belongs to a different simulation",
      )
    assertError(conflicts[2]!, 409, "This item cannot be simulated")
    assert.equal(
      (await call(base, admin.headers, "/" + batch.id + "/cancel", {})).status,
      200,
    )
    const closed = await snapshot(prisma)
    assert.equal((await send(second, batch.id, first)).status, 200)
    assert.deepEqual(await snapshot(prisma), closed)
  },
)

test(
  "local simulator persists fictional bank and wallet labels",
  { timeout: 90000 },
  async (t) => {
    const { base, prisma, admin, seed } = await setup(t)
    enableSimulator(t)
    const examples = [
      ["TEST_BANK", "BPI"],
      ["TEST_BANK", "BDO"],
      ["TEST_BANK", "Fictional Bank"],
      ["TEST_EWALLET", "GCash"],
      ["TEST_EWALLET", "Maya"],
      ["TEST_EWALLET", "Fictional Wallet"],
    ] as const
    const batch = await seed(
      "simulator-labels",
      examples.map(() => ({ amount: "18.05" })),
    )
    const destinationPath = itemAction(
      batch.id,
      batch.items[0]!.id,
      "destination",
    )
    for (const invalid of [
      {
        kind: "TEST_BANK",
        institutionName: "BPI",
        holderName: "Employee",
        testReference: "1234",
        currency: "PHP",
      },
      {
        kind: "TEST_BANK",
        institutionName: "BPI",
        holderName: "Test Employee",
        testReference: "09123456789",
        currency: "PHP",
      },
      {
        kind: "TEST_BANK",
        institutionName: "BPI",
        holderName: "Test Employee",
        testReference: "1234",
        currency: "USD",
      },
    ])
      assert.equal(
        (await call(base, admin.headers, destinationPath, invalid)).status,
        400,
      )
    for (const [index, [kind, institutionName]] of examples.entries()) {
      const item = batch.items[index]!
      const body = {
        kind,
        institutionName,
        holderName: "Test Employee",
        testReference: "1234",
        currency: "PHP",
      }
      const result = await call(
        base,
        admin.headers,
        itemAction(batch.id, item.id, "destination"),
        body,
      )
      assert.equal(result.status, 200)
      const stored = await prisma.payrollSandboxDestination.findUniqueOrThrow({
        where: { itemId: item.id },
      })
      assert.equal(stored.institutionName, institutionName)
      assert.equal(stored.holderName, "Test Employee")
      assert.equal(stored.lastFour, "1234")
      assert.equal(stored.currency, "PHP")
      assert.equal(
        (
          await call(
            base,
            admin.headers,
            itemAction(batch.id, item.id, "destination"),
            body,
          )
        ).status,
        200,
      )
    }
  },
)
