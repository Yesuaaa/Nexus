import assert from "node:assert/strict"
import { test } from "node:test"
import { Prisma } from "../../../src/generated/prisma/client.js"
import { evaluateReconciliation } from "../../../src/features/payroll/payroll-reconciliation.service.js"

const obligations = [
  { id: "one", amount: new Prisma.Decimal("0.10") },
  { id: "two", amount: new Prisma.Decimal("0.20") },
  { id: "zero", amount: new Prisma.Decimal("0") },
]

function payout(
  index: number,
  outcome: "SUCCEEDED" | "FAILED" | "PENDING",
  amount = obligations[index]!.amount,
) {
  return {
    id: "payout-" + index,
    payrollItemId: obligations[index]!.id,
    batchId: "batch",
    amount,
    attempt: { id: "attempt-" + index, outcome, createdAt: new Date(0) },
  }
}

test("reconciliation separates simulated confirmations from real payments and preserves precision", () => {
  const payouts = [payout(0, "SUCCEEDED"), payout(1, "SUCCEEDED")]
  const result = evaluateReconciliation(obligations, payouts, "batch")
  assert.equal(result.status, "MATCHED")
  assert.equal(result.amounts.simulatedConfirmed, "0.30")
  assert.equal(result.amounts.realPaid, "0.00")
  assert.equal(result.amounts.unresolved, "0.00")
  assert.deepEqual(
    evaluateReconciliation(obligations, payouts, "batch"),
    result,
  )
})

test("reconciliation distinguishes partial and pending outcomes", () => {
  const pending = evaluateReconciliation(
    obligations,
    [payout(0, "PENDING"), payout(1, "PENDING")],
    "batch",
  )
  assert.equal(pending.status, "PENDING")
  assert.equal(pending.amounts.pending, "0.30")
  assert.equal(pending.amounts.simulatedConfirmed, "0.00")
  const partial = evaluateReconciliation(
    obligations,
    [payout(0, "SUCCEEDED"), payout(1, "PENDING")],
    "batch",
  )
  assert.equal(partial.status, "PARTIALLY_MATCHED")
  assert.equal(partial.amounts.unresolved, "0.20")
})

test("reconciliation classifies amount, missing and unmatched discrepancies", () => {
  const result = evaluateReconciliation(
    obligations,
    [
      payout(0, "SUCCEEDED", new Prisma.Decimal("0.09")),
      { ...payout(1, "SUCCEEDED"), batchId: "wrong-batch" },
    ],
    "batch",
  )
  assert.equal(result.status, "EXCEPTION")
  assert.equal(result.amounts.simulatedConfirmed, "0.09")
  assert.deepEqual(
    result.exceptions.map(({ category }) => category),
    ["UNMATCHED_PAYOUT", "AMOUNT_MISMATCH", "MISSING_PAYOUT_RECORD"],
  )
})

