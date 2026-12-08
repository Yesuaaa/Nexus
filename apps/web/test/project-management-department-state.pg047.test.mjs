import test from "node:test"
import assert from "node:assert/strict"
import {
  parseDepartmentDirectoryState,
  serializeDepartmentDirectoryState,
} from "../src/features/admin-project-management/model/department-directory-state.ts"

test("PG-047-T004 normalizes independent bounds and exact encoding", () => {
  const parse = (search) =>
    parseDepartmentDirectoryState(new URLSearchParams(search))
  assert.equal(
    parse("search=+" + "x".repeat(100) + "+").search,
    "x".repeat(100),
  )
  assert.equal(parse("search=" + "x".repeat(101)).search, "")
  assert.equal(parse("sort=head&sort=members").sort, "name")
  assert.equal(
    parse("sort=projects&direction=asc&direction=desc").direction,
    "desc",
  )
  assert.equal(parse("page=1&page=2").page, 1)
  for (const [value, expected] of [
    ["00010", 10],
    ["100000", 100000],
    ["100001", 1],
    ["%2B2", 1],
    ["-1", 1],
    ["1e2", 1],
    ["1.5", 1],
    ["0", 1],
    ["9007199254740993", 1],
  ])
    assert.equal(parse("page=" + value).page, expected)
  const state = {
    search: "Caf\u00e9 & Design",
    sort: "head",
    direction: "desc",
    page: 9,
  }
  const exact = "search=Caf%C3%A9+%26+Design&sort=head&direction=desc&page=9"
  assert.equal(serializeDepartmentDirectoryState(state), exact)
  assert.deepEqual(parse(exact), state)
  assert.equal(
    serializeDepartmentDirectoryState(parse("sort=name&direction=asc&page=1")),
    "",
  )
})
