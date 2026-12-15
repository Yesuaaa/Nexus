import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { billingPayrollReport } from "../../../src/features/billing/billing-payroll-report.js"
import { billingCashPlanning } from "../../../src/features/billing/billing-cash-planning.js"
import {
  attemptRequestHash,
  payrollXenditConfig,
  sendPayrollAttempt,
} from "../../../src/features/payroll/payroll-xendit-payout.js"
import { test, type TestContext } from "node:test"
import {
  actor,
  call,
  seedBatch,
  sourceRun,
  startDisbursements,
  withRejectedBankAudit,
} from "../../support/pg035-disbursements.js"

async function fixture(t: TestContext) {
  const { prisma, base } = await startDisbursements(t)
  const maker = await actor(prisma, "allocation-maker")
  const finance = await actor(prisma, "allocation-finance")
  const observer = await actor(prisma, "allocation-observer", "SUPERADMIN")
  const staff = await actor(prisma, "allocation-staff", "STAFF")
  const client = await actor(prisma, "allocation-client", "USER")
  const restricted = await actor(prisma, "allocation-restricted")
  await prisma.user.update({
    where: { id: restricted.user.id },
    data: { adminPageAccess: [] },
  })

  const originalFetch = globalThis.fetch
  t.mock.method(
    globalThis,
    "fetch",
    (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      assert.equal(new URL(String(input)).hostname, "127.0.0.1")
      return originalFetch(input, init)
    },
  )

  async function obligation(name: string) {
    const source = await sourceRun(
      prisma,
      maker.user.id,
      finance.user.id,
      name,
      [{ amount: "10000.00" }],
    )
    const batch = await seedBatch(
      prisma,
      source,
      maker.user.id,
      name,
      "BLOCKED",
    )
    const item = batch.items[0]!
    const payrollItem = source.items[0]!
    const destination = await prisma.payrollEmployeeDestination.create({
      data: {
        id: randomUUID(),
        employeeId: payrollItem.employeeId,
        environment: "REAL",
        channel: "BANK_TRANSFER",
        status: "APPROVED",
        holderName: "Synthetic Fixture",
        masked: "**** 0001",
        ciphertext: "fixture-ciphertext",
        nonce: "fixture-nonce",
        tag: "fixture-tag",
        submittedBy: maker.user.id,
        reviewedBy: finance.user.id,
      },
    })
    const request = (
      amount: string,
      expectedAvailable: string,
      requestId = randomUUID(),
    ) => ({
      requestId,
      items: [
        {
          payoutItemId: item.id,
          destinationId: destination.id,
          amount,
          expectedAvailable,
        },
      ],
    })
    const prepare = (
      body: ReturnType<typeof request>,
      headers = maker.headers,
    ) => call(base, headers, "/" + batch.id + "/bank-batches", body)
    const read = () =>
      call(
        base,
        maker.headers,
        "/" + batch.id + "/items/" + item.id + "/bank-allocations",
      )
    const release = (
      id: string,
      expectedReserved: string,
      headers = finance.headers,
      reason = "NO_PAYMENT_VERIFIED",
    ) =>
      call(
        base,
        headers,
        "/" + batch.id + "/bank-instructions/" + id + "/release",
        {
          reason,
          evidenceId: randomUUID(),
          expectedReserved,
          confirmedNoOutstandingTransfer: true,
        },
      )
    const settle = async (
      body: Record<string, unknown>,
      headers = finance.headers,
    ) => {
      const response = await fetch(
        base +
          "/payroll/runs/" +
          source.run.id +
          "/reconciliation/verified-settlements",
        {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({
            itemId: payrollItem.id,
            method: "BANK_TRANSFER",
            confirmedLive: true,
            currency: "PHP",
            amount: "10000.00",
            reference: randomUUID(),
            evidence: "Synthetic payment evidence",
            paymentDate: "2026-01-01",
            reason: "Synthetic payment review",
            ...body,
          }),
        },
      )
      return {
        status: response.status,
        json: (await response.json()) as Record<string, unknown>,
      }
    }
    return {
      batch,
      item,
      destination,
      payrollItem,
      source,
      request,
      prepare,
      read,
      release,
      settle,
    }
  }
  return {
    prisma,
    base,
    maker,
    finance,
    observer,
    staff,
    client,
    restricted,
    obligation,
  }
}

