import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import type { PrismaClient } from "../../src/generated/prisma/client.js"
import { signAccessToken } from "../../src/features/auth/auth.jwt.js"
import { livePayrollDisbursements } from "../../src/features/payroll/payroll-xendit-payout.js"
import {
  actor,
  assertError,
  call,
  itemAction,
  payload,
  seedBatch,
  snapshot,
  sourceRun,
  testDestination,
  upstream,
} from "./pg035-disbursements.js"

export async function verifyRetainedDisbursements(
  prisma: PrismaClient,
  base: string,
) {
  const admin = await actor(prisma, "retained-admin")
  const reader = await actor(prisma, "retained-reader", "SUPERADMIN")
  const source = (
    label: string,
    items?: Parameters<typeof sourceRun>[4],
    approval?: Parameters<typeof sourceRun>[5],
  ) => sourceRun(prisma, admin.user.id, reader.user.id, label, items, approval)
  const seed = async (label: string, items?: Parameters<typeof sourceRun>[4]) =>
    seedBatch(prisma, await source(label, items), admin.user.id, label)
  const send = (suffix = "", body?: unknown) =>
    call(base, admin.headers, suffix, body)
  const errors: unknown[] = []
  async function verify(id: string, assertions: () => Promise<void>) {
    try {
      await assertions()
      console.log("PG-035 additive " + id + " passed")
    } catch (error) {
      errors.push(new Error("PG-035 additive " + id, { cause: error }))
      console.log("PG-035 additive " + id + " failed", error)
    }
  }

  await verify("T003", async () => {
    const seeded = await source("role-matrix")
    const batch = await seedBatch(prisma, seeded, admin.user.id, "role-matrix")
    const item = batch.items[0]!.id
    const dest = itemAction(batch.id, item, "destination")
    const sim = itemAction(batch.id, item, "simulate")
    const staff = await actor(prisma, "retained-staff", "STAFF")
    const user = await actor(prisma, "retained-user", "USER")
    const inactive = await actor(prisma, "retained-inactive")
    const deleted = await actor(prisma, "retained-deleted")
    const expired = await actor(prisma, "retained-store-expired")
    const revoked = await actor(prisma, "retained-revoked")
    await prisma.user.update({
      where: { id: inactive.user.id },
      data: { isActive: false },
    })
    await prisma.user.update({
      where: { id: deleted.user.id },
      data: { accountDeletedAt: new Date() },
    })
    const expiredSession = await prisma.session.findFirstOrThrow({
      where: { userId: expired.user.id },
    })
    await prisma.session.update({
      where: { id: expiredSession.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    })
    await prisma.session.deleteMany({ where: { userId: revoked.user.id } })
    const live = await prisma.session.findFirstOrThrow({
      where: { userId: admin.user.id },
    })
    const jwt = await signAccessToken(
      admin.user.id,
      live.id,
      new Date(Date.now() - 60000),
    )
    const segments = admin.token.split(".")
    segments[2] = (segments[2]![0] === "A" ? "B" : "A") + segments[2]!.slice(1)
    const reads: [string, unknown?][] = [[""], ["/" + batch.id]]
    const writes: [string, unknown][] = [
      ["", { runId: seeded.run.id }],
      ["/" + batch.id + "/validate", {}],
      ["/" + batch.id + "/cancel", {}],
      [dest, { kind: "TEST_BANK" }],
      [sim, payload()],
    ]
    const before = await snapshot(prisma)
    for (const actor of [admin, reader])
      for (const [suffix] of reads) {
        const result = await call(base, actor.headers, suffix)
        assert.deepEqual(
          [result.status, result.cache],
          [200, "private, no-store"],
        )
      }
    for (const [headers, status, json, scope] of [
      [reader.headers, 403, { error: "Insufficient permissions" }, writes],
      [
        staff.headers,
        403,
        { error: "Insufficient permissions" },
        [...reads, ...writes],
      ],
      [
        user.headers,
        403,
        { error: "Insufficient permissions" },
        [...reads, ...writes],
      ],
      [
        {} as Record<string, string>,
        401,
        { error: "Authentication required" },
        [...reads, ...writes],
      ],
      ...[inactive, deleted, expired, revoked].map(
        ({ headers }) =>
          [
            headers,
            401,
            { error: "Invalid or expired session" },
            [...reads, ...writes],
          ] as const,
      ),
      [
        { Authorization: "Bearer " + jwt.token },
        401,
        { error: "Invalid or expired session", code: "ACCESS_TOKEN_EXPIRED" },
        [...reads, ...writes],
      ],
      [
        { Authorization: "Bearer " + segments.join(".") },
        401,
        { error: "Invalid or expired session", code: "INVALID_ACCESS_TOKEN" },
        [...reads, ...writes],
      ],
    ] as const) {
      const observed = []
      for (const [suffix, body] of scope)
        observed.push(await call(base, headers, suffix, body))
      assert.deepEqual(await snapshot(prisma), before)
      for (const result of observed)
        assert.deepEqual([result.status, result.json], [status, json])
    }
  })

  await verify("T016", async () => {
    const draft = await source("unapproved", undefined, "draft")
    const stale = await source("stale-revision", undefined, "stale")
    const empty = await source("empty-revision", [])
    const noEvent = await source("unrecorded-approval", undefined, "no-event")
    const invalid = []
    for (const [label, item] of [
      ["review", { amount: "2.00", status: "REVIEW_REQUIRED" }],
      ["null", { amount: null, status: "REVIEW_REQUIRED" }],
    ] as const)
      invalid.push(await source(label, [item]))
    const constraints = await prisma.$queryRaw<
      { conname: string }[]
    >`SELECT conname FROM pg_constraint WHERE conname IN ('payroll_run_item_amounts_nonnegative','payroll_run_item_currency_php') ORDER BY conname`
    assert.deepEqual(
      constraints.map(({ conname }) => conname),
      ["payroll_run_item_amounts_nonnegative", "payroll_run_item_currency_php"],
    )
    const approved = await source("latest-approved", [
      { amount: "18.05" },
      { amount: "0.00" },
    ])
    const before = await snapshot(prisma)
    const failures = [
      ["?", 400, "Invalid payroll run reference"],
      ["missing-run", 404, "Payroll run not found"],
      [draft.run.id, 409, "Payslips require an approved payroll run"],
      ...[stale, empty, noEvent].map(
        ({ run }) =>
          [
            run.id,
            409,
            "The approved calculation has no employee results",
          ] as const,
      ),
      ...invalid.map(
        ({ run }) =>
          [
            run.id,
            409,
            "The approved snapshot contains invalid payable amounts",
          ] as const,
      ),
    ] as const
    const observed = []
    for (const [runId] of failures) observed.push(await send("", { runId }))
    assert.deepEqual(await snapshot(prisma), before)
    for (const [i, [, status, error]] of failures.entries())
      assertError(observed[i]!, status, error)
    const first = await send("", {
      runId: approved.run.id,
      status: "CANCELLED",
      createdBy: "ignored",
      amount: "9999.99",
    })
    const after = await snapshot(prisma)
    const prepared = after.batches.find(
      ({ calculationId }) => calculationId === approved.revision.id,
    )
    const additions = after.items.filter(
      ({ batchId }) => batchId === prepared?.id,
    )
    assert.equal(first.status, 200)
    assert.deepEqual(
      [prepared?.status, prepared?.createdBy, first.json.id],
      ["DRAFT", admin.user.id, prepared?.id],
    )
    assert.deepEqual(
      additions
        .map(({ payrollItemId, amount }) => [payrollItemId, amount.toFixed(2)])
        .sort(),
      approved.items
        .map(({ id, netAmount }) => [id, netAmount!.toFixed(2)])
        .sort(),
    )
    assert.deepEqual(upstream(after), upstream(before))
    assert.deepEqual(
      after.audit
        .filter(({ subjectId }) => subjectId === approved.run.id)
        .map(({ actorAccountId, changes }) => [actorAccountId, changes]),
      [
        [
          admin.user.id,
          {
            activity: "DISBURSEMENT_PREPARED",
            calculationId: approved.revision.id,
            batchId: prepared?.id,
          },
        ],
      ],
    )
    const repeated = await send("", { runId: approved.run.id })
    assert.deepEqual(await snapshot(prisma), after)
    assert.deepEqual([repeated.status, repeated.json.id], [200, first.json.id])
  })

  await verify("T018", async () => {
    const batch = await seed("transition")
    const item = batch.items[0]!
    await testDestination(prisma, item.id, admin.user.id)
    await prisma.payrollTransferAttempt.create({
      data: {
        itemId: item.id,
        createdBy: admin.user.id,
        outcome: "PENDING",
        idempotencyKey: randomUUID(),
      },
    })
    const before = await snapshot(prisma)
    const result = []
    for (const suffix of [
      "/validate",
      "/validate",
      "/cancel",
      "/cancel",
      "/validate",
    ])
      result.push(await send("/" + batch.id + suffix, {}))
    const missing = await send("/missing-batch/cancel", {})
    const after = await snapshot(prisma)
    assert.deepEqual(
      result
        .slice(0, 4)
        .map(({ status, json }) => [status, json.id, json.status]),
      [
        [200, batch.id, "BLOCKED"],
        [200, batch.id, "BLOCKED"],
        [200, batch.id, "CANCELLED"],
        [200, batch.id, "CANCELLED"],
      ],
    )
    assertError(result[4]!, 409, "The batch was cancelled")
    assertError(missing, 404, "Disbursement batch not found")
    assert.equal(
      after.batches.find(({ id }) => id === batch.id)?.status,
      "CANCELLED",
    )
    assert.deepEqual(
      { ...after, batches: before.batches, audit: before.audit },
      before,
    )
    assert.deepEqual(
      after.batches.filter(({ id }) => id !== batch.id),
      before.batches.filter(({ id }) => id !== batch.id),
    )
    const changes = after.audit.filter(
      ({ id }) => !before.audit.some((entry) => entry.id === id),
    )
    assert.deepEqual(
      changes
        .map(({ actorAccountId, changes }) => [actorAccountId, changes])
        .sort(),
      [
        [
          admin.user.id,
          {
            activity: "DISBURSEMENT_VALIDATED",
            calculationId: batch.calculationId,
            batchId: batch.id,
          },
        ],
        [
          admin.user.id,
          {
            activity: "DISBURSEMENT_CANCELLED",
            calculationId: batch.calculationId,
            batchId: batch.id,
          },
        ],
      ].sort(),
    )
  })

  await verify("T019", async () => {
    const node = process.env.NODE_ENV
    const flag = process.env.PAYROLL_LOCAL_SIMULATOR
    try {
      const batch = await seed("flags")
      const item = batch.items[0]!.id
      const dest = itemAction(batch.id, item, "destination")
      const sim = itemAction(batch.id, item, "simulate")
      const key = randomUUID()
      const before = await snapshot(prisma)
      assert.equal(livePayrollDisbursements.enabled, false)
      for (const [mode, value] of [
        ["development", "false"],
        ["test", "true"],
        ["production", "true"],
        ["development", undefined],
      ] as const) {
        process.env.NODE_ENV = mode
        if (value === undefined) delete process.env.PAYROLL_LOCAL_SIMULATOR
        else process.env.PAYROLL_LOCAL_SIMULATOR = value
        const results = [
          await send(dest, { kind: "TEST_BANK" }),
          await send(sim, payload("FAILED", key)),
        ]
        const detail = await send("/" + batch.id)
        assert.deepEqual(await snapshot(prisma), before)
        assert.equal(detail.json.simulatorEnabled, false)
        for (const result of results)
          assertError(result, 403, "Local payroll simulation is disabled")
      }
      process.env.NODE_ENV = "development"
      process.env.PAYROLL_LOCAL_SIMULATOR = "true"
      const configured = await send(dest, { kind: "TEST_BANK" })
      const simulated = await send(sim, payload("FAILED", key))
      const after = await snapshot(prisma)
      assert.deepEqual(
        [
          configured.status,
          simulated.status,
          simulated.json.proposedAmount,
          simulated.json.simulatorEnabled,
        ],
        [200, 200, "0.00", true],
      )
      assert.equal(
        (simulated.json.provider as { enabled: boolean }).enabled,
        false,
      )
      assert.deepEqual(upstream(after), upstream(before))
      assert.equal(after.attempts.length, before.attempts.length + 1)
    } finally {
      if (node === undefined) delete process.env.NODE_ENV
      else process.env.NODE_ENV = node
      if (flag === undefined) delete process.env.PAYROLL_LOCAL_SIMULATOR
      else process.env.PAYROLL_LOCAL_SIMULATOR = flag
    }
  })

  await verify("T026", async () => {
    const original = await source("downstream", [
      { amount: "0.10" },
      { amount: "0.20" },
      { amount: "0.30" },
    ])
    const batch = await seedBatch(prisma, original, admin.user.id, "downstream")
    for (const [index, outcome] of [
      "SUCCEEDED",
      "FAILED",
      "PENDING",
    ].entries()) {
      const itemId = batch.items[index]!.id
      await testDestination(prisma, itemId, admin.user.id)
      await prisma.payrollTransferAttempt.create({
        data: {
          itemId,
          outcome: outcome as "FAILED" | "SUCCEEDED" | "PENDING",
          createdBy: admin.user.id,
          idempotencyKey: randomUUID(),
        },
      })
    }
    const before = await snapshot(prisma)
    const response = await fetch(
      base + "/payroll/runs/" + original.run.id + "/reconciliation",
      { headers: reader.headers, signal: AbortSignal.timeout(15000) },
    )
    const body = (await response.json()) as { amounts: Record<string, string> }
    assert.deepEqual(await snapshot(prisma), before)
    assert.equal(response.status, 200)
    assert.deepEqual(
      [
        body.amounts.approved,
        body.amounts.simulatedConfirmed,
        body.amounts.failed,
        body.amounts.pending,
        body.amounts.realPaid,
      ],
      ["0.60", "0.10", "0.20", "0.30", "0.00"],
    )
  })
  if (errors.length)
    throw new AggregateError(
      errors,
      "PG-035 failures in retained API assertions",
    )
}
