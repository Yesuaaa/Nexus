import assert from "node:assert/strict"
import test from "node:test"
import {
  parseWorkspaceDirectoryState,
  serializeWorkspaceDirectoryState,
} from "../src/features/project-workspace/model/workspace-directory-state.ts"

test("PG-053-T002 canonical directory state boundaries", () => {
  for (const page of [1, 100000]) {
    assert.equal(
      parseWorkspaceDirectoryState(new URLSearchParams({ page: String(page) }))
        .page,
      page,
    )
  }
  for (const page of ["0", "100001", "1.5"]) {
    assert.equal(
      parseWorkspaceDirectoryState(new URLSearchParams({ page })).page,
      1,
    )
  }
  assert.equal(
    parseWorkspaceDirectoryState(new URLSearchParams("page=2&page=3")).page,
    1,
  )
  const search = "a".repeat(200)
  const state = parseWorkspaceDirectoryState(
    new URLSearchParams({
      search: `  ${search}  `,
      status: "ON_HOLD",
      sort: "name",
      page: "2",
    }),
  )
  assert.equal(state.search, search)
  assert.equal(
    serializeWorkspaceDirectoryState(state),
    `search=${search}&status=ON_HOLD&sort=name&page=2`,
  )
  assert.equal(
    parseWorkspaceDirectoryState(
      new URLSearchParams({ search: "a".repeat(201) }),
    ).search,
    "",
  )
})