function instructionId(result: { json: Record<string, unknown> }) {
  const [instruction] = result.json.instructions as { id: string }[]
  return instruction!.id
}

test(
  "bank allocations preserve recognized balances through partial settlement, reversal and release",
  { timeout: 90_000 },
  async (t) => {
    const {
      prisma,
      maker,
      finance,
      observer,
      staff,
      client,
      restricted,
      obligation,
    } = await fixture(t)
    const run = await obligation("bank-lifecycle")
    const request = run.request("4000.00", "10000.00")
    const dateRange = { from: "2070-01-01", to: "2070-12-31" }
    const projectFinancials = async () => {
      const report = await billingPayrollReport({
        ...dateRange,
        asOf: "2070-12-31",
      })
      const cash = await billingCashPlanning({
        ...dateRange,
        search: "",
        type: "",
        direction: "",
        status: "",
        sortBy: "",
        sortOrder: "",
      })
      return {
        reportOutstanding: report.rows[0]?.payroll.outstanding,
        reportPaid: report.rows[0]?.payroll.confirmed,
        cash: cash.rows.find((row) => row.id === report.rows[0]?.id)?.cells,
      }
    }
    const financialOpening = await projectFinancials()
    assert.equal(financialOpening.reportOutstanding, "10000.00")
    assert.equal(financialOpening.reportPaid, "0.00")
    assert.ok(financialOpening.cash)
    const opening = (await run.read()).json.allocation
    assert.deepEqual(opening, {
      approved: "10000",
      settled: "0",
      outstanding: "10000",
      bankReserved: "0",
      providerReserved: "0",
      available: "10000",
    })
    for (const identity of [observer, staff, client, restricted])
      assert.equal((await run.prepare(request, identity.headers)).status, 403)

    const prepared = await run.prepare(request)
    assert.equal(prepared.status, 201, JSON.stringify(prepared.json))
    assert.doesNotMatch(
      JSON.stringify(prepared.json),
      /fixture-ciphertext|fixture-nonce|fixture-tag/,
    )
    const instruction = instructionId(prepared)
    assert.equal(await prisma.payrollBankPaymentInstruction.count(), 1)
    const replay = await run.prepare(request)
    assert.equal(replay.status, 200)
    assert.deepEqual(replay.json, prepared.json)
    assert.equal(
      (
        await run.prepare({
          ...request,
          items: [{ ...request.items[0]!, amount: "3000.00" }],
        })
      ).status,
      409,
    )
    assert.equal(
      (await run.prepare(run.request("6000.00", "10000.00"))).status,
      409,
    )
    assert.equal(
      (await run.prepare(run.request("6000.01", "6000.00"))).status,
      409,
    )
    const other = await run.prepare(run.request("6000.00", "6000.00"))
    assert.equal(other.status, 201, JSON.stringify(other.json))
    assert.equal((await run.prepare(run.request("0.01", "0.00"))).status, 409)
    assert.equal((await run.settle({ amount: "1.00" })).status, 409)

    const allocated = (await run.read()).json.allocation
    assert.deepEqual(allocated, {
      approved: "10000",
      settled: "0",
      outstanding: "10000",
      bankReserved: "10000",
      providerReserved: "0",
      available: "0",
    })
    assert.equal(await prisma.payrollVerifiedSettlement.count(), 0)
    assert.deepEqual(await projectFinancials(), financialOpening)
    assert.equal(
      (await run.release(instructionId(other), "6000.00", observer.headers))
        .status,
      403,
    )
    assert.equal(
      (await run.release(instructionId(other), "6000.00", maker.headers))
        .status,
      403,
    )
    assert.equal(
      (await run.release(instructionId(other), "6000.00")).status,
      200,
    )
    assert.equal(await prisma.payrollVerifiedSettlement.count(), 0)
    assert.deepEqual(await projectFinancials(), financialOpening)
    assert.deepEqual((await run.read()).json.allocation, {
      approved: "10000",
      settled: "0",
      outstanding: "10000",
      bankReserved: "4000",
      providerReserved: "0",
      available: "6000",
    })

    assert.equal(
      (
        await run.settle(
          { bankInstructionId: instruction, amount: "1000.00" },
          maker.headers,
        )
      ).status,
      403,
    )
    const partial = await run.settle({
      bankInstructionId: instruction,
      amount: "1500.00",
    })
    assert.equal(partial.status, 201, JSON.stringify(partial.json))
    assert.deepEqual((await run.read()).json.allocation, {
      approved: "10000",
      settled: "1500",
      outstanding: "8500",
      bankReserved: "2500",
      providerReserved: "0",
      available: "6000",
    })
    const afterPartial = await projectFinancials()
    assert.equal(afterPartial.reportOutstanding, "8500.00")
    assert.equal(afterPartial.reportPaid, "1500.00")
    assert.ok(afterPartial.cash?.includes("8500.00"))
    const final = await run.settle({
      bankInstructionId: instruction,
      amount: "2500.00",
    })
    assert.equal(final.status, 201)
    assert.equal(
      (await run.settle({ bankInstructionId: instruction, amount: "1.00" }))
        .status,
      409,
    )
    assert.deepEqual((await run.read()).json.allocation, {
      approved: "10000",
      settled: "4000",
      outstanding: "6000",
      bankReserved: "0",
      providerReserved: "0",
      available: "6000",
    })

    const reverse = await run.settle({
      reversesId: partial.json.id,
      amount: "1500.00",
    })
    assert.equal(reverse.status, 201)
    assert.equal(reverse.json.bankInstructionId, instruction)
    assert.equal(await prisma.payrollVerifiedSettlement.count(), 3)
    const afterReturn = await projectFinancials()
    assert.equal(afterReturn.reportOutstanding, "7500.00")
    assert.equal(afterReturn.reportPaid, "2500.00")
    assert.ok(afterReturn.cash?.includes("7500.00"))
    assert.equal(
      (await run.settle({ bankInstructionId: instruction, amount: "1.00" }))
        .status,
      409,
    )
    assert.equal(
      (await run.prepare(run.request("7500.00", "7500.00"))).status,
      409,
    )
    assert.equal((await run.release(instruction, "1500.00")).status, 409)
    assert.equal(
      (
        await run.release(
          instruction,
          "1500.00",
          finance.headers,
          "RETURN_VERIFIED",
        )
      ).status,
      200,
    )
    assert.deepEqual((await run.read()).json.allocation, {
      approved: "10000",
      settled: "2500",
      outstanding: "7500",
      bankReserved: "0",
      providerReserved: "0",
      available: "7500",
    })
    const audit = await prisma.workforceManagementChange.findMany({
      where: {
        subjectId: run.source.run.id,
        action: "PAYROLL_DOCUMENT_ACTIVITY",
      },
    })
    const bankAudit = audit.map((row) => row.changes as Record<string, unknown>)
    assert.equal(
      bankAudit.filter((row) => row.activity === "DISBURSEMENT_BANK_PREPARED")
        .length,
      2,
    )
    assert.ok(
      bankAudit.some(
        (row) =>
          row.activity === "DISBURSEMENT_BANK_REOPENED" &&
          row.reservedBefore === "0.00" &&
          row.reservedAfter === "1500.00",
      ),
    )
    assert.ok(
      audit.some(
        (row) =>
          row.actorAccountId === finance.user.id &&
          typeof (row.changes as Record<string, unknown>)
            .allocationEvidenceId === "string" &&
          (row.changes as Record<string, unknown>).allocationReason ===
            "RETURN_VERIFIED",
      ),
    )
  },
)

