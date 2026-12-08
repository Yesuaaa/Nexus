import assert from "node:assert/strict"
import { test } from "node:test"
import { weekValue } from "../../../src/features/workload/workload.schema.js"

test("PG-063 T004 validates a canonical UTC Monday", async (t) => {
  for (const [id, week] of [
    ["V043", "2026-11-02"],
    ["V044", "2026-12-28"],
  ] as const) {
    await t.test(`${id} A012`, () => assert.equal(weekValue(week), week))
  }

  const rejected: [string, unknown, string][] = [
    ["V045", "2026-11-03", "Week must start on Monday"],
    ["V046", "2026-02-30", "Week must start on Monday"],
    ["V047", "2026-11-2", "Choose a valid week"],
    ["V048", undefined, "Choose a valid week"],
    ["V049", ["2026-11-02", "2026-11-02"], "Choose a valid week"],
  ]
  for (const [id, value, message] of rejected) {
    await t.test(`${id} A013`, () =>
      assert.throws(() => weekValue(value), { status: 400, message }),
    )
  }
})
