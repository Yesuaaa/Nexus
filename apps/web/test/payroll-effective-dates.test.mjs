import assert from "node:assert/strict"
import { test } from "node:test"
import { earliestEffectiveDate } from "../src/features/payroll/model/effective-dates.ts"
import { formatPayrollTimestampDate } from "../src/features/payroll/model/period-format.ts"

const today = "2026-12-10"

test("a first pay version can go back to the employee's start date", () => {
  const first = (firstFrom) =>
    earliestEffectiveDate({ latestStart: undefined, today, firstFrom })
  assert.equal(first("2025-03-17"), "2025-03-17")
  assert.equal(first("2027-01-05"), today)
  assert.equal(first(null), today)
})

test("a later version starts after the latest one and never in the past", () => {
  const next = (latestStart) =>
    earliestEffectiveDate({ latestStart, today, firstFrom: "2025-03-17" })
  assert.equal(next("2026-01-01"), today)
  assert.equal(next(today), "2026-12-11")
  assert.equal(next("2026-12-31"), "2027-01-01")
})

test("saved timestamps show their Manila calendar date", () => {
  // 6:00 AM on Dec 10 in Manila is still Dec 9 in UTC.
  assert.equal(
    formatPayrollTimestampDate("2026-12-09T22:00:00.000Z"),
    "Dec 10, 2026",
  )
  assert.equal(formatPayrollTimestampDate(undefined), "—")
})