test(
  "active provider attempts and bank preparations exclude one another without provider I/O",
  { timeout: 90_000 },
  async (t) => {
    const { prisma, base, maker, obligation } = await fixture(t)
    const fromProvider = await obligation("provider-reserves")
    await prisma.payrollXenditPayout.create({
      data: {
        itemId: fromProvider.item.id,
        requestHash: "legacy-fixture",
        attempts: {
          create: {
            destinationId: fromProvider.destination.id,
            amount: "10000.00",
            requestedBy: maker.user.id,
            requestHash: "legacy-attempt",
            status: "PENDING",
          },
        },
      },
    })
    assert.equal(
      (await fromProvider.prepare(fromProvider.request("1.00", "0.00"))).status,
      409,
    )
    const provider = (await fromProvider.read()).json.allocation as {
      providerReserved: string
    }
    assert.equal(provider.providerReserved, "10000")

    for (const [key, value] of Object.entries({
      NODE_ENV: "test",
      PAYROLL_XENDIT_TEST_ENABLED: "true",
      PAYROLL_XENDIT_PAUSE_NEW_DISPATCH: "false",
      PAYROLL_XENDIT_TEST_WALLET: "09000000000",
      XENDIT_TEST_SECRET_KEY: "xnd_development_mock",
      XENDIT_TEST_WEBHOOK_TOKEN: "fixture-token",
    })) {
      const old = process.env[key]
      process.env[key] = value
      t.after(() => {
        if (old === undefined) delete process.env[key]
        else process.env[key] = old
      })
    }
    const fromBank = await obligation("bank-reserves")
    assert.equal(
      (await fromBank.prepare(fromBank.request("10000.00", "10000.00"))).status,
      201,
    )
    for (const suffix of [
      "/submit",
      "/items/" + fromBank.item.id + "/xendit-test",
    ]) {
      const result = await call(
        base,
        maker.headers,
        "/" + fromBank.batch.id + suffix,
        {},
      )
      assert.equal(result.status, 409)
      assert.match(String(result.json.error), /unallocated outstanding balance/)
    }
    assert.equal(
      await prisma.payrollXenditPayout.count({
        where: { itemId: fromBank.item.id },
      }),
      0,
    )
    assert.equal(
      (await call(base, maker.headers, "/" + fromBank.batch.id + "/cancel", {}))
        .status,
      409,
    )

    const config = payrollXenditConfig()
    assert.ok(config)
    const testDestination = await prisma.payrollEmployeeDestination.create({
      data: {
        id: randomUUID(),
        employeeId: fromBank.payrollItem.employeeId,
        environment: "XENDIT_TEST",
        status: "APPROVED",
        channel: "PH_BPI",
        holderName: "Synthetic Fixture",
        masked: "**** 0001",
        ciphertext: "fixture",
        nonce: "fixture",
        tag: "fixture",
        submittedBy: maker.user.id,
      },
    })
    const legacy = await prisma.payrollXenditPayout.create({
      data: {
        itemId: fromBank.item.id,
        requestHash: "fixture-provider",
        attempts: {
          create: {
            destinationId: testDestination.id,
            amount: fromBank.item.amount,
            requestedBy: maker.user.id,
            requestHash: attemptRequestHash(
              config,
              testDestination.id,
              fromBank.item.amount,
            ),
            status: "FAILED",
            failureCode: "TEMPORARY_TRANSFER_ERROR",
            providerId: "fixture-terminal-failure",
            providerUpdatedAt: new Date("2026-01-01T00:00:00Z"),
          },
        },
      },
      include: { attempts: true },
    })
    const itemRoute =
      "/" + fromBank.batch.id + "/items/" + fromBank.item.id + "/xendit-test"
    const retry = await call(base, maker.headers, itemRoute, { retry: true })
    assert.equal(retry.status, 409)
    assert.match(String(retry.json.error), /unallocated outstanding balance/)

    const attempt = legacy.attempts[0]!
    await prisma.payrollXenditAttempt.update({
      where: { id: attempt.id },
      data: {
        status: "SUBMITTING",
        providerId: null,
        providerUpdatedAt: null,
        failureCode: null,
        firstDispatchAt: new Date(),
      },
    })
    await assert.rejects(
      sendPayrollAttempt(config, attempt.id),
      /unallocated outstanding balance/,
    )
    const resume = await call(base, maker.headers, itemRoute, { resume: true })
    assert.equal(resume.status, 409)
    assert.match(String(resume.json.error), /unallocated outstanding balance/)
    const attempts = await prisma.payrollXenditAttempt.findMany({
      where: { payoutId: legacy.id },
    })
    assert.equal(attempts.length, 1)
    assert.equal(attempts[0]?.claimToken, null)
  },
)

