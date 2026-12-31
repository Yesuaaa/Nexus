import assert from "node:assert/strict"
import { fork, type ChildProcess } from "node:child_process"
import { once } from "node:events"
import { setTimeout as delay } from "node:timers/promises"
import { test } from "node:test"
import type { readReconciliation } from "../../../src/features/payroll/payroll-reconciliation.service.js"
import { encryptPayrollDestination } from "../../../src/features/payroll/payroll-destination-encryption.js"
import {
  actor,
  call,
  seedBatch,
  sourceRun,
  startDisbursements,
} from "../../support/pg035-disbursements.js"
import { randomUUID } from "node:crypto"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { closeServer, listen } from "../../support/pglite-app.js"

type ReconciliationResponse = Awaited<ReturnType<typeof readReconciliation>>
type DisbursementProcessingResponse = {
  processing: { status: string }
  items: {
    xenditPayout: { attempts: { requiresProviderInvestigation: boolean }[] }
  }[]
}

const sourceWorker = import.meta.url.endsWith(".ts")
const workerEntry = new URL(
  sourceWorker
    ? "../../../src/payroll-dispatch-worker.ts"
    : "../../../src/payroll-dispatch-worker.js",
  import.meta.url,
)
const workerPreload = new URL(
  "../../support/payroll-worker-provider-mock.mjs",
  import.meta.url,
)
const workerArgs = [
  ...(sourceWorker ? ["--import", "tsx"] : []),
  "--import",
  workerPreload.href,
]

