import assert from "node:assert/strict"
import { test } from "node:test"
import { Prisma } from "../../../src/generated/prisma/client.js"
import {
  evaluateReconciliation,
  startsReviewCycle,
} from "../../../src/features/payroll/payroll-reconciliation.service.js"

test("PG-037-F002-A009-T009 distinguishes zero, missing, failed and excess payout amounts", () => {
  const decimal = (value: string) => new Prisma.Decimal(value)
  const obligations = [
    { id: "zero", amount: decimal("0") },
    { id: "missing", amount: decimal("0.10") },
    { id: "failed", amount: decimal("0.20") },
    { id: "excess", amount: decimal("0.30") },
  ]
  const result = evaluateReconciliation(
    obligations,
    [
      {
        id: "failed-payout",
        payrollItemId: "failed",
        batchId: "batch",
        amount: decimal("0.20"),
        attempt: {
          id: "failed-attempt",
          outcome: "FAILED",
          createdAt: new Date(0),
        },
      },
      {
        id: "excess-payout",
        payrollItemId: "excess",
        batchId: "batch",
        amount: decimal("0.40"),
        attempt: {
          id: "excess-attempt",
          outcome: "SUCCEEDED",
          createdAt: new Date(0),
        },
      },
    ],
    "batch",
  )
  assert.deepEqual(
    result.rows.map(({ status, amounts }) => [status, amounts.unresolved]),
    [
      ["MATCHED", "0.00"],
      ["EXCEPTION", "0.10"],
      ["EXCEPTION", "0.20"],
      ["EXCEPTION", "0.00"],
    ],
  )
  assert.deepEqual(
    result.exceptions.map(({ category, subjectId, observed }) => [
      category,
      subjectId,
      observed,
    ]),
    [
      ["MISSING_PAYOUT_RECORD", "missing", null],
      ["FAILED_PAYOUT", "failed", "0.20"],
      ["AMOUNT_MISMATCH", "excess", "0.40"],
    ],
  )
  assert.equal(result.amounts.realPaid, "0.00")
  const unprepared = evaluateReconciliation(obligations, [], undefined)
  assert.equal(unprepared.status, "NOT_STARTED")
  assert.equal(unprepared.rows[1]?.status, "NOT_STARTED")
  assert.deepEqual(unprepared.exceptions, [])
})

test("PG-037-F002-A010-T010 restarts review only at the approved recurrence boundaries", () => {
  const evidence = {
    category: "UNMATCHED_PAYOUT",
    subjectId: "item",
    payrollItemId: "item",
    payoutId: "payout",
    batchId: "batch",
    attemptId: "attempt",
    expected: null,
    observed: "0.10",
  }
  const changes = [
    { ...evidence, attemptId: "next-attempt" },
    { ...evidence, observed: "0.20" },
  ]
  for (const status of ["OPEN", "UNDER_REVIEW", "RESOLVED", "DISMISSED"]) {
    assert.equal(
      startsReviewCycle(
        { observed: false, status, lastEvidence: evidence },
        evidence,
      ),
      true,
      status,
    )
    assert.equal(
      startsReviewCycle(
        { observed: true, status, lastEvidence: evidence },
        evidence,
      ),
      false,
      status,
    )
    for (const change of changes) {
      assert.equal(
        startsReviewCycle(
          { observed: true, status, lastEvidence: evidence },
          change,
        ),
        status === "RESOLVED" || status === "DISMISSED",
        status,
      )
    }
  }
})
