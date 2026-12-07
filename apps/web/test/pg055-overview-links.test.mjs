import assert from "node:assert/strict"
import test from "node:test"
import {
  defaultWorkspaceDirectoryState,
  workspaceDirectoryHref,
} from "../src/features/project-workspace/model/workspace-directory-state.ts"

test("PG-055-T025 canonical overview directory links", async (t) => {
  await t.test("V112 A122 active defaults", () => {
    assert.equal(
      workspaceDirectoryHref(defaultWorkspaceDirectoryState),
      "/project-workspace",
    )
  })
  await t.test("V113 A123 all and completed/all", () => {
    assert.equal(
      workspaceDirectoryHref({
        ...defaultWorkspaceDirectoryState,
        view: "all",
      }),
      "/project-workspace?view=all",
    )
    assert.equal(
      workspaceDirectoryHref({
        ...defaultWorkspaceDirectoryState,
        status: "COMPLETED",
        view: "all",
      }),
      "/project-workspace?status=COMPLETED&view=all",
    )
  })
  await t.test("V114 A124 active status filters", () => {
    assert.equal(
      workspaceDirectoryHref({
        ...defaultWorkspaceDirectoryState,
        status: "IN_PROGRESS",
      }),
      "/project-workspace?status=IN_PROGRESS",
    )
    assert.equal(
      workspaceDirectoryHref({
        ...defaultWorkspaceDirectoryState,
        status: "ON_HOLD",
      }),
      "/project-workspace?status=ON_HOLD",
    )
  })
})
