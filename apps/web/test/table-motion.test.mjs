import assert from "node:assert/strict"
import test from "node:test"
import { isTablePageChange } from "../src/components/ui/table-motion.ts"

test("pagination crossfades only when the list controls stay the same", () => {
  const key = (view, page) => JSON.stringify([view, page])
  const view = { search: "", department: "", sort: "name" }
  const current = key(view, 3)

  assert.equal(isTablePageChange(current, key(view, 4)), true)
  assert.equal(
    isTablePageChange(current, key({ ...view, department: "hr" }, 1)),
    false,
  )
  assert.equal(
    isTablePageChange(current, key({ ...view, search: "sam" }, 1)),
    false,
  )
  assert.equal(
    isTablePageChange(current, key({ ...view, sort: "email" }, 3)),
    false,
  )
  assert.equal(isTablePageChange(current, key(view, 3)), false)
  assert.equal(isTablePageChange("", key(view, 3)), false)
})
