import assert from "node:assert/strict"
import { test } from "node:test"
import { registerHooks } from "node:module"

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/lib/format") {
      return nextResolve(
        new URL("../src/lib/format.ts", import.meta.url).href,
        context,
      )
    }
    return nextResolve(specifier, context)
  },
})
const { money, payrollPeriodLabel, timestamp } =
  await import("../src/features/payroll/model/payroll-documents.ts")
hooks.deregister()

test("PG-045-T002 formats stored payroll decimals and Manila date labels", () => {
  const slip = { currency: "PHP" }
  for (const [amount, formatted] of [
    ["0.00", "₱0.00"],
    ["123.45", "₱123.45"],
    ["999999.99", "₱999,999.99"],
    ["1040.00", "₱1,040.00"],
    ["-1040.00", "−₱1,040.00"],
  ]) {
    assert.equal(money(slip, amount), formatted)
  }
  assert.equal(money({ currency: "USD" }, "1040.00"), "USD 1040.00")
  assert.equal(payrollPeriodLabel("2026-11"), "November 2026")
  assert.equal(payrollPeriodLabel("1–15 November 2026"), "1–15 November 2026")
  assert.equal(timestamp("2026-11-30T18:05:00Z"), "Dec 1, 2026, 2:05 AM")
})
