import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import type { TestContext } from "node:test"
import type { PrismaClient } from "../../src/generated/prisma/client.js"
import {
  account,
  domainState,
  error,
  json,
  request,
  seedRun,
} from "./pg036-payroll-documents.js"

export async function verifyPg037Retained(
  t: TestContext,
  prisma: PrismaClient,
  base: string,
) {
  const owner = await account(prisma, "recon-retained-owner")
  const reviewer = await account(prisma, "recon-retained-reviewer")
  const reader = await account(prisma, "recon-retained-reader", "SUPERADMIN")
  const staff = await account(prisma, "recon-retained-staff", "STAFF")
  const user = await account(prisma, "recon-retained-user", "USER")
  const revoked = await account(prisma, "recon-retained-revoked")
  const expired = await account(prisma, "recon-retained-expired")
  await prisma.session.deleteMany({ where: { userId: revoked.user.id } })
  await prisma.session.updateMany({
    where: { userId: expired.user.id },
    data: { expiresAt: new Date(0) },
  })
  const run = await seedRun(
    prisma,
    owner.user.id,
    reviewer.user.id,
    "reconciliation-retained",
    undefined,
    "approved",
    false,
    2188,
  )
  const sibling = await seedRun(
    prisma,
    owner.user.id,
    reviewer.user.id,
    "reconciliation-sibling",
    undefined,
    "approved",
    false,
    2188,
  )
  const batch = await prisma.payrollDisbursementBatch.create({
    data: { calculationId: run.calculation.id, createdBy: owner.user.id },
  })
  const subjectId = run.items[0]!.id
  const category = "MISSING_PAYOUT_RECORD"
  const where = { calculationId: run.calculation.id, category, subjectId }
  const path = "/payroll/runs/" + run.run.id + "/reconciliation"
  const history =
    path + "/exceptions/" + category + "/" + subjectId + "/decisions"
  const observe = () => request(base, reviewer, path + "/observations", "POST")
  const decision = (
    action: string,
    version: number,
    fields: Record<string, unknown> = {},
  ) => ({
    action,
    version,
    subjectId,
    category,
    requestId: randomUUID(),
    reason: "Synthetic review reason",
    ...fields,
  })
  const submit = (body: Record<string, unknown>, actor = reviewer) =>
    request(base, actor, path + "/decisions", "POST", body)
  const current = () =>
    prisma.payrollReconciliationException.findUniqueOrThrow({
      where: { calculationId_category_subjectId: where },
    })
  const state = async () => ({
    domain: await domainState(prisma),
    evidence: await prisma.payrollReconciliationException.findMany({ where }),
    decisions: await prisma.payrollReconciliationDecision.findMany({
      where,
      orderBy: { version: "asc" },
    }),
  })
  assert.deepEqual(await json(await observe()), { observed: 1 })
  const failures: Error[] = []
  async function verify(id: string, operation: () => Promise<void>) {
    try {
      await operation()
      t.diagnostic("PG037 additive " + id + " passed")
    } catch (cause) {
      failures.push(new Error(id, { cause }))
      t.diagnostic("PG037 additive " + id + " failed")
    }
  }
  await verify("PG-037-F003-A011-T011", async () => {
    const approvedObservation = await observe()
    assert.equal(approvedObservation.headers.get("cache-control"), "no-store")
    assert.deepEqual(await json(approvedObservation), { observed: 1 })
    for (const action of ["START_REVIEW", "RETURN_TO_QUEUE"]) {
      const allowed = await submit(decision(action, (await current()).version))
      assert.equal(allowed.headers.get("cache-control"), "no-store")
      const body = await json<{ id: string }>(allowed)
      const saved =
        await prisma.payrollReconciliationDecision.findUniqueOrThrow({
          where: { id: body.id },
        })
      assert.equal(saved.actorId, reviewer.user.id)
    }
    const before = await state()
    for (const actor of [reviewer, reader]) {
      for (const endpoint of [path, history]) {
        const response = await request(base, actor, endpoint)
        assert.equal(response.headers.get("cache-control"), "no-store")
        await json(response)
      }
    }
    for (const actor of [staff, user, revoked, expired, undefined]) {
      const sessionAccepted = actor === staff || actor === user
      const status = sessionAccepted ? 403 : 401
      const message = sessionAccepted
        ? "Insufficient permissions"
        : actor
          ? "Invalid or expired session"
          : "Authentication required"
      for (const endpoint of [path, history])
        await error(await request(base, actor, endpoint), status, message)
      for (const endpoint of [path + "/observations", path + "/decisions"])
        await error(
          await request(
            base,
            actor,
            endpoint,
            "POST",
            decision("START_REVIEW", 0),
          ),
          status,
          message,
        )
    }
    for (const endpoint of [path + "/observations", path + "/decisions"])
      await error(
        await request(
          base,
          reader,
          endpoint,
          "POST",
          decision("START_REVIEW", 0),
        ),
        403,
        "Insufficient permissions",
      )
    assert.deepEqual(await state(), before)
  })
  await verify("PG-037-F004-A015-T015", async () => {
    const before = await state()
    const original = await current()
    assert.deepEqual(await json(await observe()), { observed: 1 })
    const repeated = await current()
    assert.equal(repeated.version, original.version)
    assert.deepEqual(repeated.firstEvidence, original.firstEvidence)
    assert.equal(
      repeated.firstDetectedAt.getTime(),
      original.firstDetectedAt.getTime(),
    )
    assert.ok(repeated.lastObservedAt >= original.lastObservedAt)
    const after = await state()
    assert.equal(after.domain.audit.length, before.domain.audit.length + 1)
    const audit = after.domain.audit.find(
      (row) => !before.domain.audit.some((prior) => prior.id === row.id),
    )!
    assert.equal(audit.actorAccountId, reviewer.user.id)
    assert.deepEqual(after.domain.upstream, before.domain.upstream)

    const lifecycle = await seedRun(
      prisma,
      owner.user.id,
      reviewer.user.id,
      "reconciliation-observation-lifecycle",
    )
    const lifecycleBatch = await prisma.payrollDisbursementBatch.create({
      data: {
        calculationId: lifecycle.calculation.id,
        createdBy: owner.user.id,
      },
    })
    const lifecyclePayout = await prisma.payrollDisbursementItem.create({
      data: {
        batchId: lifecycleBatch.id,
        payrollItemId: lifecycle.items[0]!.id,
        amount: "0.10",
        attempt: {
          create: {
            idempotencyKey: randomUUID(),
            outcome: "FAILED",
            createdBy: owner.user.id,
          },
        },
      },
    })
    const lifecyclePath =
      "/payroll/runs/" + lifecycle.run.id + "/reconciliation"
    const identity = {
      calculationId: lifecycle.calculation.id,
      category: "FAILED_PAYOUT",
      subjectId: lifecycle.items[0]!.id,
    }
    const persisted = () =>
      prisma.payrollReconciliationException.findUniqueOrThrow({
        where: { calculationId_category_subjectId: identity },
      })
    const record = async (count: number) => {
      const beforeCommand = await domainState(prisma)
      assert.deepEqual(
        await json(
          await request(
            base,
            reviewer,
            lifecyclePath + "/observations",
            "POST",
          ),
        ),
        { observed: count },
      )
      const afterCommand = await domainState(prisma)
      assert.deepEqual(afterCommand.upstream, beforeCommand.upstream)
      const newAudit = afterCommand.audit.filter(
        (entry) => !beforeCommand.audit.some((old) => entry.id === old.id),
      )
      assert.equal(newAudit.length, 1)
      assert.equal(newAudit[0]?.actorAccountId, reviewer.user.id)
      assert.deepEqual(newAudit[0]?.changes, {
        activity: "RECONCILIATION_OBSERVED",
        calculationId: lifecycle.calculation.id,
      })
      return persisted()
    }
    const detected = await record(1)
    assert.deepEqual(detected.firstEvidence, detected.lastEvidence)
    const finalize = async (version: number) => {
      await json(
        await request(base, reviewer, lifecyclePath + "/decisions", "POST", {
          subjectId: identity.subjectId,
          category: identity.category,
          version,
          requestId: randomUUID(),
          action: "RESOLVE",
          classification: "INVESTIGATION_CONCLUDED",
          reason: "Synthetic observation complete",
        }),
      )
    }
    await finalize(0)
    await prisma.payrollTransferAttempt.update({
      where: { itemId: lifecyclePayout.id },
      data: { outcome: "SUCCEEDED" },
    })
    const disappeared = await record(0)
    assert.deepEqual(
      [disappeared.observed, disappeared.status, disappeared.version],
      [false, "RESOLVED", 2],
    )
    await prisma.payrollTransferAttempt.update({
      where: { itemId: lifecyclePayout.id },
      data: { outcome: "FAILED" },
    })
    const recurred = await record(1)
    assert.deepEqual(
      [recurred.observed, recurred.status, recurred.version],
      [true, "OPEN", 3],
    )
    await finalize(3)
    await prisma.payrollDisbursementItem.update({
      where: { id: lifecyclePayout.id },
      data: { amount: "0.20" },
    })
    const changed = await record(1)
    assert.deepEqual(
      [changed.observed, changed.status, changed.version],
      [true, "OPEN", 5],
    )
    assert.deepEqual(changed.firstEvidence, detected.firstEvidence)
    assert.deepEqual(changed.lastEvidence, {
      ...(detected.firstEvidence as Record<string, unknown>),
      observed: "0.20",
    })
    assert.deepEqual(changed.firstDetectedAt, detected.firstDetectedAt)
    assert.ok(changed.lastObservedAt >= recurred.lastObservedAt)
  })
  await verify("PG-037-F004-A016-T016", async () => {
    const version = (await current()).version
    const before = await state()
    const invalid = [
      [
        { reason: " aaaa " },
        "Provide a valid decision and a reason between 5 and 500 characters",
      ],
      [
        { reason: "a".repeat(501) },
        "Provide a valid decision and a reason between 5 and 500 characters",
      ],
      [
        { reason: "bad\u007fcontrol" },
        "Provide a valid decision and a reason between 5 and 500 characters",
      ],
      [
        { requestId: "wrong" },
        "Provide a valid decision and a reason between 5 and 500 characters",
      ],
      [
        { version: "0" },
        "Provide a valid decision and a reason between 5 and 500 characters",
      ],
      [
        { version: 0.5 },
        "Provide a valid decision and a reason between 5 and 500 characters",
      ],
      [
        { classification: "EXPECTED_CONDITION" },
        "Choose a valid decision classification",
      ],
      [
        { assessment: "AMOUNT_REVIEW" },
        "Choose a valid corrective action assessment",
      ],
    ] as const
    for (const [fields, message] of invalid)
      await error(
        await submit(decision("START_REVIEW", version, fields)),
        400,
        message,
      )
    for (const body of [
      "[]",
      JSON.stringify({
        ...decision("START_REVIEW", version),
        reason: ["synthetic reason"],
      }),
    ]) {
      const response = await fetch(base + path + "/decisions", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + reviewer.token,
          "Content-Type": "application/json",
        },
        body,
        signal: AbortSignal.timeout(15000),
      })
      await error(
        response,
        400,
        body === "[]"
          ? "Invalid exception decision"
          : "Provide a valid decision and a reason between 5 and 500 characters",
      )
    }
    assert.deepEqual(await state(), before)
  })
  await verify("PG-037-F004-A017-T017", async () => {
    const firstVersion = (await current()).version
    const before = await state()
    await error(
      await submit(
        decision("ASSESS", firstVersion, { assessment: "AMOUNT_REVIEW" }),
      ),
      409,
      "This decision is not available in the current review state",
    )
    await error(
      await submit(
        decision("START_REVIEW", firstVersion, {
          subjectId: sibling.items[0]!.id,
        }),
      ),
      404,
      "Record observations before reviewing this exception",
    )
    assert.deepEqual(await state(), before)
    const operations = [
      [
        "START_REVIEW",
        "UNDER_REVIEW",
        { reason: "  ab\tcd  ", actorId: owner.user.id },
      ],
      [
        "ASSESS",
        "UNDER_REVIEW",
        { reason: "r".repeat(500), assessment: "AMOUNT_REVIEW" },
      ],
      ["RETURN_TO_QUEUE", "OPEN", {}],
    ] as const
    for (const [i, [action, expected, fields]] of operations.entries()) {
      const accepted = await json<{ id: string }>(
        await submit(decision(action, firstVersion + i, fields)),
      )
      const saved =
        await prisma.payrollReconciliationDecision.findUniqueOrThrow({
          where: { id: accepted.id },
        })
      assert.equal(saved.actorId, reviewer.user.id)
      assert.equal(saved.next, expected)
      assert.equal(saved.version, firstVersion + i + 1)
      if (i === 0) assert.equal(saved.reason, "ab\tcd")
      if (i === 1) assert.equal(saved.reason, "r".repeat(500))
    }
    await error(
      await submit(decision("START_REVIEW", firstVersion)),
      409,
      "This exception changed. Reload the evidence before deciding.",
    )
    assert.deepEqual((await state()).domain.upstream, before.domain.upstream)
    const newline = await json<{ id: string }>(
      await submit(
        decision("START_REVIEW", firstVersion + 3, { reason: "  ab\ncd  " }),
      ),
    )
    const savedNewline =
      await prisma.payrollReconciliationDecision.findUniqueOrThrow({
        where: { id: newline.id },
      })
    assert.equal(savedNewline.reason, "ab\ncd")
    const returned = await submit(decision("RETURN_TO_QUEUE", firstVersion + 4))
    assert.equal(returned.status, 200)
    const changedPayout = await prisma.payrollDisbursementItem.create({
      data: { batchId: batch.id, payrollItemId: subjectId, amount: "0.10" },
    })
    const changedVersion = (await current()).version
    const changedState = await state()
    const staleEvidence = await submit(decision("START_REVIEW", changedVersion))
    assert.deepEqual(await state(), changedState)
    await error(
      staleEvidence,
      409,
      "The payout evidence changed. Record observations and reload before deciding.",
    )
    await prisma.payrollDisbursementItem.delete({
      where: { id: changedPayout.id },
    })
    const terminalActions = [
      ["DISMISS", "DISMISSED", { classification: "EXPECTED_CONDITION" }],
      ["REOPEN", "UNDER_REVIEW", {}],
      ["RETURN_TO_QUEUE", "OPEN", {}],
    ] as const
    for (const [index, [action, next, fields]] of terminalActions.entries()) {
      const result = await json<{ id: string }>(
        await submit(decision(action, changedVersion + index, fields)),
      )
      const persisted =
        await prisma.payrollReconciliationDecision.findUniqueOrThrow({
          where: { id: result.id },
        })
      assert.deepEqual(
        [persisted.next, persisted.version, persisted.actorId],
        [next, changedVersion + index + 1, reviewer.user.id],
      )
    }
    const settled = await state()
    assert.deepEqual(settled.domain.upstream, before.domain.upstream)
    const newDecisions = settled.decisions.filter(
      (entry) => !before.decisions.some((old) => entry.id === old.id),
    )
    const newAudits = settled.domain.audit.filter(
      (entry) => !before.domain.audit.some((old) => entry.id === old.id),
    )
    assert.equal(newAudits.length, newDecisions.length)
    for (const entry of newDecisions) {
      assert.equal(entry.actorId, reviewer.user.id)
      const matching = newAudits.filter(
        ({ changes }) =>
          changes &&
          typeof changes === "object" &&
          Reflect.get(changes, "decisionId") === entry.id,
      )
      assert.equal(matching.length, 1)
      assert.equal(matching[0]?.actorAccountId, reviewer.user.id)
      assert.deepEqual(matching[0]?.changes, {
        activity: "RECONCILIATION_DECIDED",
        calculationId: where.calculationId,
        decisionId: entry.id,
      })
    }
  })
  await verify("PG-037-F004-A019-T019", async () => {
    const version = (await current()).version
    const input = decision("START_REVIEW", version)
    const accepted = await json(await submit(input))
    const saved = await state()
    assert.deepEqual(
      await json(
        await submit({ ...input, reason: "  " + input.reason + "  " }),
      ),
      accepted,
    )
    const message = "This decision request ID was already used"
    await error(await submit(input, owner), 409, message)
    for (const fields of [
      { version: version + 1 },
      { action: "RETURN_TO_QUEUE" },
      { reason: "Different valid reason" },
    ])
      await error(await submit({ ...input, ...fields }), 409, message)
    assert.deepEqual(await state(), saved)
    const withAssessment = decision("ASSESS", version + 1, {
      assessment: "AMOUNT_REVIEW",
    })
    await json(await submit(withAssessment))
    const assessed = await state()
    await error(
      await submit({ ...withAssessment, assessment: "PROVIDER_INVESTIGATION" }),
      409,
      message,
    )
    assert.deepEqual(await state(), assessed)
    const finalization = decision("RESOLVE", version + 2, {
      classification: "INVESTIGATION_CONCLUDED",
    })
    await json(await submit(finalization))
    const resolved = await state()
    await error(
      await submit({
        ...finalization,
        classification: "FURTHER_ACTION_REQUIRED",
      }),
      409,
      message,
    )
    assert.deepEqual(await state(), resolved)
    const siblingBatch = await prisma.payrollDisbursementBatch.create({
      data: { calculationId: sibling.calculation.id, createdBy: owner.user.id },
    })
    const siblingRoute = "/payroll/runs/" + sibling.run.id + "/reconciliation"
    assert.deepEqual(
      await json(
        await request(base, reviewer, siblingRoute + "/observations", "POST"),
      ),
      { observed: 1 },
    )
    const siblingSubject = sibling.items[0]!.id
    const independent = await json<{ id: string }>(
      await request(base, reviewer, siblingRoute + "/decisions", "POST", {
        ...input,
        version: 0,
        subjectId: siblingSubject,
      }),
    )
    assert.notDeepEqual(independent, accepted)
    const persisted =
      await prisma.payrollReconciliationDecision.findUniqueOrThrow({
        where: { id: independent.id },
      })
    assert.equal(persisted.calculationId, sibling.calculation.id)
    assert.equal(persisted.subjectId, siblingSubject)
    assert.equal(persisted.requestId, input.requestId)
    assert.equal(
      persisted.evidence &&
        typeof persisted.evidence === "object" &&
        Reflect.get(persisted.evidence, "batchId"),
      siblingBatch.id,
    )
  })
  await verify("PG-037-F003-A014-T014", async () => {
    const before = await state()
    const result = await json<{ decisions: Record<string, unknown>[] }>(
      await request(base, reader, history),
    )
    assert.deepEqual(
      result.decisions.map((row) => row.id),
      before.decisions.map((row) => row.id),
    )
    for (const row of result.decisions) {
      const expected = before.decisions.find(
        (decision) => decision.id === row.id,
      )!
      assert.deepEqual(
        Object.keys(row).sort(),
        [
          "action",
          "actorId",
          "actorName",
          "assessment",
          "attemptId",
          "batchId",
          "classification",
          "createdAt",
          "id",
          "next",
          "payoutId",
          "previous",
          "reason",
        ].sort(),
      )
      assert.equal(row.actorId, reviewer.user.id)
      assert.equal(row.actorName, reviewer.user.fullName)
      assert.equal(row.batchId, batch.id)
      assert.equal(row.payoutId, null)
      assert.equal(row.attemptId, null)
      assert.equal(row.reason, expected.reason)
    }
    const foreign =
      "/payroll/runs/" +
      sibling.run.id +
      "/reconciliation/exceptions/" +
      category +
      "/" +
      subjectId +
      "/decisions"
    await error(
      await request(base, reader, foreign),
      404,
      "Recorded exception not found",
    )
    await error(
      await request(base, reader, history.replace(category, "UNKNOWN")),
      400,
      "Invalid exception reference",
    )
    await error(
      await request(base, reader, history.replace(subjectId, "x".repeat(201))),
      400,
      "Invalid exception reference",
    )
    assert.deepEqual(await state(), before)
    // The actor identifier is stored on the decision independently of the account.
    // Seed a historical identifier with no account to verify the DTO's null branch.
    const anchor = before.decisions.at(-1)!
    const { evidence } = anchor
    assert.ok(
      evidence && typeof evidence === "object" && !Array.isArray(evidence),
    )
    const absentActor = await prisma.payrollReconciliationDecision.create({
      data: {
        ...anchor,
        id: "pg037-missing-actor-decision",
        evidence,
        requestId: randomUUID(),
        version: anchor.version + 1,
        actorId: "pg037-missing-account",
      },
    })
    const seeded = await state()
    const missing = await json<{
      decisions: { id: string; actorId: string; actorName: string | null }[]
    }>(await request(base, reader, history))
    assert.deepEqual(
      missing.decisions.map(({ id }) => id),
      [...before.decisions.map(({ id }) => id), absentActor.id],
    )
    assert.equal(missing.decisions.at(-1)?.actorId, absentActor.actorId)
    assert.equal(missing.decisions.at(-1)?.actorName, null)
    assert.deepEqual(await state(), seeded)
  })
  if (failures.length)
    throw new AggregateError(failures, "PG-037 retained assertions")
}
