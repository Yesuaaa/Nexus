import assert from "node:assert/strict"
import test from "node:test"
import { changedFields, rebaseDraft } from "../src/lib/form-changes.ts"

const opened = {
  phone: "09123456789",
  position: "Designer",
  departmentId: "design",
  teamId: "brand",
}

test("only edited fields count as changed", () => {
  assert.deepEqual(changedFields(opened, opened), [])
  assert.deepEqual(changedFields({ ...opened, phone: "09987654321" }, opened), [
    "phone",
  ])
  // Typed and then put back.
  assert.deepEqual(changedFields({ ...opened }, { ...opened }), [])
})

test("a newer record keeps the person's edits and takes everyone else's", () => {
  const latest = {
    phone: "09123456789",
    position: "Lead Designer",
    departmentId: "marketing",
    teamId: "growth",
  }
  assert.deepEqual(
    rebaseDraft({ ...opened, phone: "09987654321" }, opened, latest),
    { ...latest, phone: "09987654321" },
  )
})

test("linked fields are kept together", () => {
  const latest = { ...opened, departmentId: "marketing", teamId: "growth" }
  const draft = { ...opened, teamId: "web" }
  assert.deepEqual(
    rebaseDraft(draft, opened, latest, ["departmentId", "teamId"]),
    draft,
  )
  // Untouched placement follows the latest record.
  assert.deepEqual(
    rebaseDraft(opened, opened, latest, ["departmentId", "teamId"]),
    latest,
  )
})
