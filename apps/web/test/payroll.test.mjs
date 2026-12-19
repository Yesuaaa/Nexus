import assert from "node:assert/strict"
import { test } from "node:test"
import { formatPayrollMoney } from "../src/features/payroll/model/money.ts"
import { formatPayrollDate } from "../src/features/payroll/model/period-format.ts"
import {
  formatCalculatedTotal,
  groupCalculationIssues,
} from "../src/features/payroll/model/payroll-run-view.ts"

test("Payroll formats exact PHP decimal strings without floating-point rounding", () => {
  assert.equal(formatPayrollMoney("72500.10"), "₱72,500.10")
  assert.equal(formatPayrollMoney("948200"), "₱948,200.00")
  assert.equal(formatPayrollMoney("18.5"), "₱18.50")
  assert.equal(formatPayrollMoney("9999999999.99"), "₱9,999,999,999.99")
  assert.equal(formatPayrollMoney("999999999999.99"), "₱999,999,999,999.99")
  assert.equal(formatPayrollMoney("0.01"), "₱0.01")
  assert.equal(
    formatPayrollMoney("11999999999999.88"),
    "₱11,999,999,999,999.88",
  )
  assert.equal(formatPayrollMoney("72500.105"), "—")
  assert.equal(formatPayrollMoney("1e5"), "—")
})

test("Payroll formats date-only period boundaries without a timezone shift", () => {
  assert.equal(formatPayrollDate("2026-12-01"), "Dec 1, 2026")
  assert.equal(formatPayrollDate("2026-12-31"), "Dec 31, 2026")
})

test("Run totals distinguish unavailable amounts from a calculated zero", () => {
  const totals = { calculatedItemCount: 0, grossTotal: "0.00" }
  assert.equal(formatCalculatedTotal(null, "grossTotal"), "—")
  assert.equal(formatCalculatedTotal(totals, "grossTotal"), "—")
  assert.equal(
    formatCalculatedTotal({ ...totals, calculatedItemCount: 1 }, "grossTotal"),
    "₱0.00",
  )
  assert.equal(
    formatCalculatedTotal(
      { calculatedItemCount: 2, blockedItemCount: 1, grossTotal: "12345.67" },
      "grossTotal",
    ),
    "₱12,345.67",
  )
})

test("Review issues group by code and message while keeping each source", () => {
  const issue = { code: "ALLOCATION", message: "Allocation needs review." }
  const grouped = groupCalculationIssues([
    { ...issue, reference: "allowance-a" },
    { ...issue, reference: "allowance-b" },
    { ...issue, reference: "allowance-a" },
    { ...issue, message: "A different issue.", reference: "allowance-a" },
    { ...issue, code: "OTHER", reference: "allowance-c" },
  ])
  assert.deepEqual(
    grouped.map(({ message, references }) => ({ message, references })),
    [
      { message: issue.message, references: ["allowance-a", "allowance-b"] },
      { message: "A different issue.", references: ["allowance-a"] },
      { message: issue.message, references: ["allowance-c"] },
    ],
  )
})
