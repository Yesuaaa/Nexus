import assert from "node:assert/strict"
import { test } from "node:test"
import "./pg050-test-alias.mjs"

const { projectProgress } =
  await import("../src/features/projects/model/project-status.ts")

test("PG-050-T001 calculates independent project-visibility progress expectations", () => {
  for (const [completedTasks, taskCount, expected] of [
    [0, 0, 0],
    [1, 6, 17],
    [2, 3, 67],
    [3, 3, 100],
    [5, 4, 100],
    [199, 200, 99],
    [200, 200, 100],
  ]) {
    assert.equal(
      projectProgress({ completedTasks, taskCount }),
      expected,
      `${completedTasks}/${taskCount}`,
    )
  }
})
