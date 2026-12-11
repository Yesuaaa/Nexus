import assert from "node:assert/strict"
import { test } from "node:test"
import { validateEditablePlan } from "../src/features/project-workspace/project-plan.validation.js"
import { parseWorkspaceIdentity } from "../src/features/project-workspace/workspace-identity.js"

test("PG-054-T001 typed identity", async (t) => {
  for (const [variant, input, kind] of [
    ["V001", "group:pg054-shared", "group"],
    ["V002", "ungrouped-project:pg054-shared", "ungrouped-project"],
    ["V003", "pg054-shared", null],
  ] as const) {
    await t.test(variant, () => {
      assert.deepEqual(parseWorkspaceIdentity(input), {
        id: "pg054-shared",
        kind,
      })
    })
  }
  for (const [variant, input] of [
    ["V004", "bad:pg054-shared"],
    ["V005", "group:"],
    ["V006", "group:a:b"],
  ] as const) {
    await t.test(variant, () => {
      assert.throws(() => parseWorkspaceIdentity(input), {
        status: 400,
        message: "Invalid project workspace ID",
      })
    })
  }
})

test("PG-054-T002 plan validation", async (t) => {
  const task = {
    id: "t1",
    title: "Review",
    role: "Reviewer",
    status: "NOT_STARTED",
  }
  const phase = { id: "p1", title: "Delivery", tasks: [task] }
  const plan = { phases: [phase] }
  await t.test("V007", () => assert.deepEqual(validateEditablePlan(plan), plan))
  for (const [variant, input, message] of [
    ["V008", { phases: [] }, undefined],
    [
      "V009",
      {
        phases: Array.from({ length: 21 }, (_, i) => ({
          ...phase,
          id: "p" + i,
          tasks: [],
        })),
      },
      undefined,
    ],
    [
      "V010",
      {
        phases: [
          {
            ...phase,
            tasks: Array.from({ length: 51 }, (_, i) => ({
              ...task,
              id: "t" + i,
            })),
          },
        ],
      },
      undefined,
    ],
    [
      "V011",
      { phases: [{ ...phase, tasks: [{ ...task, id: phase.id }] }] },
      "Invalid phase or task identifiers",
    ],
    ["V012", { phases: [{ ...phase, title: " " }] }, undefined],
    [
      "V013",
      { phases: [{ ...phase, tasks: [{ ...task, title: " " }] }] },
      undefined,
    ],
    [
      "V184",
      { phases: [{ ...phase, tasks: [{ ...task, dueDate: "2025-02-29" }] }] },
      "Enter a valid due date for “Review”",
    ],
    [
      "V185",
      { phases: [{ ...phase, tasks: [{ ...task, employeeId: "bad:id" }] }] },
      "Choose a valid assigned employee",
    ],
  ] as const) {
    await t.test(variant, () => {
      assert.throws(
        () => validateEditablePlan(input),
        message ? { status: 400, message } : { status: 400 },
      )
    })
  }
})