for (const scenario of [
  "twenty aged payouts",
  "pre-dispatch crash",
  "expired uncertain payout",
  "native stale claimant",
  "scheduled retry",
  "native webhook interruption and race",
  "native early reversal",
  "native residual restart",
] as const) {
  const slowFixture =
    scenario === "twenty aged payouts" &&
    !process.env.PAYROLL_NATIVE_DISPATCH_TEST
  const timeout = slowFixture ? 240_000 : 150_000
  test("standalone worker: " + scenario, { timeout }, async (t) => {
    const { prisma, base } = (await (async () => {
      if (!process.env.PAYROLL_NATIVE_DISPATCH_TEST)
        return scenario.startsWith("native ") || scenario === "scheduled retry"
          ? null
          : startDisbursements(t)
      const url = new URL(process.env.DATABASE_URL ?? "")
      assert.equal(url.hostname, "127.0.0.1")
      assert.match(url.pathname, /^\/payroll_dispatch_test_[a-f0-9]{32}$/)
      assert.equal(process.env.DIRECT_URL, url.toString())
      assert.equal(process.env.NODE_ENV, "test")
      const prisma = getPrisma()!
      const [identity] = await prisma.$queryRaw<
        { name: string; version: string }[]
      >`SELECT current_database() AS name, version()`
      assert.equal(identity?.name, url.pathname.slice(1))
      if (
        /^PostgreSQL \d+(?:\.\d+)*, compiled by Visual C\+\+ build \d+, 64-bit$/.test(
          identity?.version ?? "",
        )
      ) {
        const [location] = await prisma.$queryRaw<
          { directory: string }[]
        >`SELECT current_setting('data_directory') AS directory`
        assert.match(
          location!.directory.replaceAll("\\", "/"),
          /\/\.test-build\/payroll-stabilization-[a-f0-9]{32}$/,
        )
      } else {
        assert.match(identity?.version ?? "", /^PostgreSQL .* on /)
      }
      assert.equal(await prisma.payrollDisbursementBatch.count(), 0)
      process.env.JWT_SECRET = randomUUID().repeat(2)
      const { server, origin } = await listen(createApp())
      t.after(async () => {
        await closeServer(server)
        await disconnectPrisma()
      })
      return { prisma, base: origin + "/api" }
    })()) ?? { prisma: null, base: "" }
    if (!prisma) return t.skip("Requires disposable native PostgreSQL")
    const settings = {
      NODE_ENV: "test",
      PAYROLL_XENDIT_TEST_ENABLED: "true",
      PAYROLL_XENDIT_TEST_WALLET: "09000000000",
      XENDIT_TEST_SECRET_KEY: "xnd_development_mock",
      XENDIT_TEST_WEBHOOK_TOKEN: "test-token",
      PAYROLL_XENDIT_TEST_BUSINESS_ID: "test-business",
      PAYROLL_DESTINATION_ENCRYPTION_KEY: "12".repeat(32),
    }
    for (const [key, value] of Object.entries(settings)) {
      const old = process.env[key]
      process.env[key] = value
      t.after(() => {
        if (old === undefined) delete process.env[key]
        else process.env[key] = old
      })
    }
    const admin = await actor(prisma, "dispatch-admin")
    const reviewer = await actor(prisma, "dispatch-reviewer")
    const source = await sourceRun(
      prisma,
      admin.user.id,
      reviewer.user.id,
      "dispatch-restart",
      Array.from(
        { length: scenario === "twenty aged payouts" ? 20 : 1 },
        () => ({
          amount: scenario === "native residual restart" ? "10000.00" : "18.05",
        }),
      ),
    )
    const batch = await seedBatch(
      prisma,
      source,
      admin.user.id,
      "dispatch-restart",
    )
    for (const item of source.items) {
      const id = item.employeeId + "-destination"
      const { version, ...encrypted } = encryptPayrollDestination(
        "TEST-GCASH-0001",
        item.employeeId,
        id,
      )
      await prisma.payrollEmployeeDestination.create({
        data: {
          id,
          employeeId: item.employeeId,
          channel: "PH_GCASH",
          holderName: "Payroll test",
          masked: "•••• 0001",
          status: "APPROVED",
          submittedBy: admin.user.id,
          keyVersion: version,
          ...encrypted,
        },
      })
    }
    assert.equal(
      (await call(base, admin.headers, "/" + batch.id + "/validate", {}))
        .status,
      200,
    )
    assert.equal(
      (await call(base, admin.headers, "/" + batch.id + "/submit", {})).status,
      202,
    )
    await prisma.payrollXenditAttempt.updateMany({
      data: { createdAt: new Date(Date.now() - 86_400_000) },
    })

    const evidence = new Map<
      string,
      { body: string; status: string; payoutId: string }
    >()
    const requests: string[] = []
    const children: ChildProcess[] = []
    const stop = async (child: ChildProcess) => {
      if (child.exitCode !== null || child.signalCode !== null) return
      const exited = once(child, "exit")
      child.kill("SIGKILL")
      await exited
    }
    t.after(async () => {
      await Promise.all(children.map(stop))
    })
    let paused = false
    let fenced = false
    let webhookClaimed = false
    let polls = 0
    const start = (
      loseResponse: boolean,
      pauseBeforeProvider = false,
      pauseWebhook = false,
      pauseNewDispatch = false,
    ) => {
      const child = fork(workerEntry, [], {
        execArgv: workerArgs,
        env: {
          ...process.env,
          PAYROLL_TEST_PAUSE_AFTER_CLAIM: pauseBeforeProvider ? "1" : "0",
          PAYROLL_TEST_PAUSE_WEBHOOK: pauseWebhook ? "1" : "0",
          PAYROLL_XENDIT_PAUSE_NEW_DISPATCH: pauseNewDispatch
            ? "true"
            : "false",
        },
      })
      children.push(child)
      child.on(
        "message",
        (message: {
          key: string
          body: string
          claimed?: boolean
          polled?: boolean
          fenced?: boolean
          webhookClaimed?: boolean
        }) => {
          if (message.webhookClaimed) {
            webhookClaimed = true
            return
          }
          if (message.polled) {
            polls++
            return
          }
          if (message.fenced) {
            fenced = true
            return
          }
          if (message.claimed) {
            paused = true
            return
          }
          requests.push(message.key)
          let result = evidence.get(message.key)
          if (!result) {
            const index = evidence.size + 1
            result = {
              body: message.body,
              payoutId: "po-restart-" + index,
              status:
                index === 19 || (scenario === "scheduled retry" && index === 1)
                  ? "FAILED"
                  : index === 20
                    ? "ACCEPTED"
                    : "SUCCEEDED",
            }
            evidence.set(message.key, result)
          }
          assert.equal(message.body, result.body)
          if (
            !loseResponse ||
            requests.length !== (scenario.startsWith("native ") ? 1 : 13)
          )
            child.send(result)
        },
      )
      return child
    }
    const waitFor = async (check: () => boolean | Promise<boolean>) => {
      // The single-connection embedded socket fixture took roughly six seconds
      // per dispatch in a measured run; native PostgreSQL passed the original
      // deadline. Preserve the native timing and all exact payout assertions.
      const pollsAllowed = slowFixture
        ? 1200
        : scenario === "native residual restart"
          ? 800
          : 300
      for (let index = 0; index < pollsAllowed; index++) {
        if (await check()) return
        await delay(100)
      }
      assert.fail(
        `Worker did not reach expected state (mock requests: ${requests.length}, polls: ${polls})`,
      )
    }
    if (scenario === "native residual restart") {
      const originalWorker = start(false)
      await waitFor(
        async () =>
          (await prisma.payrollXenditAttempt.count({
            where: { status: "SUCCEEDED" },
          })) === 1,
      )
      const original = await prisma.payrollXenditAttempt.findFirstOrThrow()
      const now = new Date().toISOString()
      const evidenceReceipt = await fetch(
        base + "/webhooks/xendit/payroll-test",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-callback-token": "test-token",
          },
          body: JSON.stringify({
            event: "v3_payout.succeeded",
            business_id: "test-business",
            created: now,
            data: {
              payout_id: original.providerId,
              reference_id: "payroll-test-attempt-" + original.id,
              destination_currency: "PHP",
              destination_amount: 400000,
              status: "SUCCEEDED",
              updated: now,
            },
          }),
        },
      )
      assert.equal(evidenceReceipt.status, 200)
      await waitFor(
        async () =>
          (await prisma.payrollXenditWebhookEvent.count({
            where: { processingState: "INVESTIGATE_AMOUNT" },
          })) === 1,
      )
      await stop(originalWorker)
      const receipt = await fetch(
        base +
          "/payroll/runs/" +
          source.run.id +
          "/reconciliation/verified-settlements",
        {
          method: "POST",
          headers: {
            ...reviewer.headers,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            itemId: source.items[0]!.id,
            providerAttemptId: original.id,
            currency: "PHP",
            amount: "4000.00",
            paymentDate: "2026-01-03",
            method: "BANK_TRANSFER",
            reference: "restart-fixture-receipt",
            evidence: "Synthetic verified receipt",
            reason: "Independent verification",
            confirmedLive: true,
          }),
        },
      )
      assert.equal(receipt.status, 201, await receipt.clone().text())
      const id = randomUUID()
      assert.equal(
        (
          await call(
            base,
            admin.headers,
            "/" + batch.id + "/items/" + batch.items[0]!.id + "/xendit-test",
            {
              residual: { requestId: id, expectedAmount: "6000.00" },
            },
          )
        ).status,
        202,
      )
      requests.length = 0
      const interrupted = start(true)
      await waitFor(() => requests.length === 1)
      const claimed = await prisma.payrollXenditAttempt.findUniqueOrThrow({
        where: { id },
      })
      assert.ok(
        claimed.firstDispatchAt && claimed.claimExpiresAt && claimed.claimToken,
      )
      assert.equal(claimed.amount.toFixed(2), "6000.00")
      assert.equal(claimed.providerId, null)
      assert.equal(
        claimed.claimExpiresAt.getTime() - claimed.firstDispatchAt.getTime(),
        60_000,
      )
      await stop(interrupted)
      const previousPolls = polls
      const replacement = start(false)
      await waitFor(() => polls >= previousPolls + 2)
      assert.deepEqual(requests, [id])
      await waitFor(
        async () =>
          (await prisma.payrollXenditAttempt.count({
            where: { id, status: "SUCCEEDED" },
          })) === 1,
      )
      const recovered = await prisma.payrollXenditAttempt.findUniqueOrThrow({
        where: { id },
      })
      await stop(replacement)
      assert.deepEqual(requests, [id, id])
      assert.equal(recovered.providerId, evidence.get(id)?.payoutId)
      assert.equal(recovered.claimToken, null)
      assert.deepEqual(recovered.firstDispatchAt, claimed.firstDispatchAt)
      assert.equal(await prisma.payrollXenditAttempt.count(), 2)
      assert.equal(await prisma.payrollVerifiedSettlement.count(), 1)
      const reconciliation = await fetch(
        base + "/payroll/runs/" + source.run.id + "/reconciliation",
        { headers: admin.headers },
      )
      assert.equal(reconciliation.status, 200)
      const result = (await reconciliation.json()) as {
        outstanding: string
        amounts: { unresolved: string; realPaid: string }
      }
      assert.equal(result.amounts.unresolved, "6000.00")
      assert.equal(result.outstanding, "6000.00")
      assert.equal(result.amounts.realPaid, "4000.00")
      return
    }
    if (
      scenario === "native webhook interruption and race" ||
      scenario === "native early reversal"
    ) {
      if (scenario === "native early reversal") {
        const pausedWorker = start(false, false, false, true)
        await waitFor(() => polls >= 2)
        assert.deepEqual(requests, [])
        assert.equal(
          await prisma.payrollXenditAttempt.count({
            where: { firstDispatchAt: null },
          }),
          1,
        )
        await stop(pausedWorker)
      }
      const invalidWorker = fork(workerEntry, [], {
        execArgv: workerArgs,
        env: { ...process.env, PAYROLL_XENDIT_TEST_BUSINESS_ID: "" },
      })
      children.push(invalidWorker)
      const [exitCode] = await once(invalidWorker, "exit")
      assert.equal(exitCode, 1)
      const dispatch = start(true)
      await waitFor(() => requests.length === 1)
      const id = requests[0]!
      const providerId = evidence.get(id)!.payoutId
      const sendWebhook = (event: string, status: string, updated: string) =>
        fetch(base + "/webhooks/xendit/payroll-test", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-callback-token": "test-token",
          },
          body: JSON.stringify({
            event,
            business_id: "test-business",
            created: updated,
            data: {
              payout_id: providerId,
              reference_id: "payroll-test-attempt-" + id,
              destination_amount: 1805,
              destination_currency: "PHP",
              status,
              updated,
            },
          }),
        })
      const successTime = new Date().toISOString()
      if (scenario === "native early reversal") {
        const reversedAt = new Date(Date.now() + 60_000).toISOString()
        const reverse = () =>
          sendWebhook("v3_payout.reversed", "REVERSED", reversedAt)
        assert.equal((await reverse()).status, 200)
        const processor = start(false)
        await waitFor(
          async () =>
            (await prisma.payrollXenditWebhookEvent.count({
              where: { attemptId: id, processingState: "PENDING" },
            })) === 1,
        )
        assert.equal(
          (
            await prisma.payrollXenditAttempt.findUniqueOrThrow({
              where: { id },
            })
          ).status,
          "SUBMITTING",
        )
        assert.equal((await reverse()).status, 200)
        dispatch.send({ status: "SUCCEEDED", payoutId: providerId })
        await waitFor(
          async () =>
            (await prisma.payrollXenditAttempt.count({
              where: { id, status: "REVERSED" },
            })) === 1,
        )
        assert.equal(
          (await sendWebhook("v3_payout.succeeded", "SUCCEEDED", successTime))
            .status,
          200,
        )
        await waitFor(
          async () =>
            (await prisma.payrollXenditWebhookEvent.count({
              where: { processingState: "PROCESSED" },
            })) === 2,
        )
        await Promise.all([stop(dispatch), stop(processor)])
        assert.deepEqual(requests, [id])
        assert.equal(await prisma.payrollXenditAttempt.count(), 1)
        const final = await prisma.payrollXenditAttempt.findUniqueOrThrow({
          where: { id },
        })
        assert.equal(final.providerId, providerId)
        assert.equal(final.status, "REVERSED")
        const events = await prisma.payrollXenditWebhookEvent.findMany({
          orderBy: { observedAt: "asc" },
        })
        assert.deepEqual(
          events.map(({ event }) => event),
          ["v3_payout.reversed", "v3_payout.succeeded"],
        )
        const reconciliation = await fetch(
          base + "/payroll/runs/" + source.run.id + "/reconciliation",
          { headers: admin.headers },
        )
        assert.equal(reconciliation.status, 200)
        const { amounts } =
          (await reconciliation.json()) as ReconciliationResponse
        assert.equal(amounts.providerConfirmed, "0.00")
        assert.equal(amounts.reversed, "18.05")
        assert.equal(amounts.unresolved, "18.05")
        return
      }
      const receipts = await Promise.all([
        sendWebhook("v3_payout.succeeded", "SUCCEEDED", successTime),
        sendWebhook("v3_payout.succeeded", "SUCCEEDED", successTime),
      ])
      assert.deepEqual(
        receipts.map((response) => response.status),
        [200, 200],
      )
      const pending = await prisma.payrollXenditWebhookEvent.findFirstOrThrow()
      assert.equal(pending.processingState, "PENDING")
      assert.equal(await prisma.payrollXenditWebhookEvent.count(), 1)
      const interrupted = start(false, false, true)
      await waitFor(() => webhookClaimed)
      const competitor = start(false)
      const beforePoll = polls
      await waitFor(() => polls > beforePoll)
      assert.equal(
        (
          await prisma.payrollXenditWebhookEvent.findUniqueOrThrow({
            where: { id: pending.id },
          })
        ).processingState,
        "PENDING",
      )
      await stop(interrupted)
      await prisma.payrollXenditWebhookEvent.update({
        where: { id: pending.id },
        data: { nextProcessAt: new Date(Date.now() - 1000) },
      })
      await waitFor(
        async () =>
          (await prisma.payrollXenditWebhookEvent.count({
            where: { id: pending.id, processingState: "PROCESSED" },
          })) === 1,
      )
      dispatch.send({ status: "ACCEPTED", payoutId: providerId })
      await waitFor(
        async () =>
          (await prisma.payrollXenditAttempt.count({
            where: { id, claimToken: null },
          })) === 1,
      )
      const older = new Date(Date.parse(successTime) - 1000).toISOString()
      assert.equal(
        (
          await sendWebhook(
            "v3_payout.pending_compliance",
            "PENDING_COMPLIANCE_ASSESSMENT",
            older,
          )
        ).status,
        200,
      )
      await waitFor(
        async () =>
          (await prisma.payrollXenditWebhookEvent.count({
            where: { processingState: "PROCESSED" },
          })) === 2,
      )
      await Promise.all([stop(dispatch), stop(competitor)])
      const final = await prisma.payrollXenditAttempt.findUniqueOrThrow({
        where: { id },
      })
      assert.equal(final.status, "SUCCEEDED")
      assert.equal(final.providerId, providerId)
      assert.equal(await prisma.payrollXenditAttempt.count(), 1)
      assert.deepEqual(requests, [id])
      const response = await fetch(
        base + "/payroll/runs/" + source.run.id + "/reconciliation",
        { headers: admin.headers },
      )
      assert.equal(response.status, 200)
      const { amounts } = (await response.json()) as ReconciliationResponse
      assert.equal(amounts.providerConfirmed, "18.05")
      assert.equal(amounts.unresolved, "0.00")
      return
    }
    if (scenario === "scheduled retry") {
      const worker = start(false)
      await waitFor(
        async () =>
          (await prisma.payrollXenditAttempt.count({
            where: { status: "FAILED" },
          })) === 1,
      )
      const original = await prisma.payrollXenditAttempt.findFirstOrThrow()
      const path =
        "/" + batch.id + "/items/" + batch.items[0]!.id + "/xendit-test"
      assert.equal(
        (await call(base, admin.headers, path, { retry: true })).status,
        202,
      )
      assert.equal(
        (await call(base, admin.headers, path, { retry: true })).status,
        409,
      )
      const queued = await prisma.payrollXenditAttempt.findFirstOrThrow({
        where: { status: "SUBMITTING" },
      })
      assert.ok(
        queued.nextDispatchAt &&
          queued.nextDispatchAt.getTime() - Date.now() > 3_500_000,
      )
      const previousPolls = polls
      await waitFor(() => polls >= previousPolls + 2)
      assert.deepEqual(requests, [original.id])
      await stop(worker)
      await prisma.payrollXenditAttempt.update({
        where: { id: queued.id },
        data: { nextDispatchAt: new Date(Date.now() - 1000) },
      })
      const restarted = start(false)
      await waitFor(
        async () =>
          (await prisma.payrollXenditAttempt.count({
            where: { status: "SUCCEEDED" },
          })) === 1,
      )
      const recovered = await prisma.payrollXenditAttempt.findUniqueOrThrow({
        where: { id: queued.id },
      })
      const updated = new Date(
        recovered.providerUpdatedAt!.getTime() + 1000,
      ).toISOString()
      const reversal = await fetch(base + "/webhooks/xendit/payroll-test", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-callback-token": "test-token",
        },
        body: JSON.stringify({
          event: "v3_payout.reversed",
          business_id: "test-business",
          created: updated,
          data: {
            payout_id: recovered.providerId,
            reference_id: "payroll-test-attempt-" + queued.id,
            destination_amount: 1805,
            destination_currency: "PHP",
            status: "REVERSED",
            updated,
          },
        }),
      })
      assert.equal(reversal.status, 200)
      await waitFor(
        async () =>
          (await prisma.payrollXenditAttempt.count({
            where: { id: queued.id, status: "REVERSED" },
          })) === 1,
      )
      await stop(restarted)
      assert.deepEqual(requests, [original.id, queued.id])
      assert.equal(await prisma.payrollXenditAttempt.count(), 2)
      assert.equal(
        (
          await prisma.payrollXenditAttempt.findUniqueOrThrow({
            where: { id: original.id },
          })
        ).status,
        "FAILED",
      )
      const reconciliation = await fetch(
        base + "/payroll/runs/" + source.run.id + "/reconciliation",
        { headers: admin.headers },
      )
      assert.equal(reconciliation.status, 200)
      const { amounts } =
        (await reconciliation.json()) as ReconciliationResponse
      assert.equal(amounts.providerConfirmed, "0.00")
      assert.equal(amounts.reversed, "18.05")
      assert.equal(amounts.unresolved, "18.05")
      return
    }
    if (scenario === "native stale claimant") {
      const first = start(true)
      await waitFor(() => requests.length === 1)
      const id = requests[0]!
      const original = await prisma.payrollXenditAttempt.findUniqueOrThrow({
        where: { id },
      })
      assert.ok(original.claimToken)
      await prisma.payrollXenditAttempt.update({
        where: { id },
        data: { claimExpiresAt: new Date(Date.now() - 1000) },
      })
      const second = start(false)
      await waitFor(
        async () =>
          (await prisma.payrollXenditAttempt.count({
            where: { id, status: "SUCCEEDED" },
          })) === 1,
      )
      first.send({ status: "FAILED", payoutId: "po-stale-conflict" })
      await waitFor(() => fenced)
      await Promise.all([stop(first), stop(second)])
      const final = await prisma.payrollXenditAttempt.findUniqueOrThrow({
        where: { id },
      })
      assert.equal(final.providerId, evidence.get(id)?.payoutId)
      assert.equal(final.status, "SUCCEEDED")
      assert.equal(final.claimToken, null)
      assert.equal(await prisma.payrollXenditAttempt.count(), 1)
      assert.deepEqual(requests, [id, id])
      const reconciliation = await fetch(
        base + "/payroll/runs/" + source.run.id + "/reconciliation",
        { headers: admin.headers },
      )
      assert.equal(reconciliation.status, 200)
      const { amounts } =
        (await reconciliation.json()) as ReconciliationResponse
      assert.equal(amounts.providerConfirmed, "18.05")
      assert.equal(amounts.unresolved, "0.00")
      return
    }
    if (scenario !== "twenty aged payouts") {
      const original = await prisma.payrollXenditAttempt.findFirstOrThrow()
      const first = start(false, true)
      await waitFor(() => paused)
      const claimed = await prisma.payrollXenditAttempt.findUniqueOrThrow({
        where: { id: original.id },
      })
      assert.ok(claimed.claimToken && claimed.firstDispatchAt)
      await stop(first)
      assert.deepEqual(requests, [])
      await prisma.payrollXenditAttempt.update({
        where: { id: original.id },
        data: {
          claimExpiresAt: new Date(Date.now() - 1000),
          ...(scenario === "expired uncertain payout" && {
            firstDispatchAt: new Date(Date.now() - 16 * 60_000),
          }),
        },
      })
      const previousPolls = polls
      const second = start(false)
      if (scenario === "expired uncertain payout") {
        await waitFor(() => polls >= previousPolls + 2)
        assert.equal(second.exitCode, null)
        await stop(second)
        assert.deepEqual(requests, [])
        const detail = await fetch(
          base + "/payroll/disbursements/" + batch.id,
          { headers: admin.headers },
        )
        const data = (await detail.json()) as DisbursementProcessingResponse
        assert.equal(data.processing.status, "PROCESSING")
        assert.equal(
          data.items[0].xenditPayout.attempts[0].requiresProviderInvestigation,
          true,
        )
      } else {
        await waitFor(
          async () =>
            (await prisma.payrollXenditAttempt.count({
              where: { status: "SUCCEEDED" },
            })) === 1,
        )
        await stop(second)
        assert.deepEqual(requests, [original.id])
        assert.equal(evidence.get(original.id)?.body, original.requestPayload)
      }
      assert.equal(await prisma.payrollXenditAttempt.count(), 1)
      return
    }
    const first = start(true)
    await waitFor(() => requests.length === 13)
    const uncertainId = requests[12]!
    const active = await prisma.payrollXenditAttempt.findUniqueOrThrow({
      where: { id: uncertainId },
      include: { payout: true },
    })
    assert.ok(active.claimToken)
    const originalFetch = globalThis.fetch
    t.mock.method(
      globalThis,
      "fetch",
      (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
        assert.notEqual(new URL(String(input)).hostname, "api.xendit.co")
        return originalFetch(input, init)
      },
    )
    const resume =
      "/" + batch.id + "/items/" + active.payout.itemId + "/xendit-test"
    const contenders = await Promise.all([
      call(base, admin.headers, resume, { resume: true }),
      call(base, admin.headers, resume, { resume: true }),
    ])
    assert.deepEqual(
      contenders.map((result) => result.status),
      [409, 409],
    )
    await stop(first)
    const succeeded = await prisma.payrollXenditAttempt.findMany({
      where: { status: "SUCCEEDED" },
    })
    assert.equal(succeeded.length, 12)
    assert.equal(
      await prisma.payrollXenditAttempt.count({
        where: { id: uncertainId, providerId: null },
      }),
      1,
    )
    await prisma.payrollXenditAttempt.update({
      where: { id: uncertainId },
      data: { claimExpiresAt: new Date(Date.now() - 1000) },
    })
    const second = start(false)
    await waitFor(
      async () =>
        (await prisma.payrollXenditAttempt.count({
          where: { providerId: { not: null } },
        })) === 20,
    )
    await stop(second)
    assert.equal(requests.length, 21)
    assert.equal(requests.filter((id) => id === uncertainId).length, 2)
    for (const attempt of succeeded)
      assert.equal(requests.filter((id) => id === attempt.id).length, 1)
    assert.equal(
      await prisma.payrollDisbursementItem.count({
        where: { batchId: batch.id },
      }),
      20,
    )
    assert.equal(await prisma.payrollXenditAttempt.count(), 20)
    const detail = await fetch(base + "/payroll/disbursements/" + batch.id, {
      headers: admin.headers,
    })
    assert.deepEqual(
      ((await detail.json()) as DisbursementProcessingResponse).processing,
      {
        succeeded: 18,
        failed: 1,
        pending: 1,
        status: "PROCESSING",
      },
    )
    const reconciliation = await fetch(
      base + "/payroll/runs/" + source.run.id + "/reconciliation",
      { headers: admin.headers },
    )
    const { amounts } = (await reconciliation.json()) as ReconciliationResponse
    assert.equal(amounts.approved, "361.00")
    assert.equal(amounts.providerConfirmed, "324.90")
    assert.equal(amounts.unresolved, "36.10")
  })
}