test("provider attempts reconcile once, preserve simulator totals, and surface uncertain and reversed outcomes", () => {
  const amount = new Prisma.Decimal("0.10")
  const providerAttempt = (status: string, id: string, verified = true) => ({
    id,
    status,
    amount,
    currency: "PHP",
    providerId: verified ? `po-${id}` : null,
    providerUpdatedAt: verified ? new Date(1) : null,
    createdAt: new Date(id === "first" ? 1 : 2),
    destination: { employeeId: "employee" },
    requestedBy: "admin",
  })
  const record = (attempts: ReturnType<typeof providerAttempt>[]) => ({
    id: "provider-payout",
    payrollItemId: "one",
    batchId: "batch",
    amount,
    attempt: null,
    employeeId: "employee",
    xenditPayout: {
      id: "anchor",
      status: attempts.at(-1)!.status,
      providerId: attempts.at(-1)!.providerId,
      providerUpdatedAt: attempts.at(-1)!.providerUpdatedAt,
      attempts,
    },
  })
  const one = [{ id: "one", amount }]
  const successful = evaluateReconciliation(
    one,
    [
      record([
        providerAttempt("FAILED", "first"),
        providerAttempt("SUCCEEDED", "second"),
      ]),
    ],
    "batch",
  )
  assert.equal(successful.amounts.providerConfirmed, "0.10")
  assert.equal(successful.amounts.simulatedConfirmed, "0.00")
  assert.equal(successful.amounts.unresolved, "0.00")
  assert.equal(successful.status, "MATCHED")
  assert.deepEqual(
    evaluateReconciliation(
      one,
      [
        record([
          providerAttempt("FAILED", "first"),
          providerAttempt("SUCCEEDED", "second"),
        ]),
      ],
      "batch",
    ),
    successful,
  )
  for (const status of [
    "ACCEPTED",
    "ROUTING",
    "FAILED",
    "SUBMITTING",
    "REVERSED",
  ]) {
    const result = evaluateReconciliation(
      one,
      [record([providerAttempt(status, "first", status !== "SUBMITTING")])],
      "batch",
    )
    assert.equal(result.amounts.providerConfirmed, "0.00", status)
    assert.equal(result.amounts.unresolved, "0.10", status)
    if (status === "REVERSED") assert.equal(result.amounts.reversed, "0.10")
  }
  const duplicate = evaluateReconciliation(
    one,
    [
      record([
        providerAttempt("SUCCEEDED", "first"),
        providerAttempt("SUCCEEDED", "second"),
      ]),
    ],
    "batch",
  )
  assert.equal(duplicate.amounts.providerConfirmed, "0.00")
  assert.ok(
    duplicate.exceptions.some(
      ({ category }) => category === "DUPLICATE_PAYOUT",
    ),
  )
  const settled = evaluateReconciliation(
    [{ id: "one", amount, realPaid: amount }],
    [record([providerAttempt("SUCCEEDED", "first")])],
    "batch",
  )
  assert.equal(settled.amounts.providerConfirmed, "0.00")
  assert.ok(
    settled.exceptions.some(({ category }) => category === "PROVIDER_CONFLICT"),
  )
  const linked = evaluateReconciliation(
    [
      {
        id: "one",
        amount: new Prisma.Decimal(0),
        approvedAmount: amount,
        realPaid: amount,
        verifiedReferences: [{ reference: "po-first", amount }],
      },
    ],
    [record([providerAttempt("SUCCEEDED", "first")])],
    "batch",
  )
  assert.equal(linked.status, "MATCHED")
  assert.equal(linked.amounts.providerConfirmed, "0.10")
  assert.equal(linked.amounts.unresolved, "0.00")
  assert.equal(linked.rows[0]?.amounts.providerApplied, "0.00")
  const linkedReversal = evaluateReconciliation(
    [
      {
        id: "one",
        amount: new Prisma.Decimal(0),
        approvedAmount: amount,
        realPaid: amount,
        verifiedReferences: [{ reference: "po-first", amount }],
      },
    ],
    [record([providerAttempt("REVERSED", "first")])],
    "batch",
  )
  assert.equal(linkedReversal.amounts.realPaid, "0.10")
  assert.equal(linkedReversal.rows[0]?.outstanding, "0.00")
  assert.equal(linkedReversal.amounts.unresolved, "0.10")
  assert.equal(linkedReversal.amounts.reversed, "0.10")
  const legacyRecord = record([providerAttempt("SUCCEEDED", "first")])
  legacyRecord.xenditPayout.attempts = []
  const legacy = evaluateReconciliation(one, [legacyRecord], "batch")
  assert.equal(legacy.amounts.providerConfirmed, "0.00")
  assert.equal(legacy.amounts.unresolved, "0.10")
  assert.equal(legacy.status, "EXCEPTION")
  const disagreement = record([providerAttempt("SUCCEEDED", "first")])
  disagreement.xenditPayout.status = "FAILED"
  const disputed = evaluateReconciliation(one, [disagreement], "batch")
  assert.equal(disputed.amounts.providerConfirmed, "0.00")
  assert.ok(
    disputed.exceptions.some(
      ({ category }) => category === "PROVIDER_CONFLICT",
    ),
  )
  const wrongOwner = record([providerAttempt("SUCCEEDED", "first")])
  wrongOwner.xenditPayout.attempts[0]!.destination.employeeId =
    "another-employee"
  const foreign = evaluateReconciliation(one, [wrongOwner], "batch")
  assert.equal(foreign.amounts.providerConfirmed, "0.00")
  assert.ok(
    foreign.exceptions.some(({ category }) => category === "PROVIDER_CONFLICT"),
  )
  const unknown = evaluateReconciliation(
    one,
    [record([providerAttempt("UNKNOWN", "first")])],
    "batch",
  )
  assert.equal(unknown.amounts.providerConfirmed, "0.00")
  assert.ok(
    unknown.exceptions.some(({ category }) => category === "PROVIDER_CONFLICT"),
  )
  const mixed = {
    ...record([providerAttempt("SUCCEEDED", "first")]),
    attempt: {
      id: "local",
      outcome: "SUCCEEDED" as const,
      createdAt: new Date(0),
    },
  }
  const mixedResult = evaluateReconciliation(one, [mixed], "batch")
  assert.equal(mixedResult.amounts.providerConfirmed, "0.00")
  assert.equal(mixedResult.amounts.simulatedConfirmed, "0.00")
  assert.ok(
    mixedResult.exceptions.some(
      ({ category }) => category === "DUPLICATE_PAYOUT",
    ),
  )
  const short = {
    ...providerAttempt("SUCCEEDED", "first"),
    amount: new Prisma.Decimal("0.09"),
  }
  const mismatch = evaluateReconciliation(one, [record([short])], "batch")
  assert.equal(mismatch.amounts.providerConfirmed, "0.00")
  assert.equal(mismatch.amounts.unresolved, "0.10")
  assert.ok(
    mismatch.exceptions.some(({ category }) => category === "AMOUNT_MISMATCH"),
  )
})
