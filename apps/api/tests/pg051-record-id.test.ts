import assert from "node:assert/strict"
import { test } from "node:test"
import { isRecordId } from "../src/shared/validation.js"

test("PG-051-T001 checks record identifier syntax", () => {
  for (const [input, expected] of [
    ["a", true],
    ["a".repeat(80), true],
    ["a".repeat(81), false],
    ["", false],
    ["a/b", false],
    ["a b", false],
    ["é", false],
    [null, false],
  ] as const) {
    assert.equal(isRecordId(input), expected, JSON.stringify(input))
  }
})