test(
  "late provider success requires Finance to resolve the conflicting bank reservation",
  { timeout: 90_000 },
  async (t) => {
    const { prisma, maker, observer, obligation } = await fixture(t)
    const run = await obligation("late-provider-success")
    const providerId = "fixture-late-provider-success"
    const payout = await prisma.payrollXenditPayout.create({
      data: {
        itemId: run.item.id,
        requestHash: "fixture-late-provider",
        attempts: {
          create: {
            destinationId: run.destination.id,
            amount: "10000.00",
            requestedBy: maker.user.id,
            requestHash: "fixture-late-attempt",
            status: "FAILED",
            providerId,
            providerUpdatedAt: new Date("2026-01-01T00:00:00Z"),
          },
        },
      },
      include: { attempts: true },
    })
    const attempt = payout.attempts[0]!
    const prepared = await run.prepare(run.request("10000.00", "10000.00"))
    assert.equal(prepared.status, 201, JSON.stringify(prepared.json))
    const instruction = instructionId(prepared)
    await prisma.payrollXenditWebhookEvent.create({
      data: {
        id: randomUUID(),
        attemptId: attempt.id,
        event: "v3_payout.succeeded",
        processingState: "PROCESSED",
        providerUpdatedAt: new Date("2026-01-01T00:01:00Z"),
      },
    })

    const confirmation = {
      providerAttemptId: attempt.id,
      reference: "fixture-late-provider-receipt",
    }
    assert.equal((await run.settle(confirmation, maker.headers)).status, 403)
    assert.equal((await run.settle(confirmation, observer.headers)).status, 403)
    const blocked = await run.settle(confirmation)
    assert.equal(blocked.status, 409, JSON.stringify(blocked.json))
    assert.match(String(blocked.json.error), /conflicting bank allocation/)
    assert.equal(await prisma.payrollVerifiedSettlement.count(), 0)

    const reserved = (await run.read()).json.allocation
    assert.equal(
      (
        await withRejectedBankAudit(prisma, "DISBURSEMENT_BANK_RELEASED", () =>
          run.release(instruction, "10000.00"),
        )
      ).status,
      500,
    )
    assert.deepEqual((await run.read()).json.allocation, reserved)
    assert.equal((await run.release(instruction, "10000.00")).status, 200)
    assert.equal((await run.settle(confirmation)).status, 201)
    assert.equal((await run.settle(confirmation)).status, 409)
    assert.equal(await prisma.payrollVerifiedSettlement.count(), 1)
  },
)

