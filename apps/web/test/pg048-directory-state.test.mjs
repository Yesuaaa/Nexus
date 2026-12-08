import assert from "node:assert/strict"
import test from "node:test"
import {
  parseWorkspaceDirectoryState,
  serializeWorkspaceDirectoryState,
  workspaceDirectoryHref,
} from "../src/features/project-workspace/model/workspace-directory-state.ts"

const parse = (query) =>
  parseWorkspaceDirectoryState(new URLSearchParams(query))

test("PG-048-T001 preserves canonical URL state and typed identities", () => {
  assert.equal(parse("search=one&search=two").search, "", "A001a-01")
  assert.equal(
    serializeWorkspaceDirectoryState(parse("page=2&search=Alpha&unknown=drop")),
    "search=Alpha&page=2",
    "A001a-02",
  )
  const state = parse("search=Alpha&page=2")
  for (const [identity, id] of [
    ["group:shared", "A001b-01"],
    ["ungrouped-project:shared", "A001b-02"],
  ]) {
    const pathname = "/project-workspace/" + encodeURIComponent(identity)
    const url = new URL(
      workspaceDirectoryHref(state, pathname),
      "http://example.test",
    )
    assert.equal(
      decodeURIComponent(url.pathname.split("/").at(-1)),
      identity,
      id,
    )
  }
})

test("PG-048-T002 serializes workspace view and sort defaults", () => {
  assert.equal(parse("sort=most-active").sort, "most-active", "A002a-01")
  assert.equal(
    serializeWorkspaceDirectoryState(parse("view=active")),
    "",
    "A002b-01",
  )
  assert.equal(
    serializeWorkspaceDirectoryState(parse("view=archive")),
    "view=archive",
    "A002b-02",
  )
  assert.equal(
    serializeWorkspaceDirectoryState(parse("view=all")),
    "view=all",
    "A002b-03",
  )
  assert.equal(
    serializeWorkspaceDirectoryState(parse("page=1")),
    "",
    "A002b-04",
  )
})