test(
  "concurrent Finance confirmation consumes a bank instruction once",
  { timeout: 90_000 },
  async (t) => {
    const { prisma, obligation } = await fixture(t)
    const run = await obligation("bank-finance-race")
    const prepared = await run.prepare(run.request("10000.00", "10000.00"))
    assert.equal(prepared.status, 201, JSON.stringify(prepared.json))
    const bankInstructionId = instructionId(prepared)
    const results = await Promise.all([
      run.settle({ bankInstructionId, reference: "fixture-race-receipt-one" }),
      run.settle({ bankInstructionId, reference: "fixture-race-receipt-two" }),
    ])
    assert.deepEqual(results.map((result) => result.status).sort(), [201, 409])
    const rows = await prisma.payrollVerifiedSettlement.findMany({
      where: { bankInstructionId },
    })
    assert.equal(rows.length, 1)
    assert.equal(rows[0]?.amount.toFixed(2), "10000.00")
    assert.deepEqual((await run.read()).json.allocation, {
      approved: "10000",
      settled: "10000",
      outstanding: "0",
      bankReserved: "0",
      providerReserved: "0",
      available: "0",
    })
  },
)

test(
  "logical replays and sequential conflicts leave one instruction and failed audit rolls back",
  { timeout: 90_000 },
  async (t) => {
    const { prisma, obligation } = await fixture(t)
    const bank = await obligation("serialized-bank")
    const request = bank.request("10000.00", "10000.00")
    const replay = await Promise.all([
      bank.prepare(request),
      bank.prepare(request),
    ])
    assert.deepEqual(replay.map((result) => result.status).sort(), [200, 201])
    assert.deepEqual(replay[0]?.json, replay[1]?.json)
    assert.equal(
      (await bank.prepare(bank.request("10000.00", "10000.00"))).status,
      409,
    )

    const manual = await obligation("serialized-manual")
    assert.equal((await manual.settle({})).status, 201)
    assert.equal(
      (await manual.prepare(manual.request("10000.00", "10000.00"))).status,
      409,
    )

    const audit = await obligation("audit-rollback")
    assert.equal(
      (
        await withRejectedBankAudit(prisma, "DISBURSEMENT_BANK_PREPARED", () =>
          audit.prepare(audit.request("10000.00", "10000.00")),
        )
      ).status,
      500,
    )
    assert.equal(
      await prisma.payrollBankTransferBatch.count({
        where: { batchId: audit.batch.id },
      }),
      0,
    )
    assert.deepEqual((await audit.read()).json.allocation, {
      approved: "10000",
      settled: "0",
      outstanding: "10000",
      bankReserved: "0",
      providerReserved: "0",
      available: "10000",
    })
  },
)
