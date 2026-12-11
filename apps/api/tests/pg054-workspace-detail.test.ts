import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { test, type TestContext } from "node:test"
import { PrismaPg } from "@prisma/adapter-pg"
import { seedPg053 } from "./support/pg053-project-workspace.js"
import { startPgliteApp } from "./support/pglite-app.js"

type DetailProjection = {
  activity: { id: string }[]
  activityCount: number
  workstreams: {
    id: string
    taskCount: number
    completedTaskCount: number
    notes: { id: string; revisions: { revision: number }[] }[]
    changeRequests: { id: string }[]
    milestones: { submissions: { version: number; workflowFile: unknown }[] }[]
  }[]
  kanbanColumns: { id: string; name: string }[]
  kanbanAssignments: { projectId: string; taskId: string; columnId: string }[]
}

test("PG-054-T006 detailed projection and order", async (t) => {
  const f = await fixture(t)
  const first = f.assignedA
  const second = "pg054-project-a-unassigned"
  const foreign = f.assignedB
  assert.ok(first.requestId && foreign.requestId)
  const stamp = new Date("2031-01-01T00:00:00Z")
  const groupId = "pg054-hydration"
  const workspaceKey = "group:" + groupId
  await f.prisma.projectWorkspaceGroup.create({
    data: {
      id: groupId,
      name: "Synthetic hydration",
      structure: "MULTI_WORKSTREAM",
      clientId: f.client.id,
      createdById: f.headA.id,
    },
  })
  await f.prisma.project.updateMany({
    where: { id: { in: [first.id, second, foreign.id] } },
    data: { workspaceGroupId: groupId, createdAt: stamp },
  })
  const outsider = await f.prisma.user.create({
    data: {
      id: "pg054-foreign-client",
      email: "pg054-foreign@example.test",
      role: "USER",
      passwordHash: "test-only",
      fullName: "Foreign Client Sentinel",
    },
  })
  await f.prisma.project.update({
    where: { id: foreign.id },
    data: { name: "Foreign Project Sentinel", clientId: outsider.id },
  })
  const plan = {
    phases: [
      {
        id: "phase",
        title: "Delivery",
        tasks: [
          { id: "task-a", title: "Draft", role: "", status: "DONE" },
          { id: "task-b", title: "Review", role: "", status: "DONE" },
          { id: "task-c", title: "Publish", role: "", status: "IN_PROGRESS" },
        ],
      },
    ],
  }
  await f.prisma.project.update({
    where: { id: first.id },
    data: { workPlan: plan },
  })
  const ids = Array.from(
    { length: 101 },
    (_, index) => "pg054-event-" + String(index).padStart(3, "0"),
  )
  await f.prisma.workflowEvent.createMany({
    data: [
      ...ids.map((id) => ({
        id,
        requestId: first.requestId!,
        type: "PROJECT_ACTIVATED",
        summary: "Synthetic activity",
        createdAt: stamp,
      })),
      {
        id: "pg054-excluded",
        requestId: first.requestId,
        type: "SYNTHETIC_EXCLUDED",
        summary: "Excluded Activity Sentinel",
        createdAt: stamp,
      },
      {
        id: "pg054-foreign-event",
        requestId: foreign.requestId,
        type: "PROJECT_ACTIVATED",
        summary: "Foreign Activity Sentinel",
        createdAt: stamp,
      },
    ],
  })
  for (const [id, projectId, details] of [
    ["note-a", first.id, "First synthetic note"],
    ["note-b", first.id, "Second synthetic note"],
    ["note-foreign", foreign.id, "Foreign Note Sentinel"],
  ]) {
    await f.prisma.projectNote.create({
      data: {
        id,
        projectId,
        createdById: f.staffA.id,
        updatedAt: stamp,
        revisions: {
          create: [2, 1].map((revision) => ({
            revision,
            content: details,
            authorId: f.staffA.id,
          })),
        },
      },
    })
    await f.prisma.projectChangeRequest.create({
      data: {
        id: "request-" + id,
        projectId,
        requestedById: f.client.id,
        details,
        createdAt: stamp,
      },
    })
  }
  const bytes = Buffer.from("PG-054 synthetic attachment\n")
  const fileMetadata: {
    id: string
    name: string
    mimeType: string
    size: number
    createdAt: string
  }[] = []
  for (const [project, requestId, milestoneId, versions] of [
    [first, first.requestId, "milestone-local", [1, 2]],
    [foreign, foreign.requestId, "milestone-foreign", [1]],
  ] as const) {
    await f.prisma.projectMilestone.create({
      data: { id: milestoneId, projectId: project.id, title: milestoneId },
    })
    for (const version of versions) {
      const id = milestoneId + "-file-" + version
      const fields = {
        id,
        name: id + ".txt",
        mimeType: "text/plain",
        size: bytes.length,
        createdAt: stamp,
      }
      await f.prisma.workflowFile.create({
        data: {
          ...fields,
          requestId,
          uploaderId: f.staffA.id,
          uploadId: id,
          sha256: createHash("sha256").update(bytes).digest("hex"),
          data: bytes,
        },
      })
      await f.prisma.projectDeliverableSubmission.create({
        data: {
          milestoneId,
          workflowFileId: id,
          submittedById: f.staffA.id,
          version,
          status: "IN_REVIEW",
        },
      })
      if (project.id === first.id)
        fileMetadata.unshift({ ...fields, createdAt: stamp.toISOString() })
    }
  }
  await f.prisma.workspaceKanbanColumn.createMany({
    data: [
      { id: "column-b", workspaceKey, name: "Second", position: 2 },
      { id: "column-a", workspaceKey, name: "First", position: 1 },
      {
        id: "column-other",
        workspaceKey: "group:other",
        name: "Other",
        position: 1,
      },
    ],
  })
  await f.prisma.workspaceKanbanAssignment.createMany({
    data: [
      {
        workspaceKey,
        projectId: first.id,
        taskId: "task-c",
        columnId: "column-a",
      },
      {
        workspaceKey,
        projectId: foreign.id,
        taskId: "foreign-task",
        columnId: "column-b",
      },
    ],
  })
  const response = await f.read(workspaceKey, f.headA.id)
  assert.equal(response.status, 200)
  const body = (await response.json()) as DetailProjection
  const local = body.workstreams.find(({ id }) => id === first.id)!
  const submissions = local.milestones[0].submissions
  const json = JSON.stringify(body)
  await t.test("V037", () =>
    assert.deepEqual(
      body.workstreams.map(({ id }) => id),
      [first.id, second],
    ),
  )
  await t.test("V038", () =>
    assert.deepEqual(
      body.activity.map(({ id }) => id),
      ids.slice(1).reverse(),
    ),
  )
  await t.test("V039", () => {
    assert.ok(!json.includes("Excluded Activity Sentinel"))
    assert.equal(body.activityCount, 101)
  })
  await t.test("V040", () =>
    assert.deepEqual(
      local.notes.map(({ id, revisions }) => [
        id,
        revisions.map(({ revision }) => revision),
      ]),
      [
        ["note-b", [1, 2]],
        ["note-a", [1, 2]],
      ],
    ),
  )
  await t.test("V041", () =>
    assert.deepEqual(
      local.changeRequests.map(({ id }) => id),
      ["request-note-b", "request-note-a"],
    ),
  )
  await t.test("V042", () =>
    assert.deepEqual(
      submissions.map(({ version }) => version),
      [2, 1],
    ),
  )
  await t.test("V043", () =>
    assert.doesNotMatch(
      json,
      /Foreign (Project|Activity|Note) Sentinel|milestone-foreign|foreign-task/,
    ),
  )
  await t.test("V044", () =>
    assert.deepEqual(
      submissions.map(({ workflowFile }) => workflowFile),
      fileMetadata,
    ),
  )
  await t.test("V045", () => {
    assert.deepEqual(body.kanbanColumns, [
      { id: "column-a", name: "First" },
      { id: "column-b", name: "Second" },
    ])
    assert.deepEqual(body.kanbanAssignments, [
      { projectId: first.id, taskId: "task-c", columnId: "column-a" },
    ])
  })
  await t.test("V046", () =>
    assert.deepEqual([local.taskCount, local.completedTaskCount], [3, 2]),
  )
  await t.test("V186", () => assert.equal(body.activityCount, 101))
  await t.test("V187", () =>
    assert.ok(!json.includes("Foreign Client Sentinel")),
  )
  await t.test("V188", () => {
    for (const { workflowFile } of submissions) {
      assert.deepEqual(Object.keys(workflowFile as object).sort(), [
        "createdAt",
        "id",
        "mimeType",
        "name",
        "size",
      ])
    }
  })
  const persisted = await f.db.query<{ id: string }>(
    'SELECT id FROM "Project" WHERE "workspaceGroupId" = $1 ORDER BY id',
    [groupId],
  )
  assert.deepEqual(
    persisted.rows.map(({ id }) => id),
    [first.id, second, foreign.id],
  )
  t.diagnostic(
    JSON.stringify({
      actor: f.headA.id,
      method: "GET",
      workspaceKey,
      status: response.status,
      independentGroupMembers: persisted.rows,
      body,
    }),
  )
})

async function fixture(t: TestContext) {
  assert.equal(process.env.NODE_ENV, "test")
  assert.equal(process.env.PAYROLL_LOCAL_SIMULATOR, "false")
  for (const key of ["DATABASE_URL", "DIRECT_URL", "SHADOW_DATABASE_URL"]) {
    assert.equal(
      process.env[key] === undefined ||
        process.env[key] === "pg036-owned-embedded",
      true,
      key,
    )
  }
  const app = await startPgliteApp(t)
  const seed = await seedPg053(app.prisma, "pg054")
  async function read(
    identity: string,
    actor?: string,
    operation?: { suffix: string; method: string; body: unknown },
  ) {
    const token =
      actor === "invalid"
        ? "invalid"
        : actor
          ? seed.sessions.get(actor)
          : undefined
    return fetch(
      app.base +
        "/project-workspace/" +
        encodeURIComponent(identity) +
        (operation?.suffix ?? ""),
      {
        method: operation?.method,
        headers: {
          ...(token ? { authorization: "Bearer " + token } : {}),
          ...(operation ? { "content-type": "application/json" } : {}),
        },
        body: operation ? JSON.stringify(operation.body) : undefined,
      },
    )
  }
  return { ...app, ...seed, read }
}

async function protectedSnapshot(
  db: Awaited<ReturnType<typeof fixture>>["db"],
) {
  const tables = await db.query<{ table_name: string }>(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name",
  )
  const state: Record<string, Record<string, unknown>[]> = {}
  for (const { table_name: table } of tables.rows) {
    assert.match(table, /^[a-zA-Z_][a-zA-Z0-9_]*$/)
    const fields =
      table === "Session" ? "to_jsonb(row) - 'lastActiveAt'" : "to_jsonb(row)"
    state[table] = (
      await db.query<{ record: Record<string, unknown> }>(
        `SELECT ${fields} AS record FROM "${table}" row ORDER BY 1`,
      )
    ).rows.map(({ record }) => record)
  }
  return state
}

test("PG-054-T009 task moves and parent binding", async (t) => {
  const f = await fixture(t)
  const project = f.assignedA
  const other = "pg054-project-a-unassigned"
  const workspaceKey = "ungrouped-project:" + project.id
  const task = {
    id: "shared-task",
    title: "Review",
    role: "Reviewer",
    status: "NOT_STARTED",
  }
  const sibling = { ...task, id: "local-sibling" }
  const makePlan = (tasks: (typeof task)[]) => ({
    phases: [{ id: "phase", title: "Delivery", tasks }],
  })
  await f.prisma.project.update({
    where: { id: project.id },
    data: { workPlan: makePlan([task, sibling]) },
  })
  await f.prisma.project.update({
    where: { id: other },
    data: { workPlan: makePlan([task, { ...task, id: "other-task" }]) },
  })
  await f.prisma.workspaceKanbanColumn.createMany({
    data: [
      { id: "local-column", workspaceKey, position: 1, name: "Review" },
      {
        id: "other-column",
        workspaceKey: "ungrouped-project:" + other,
        position: 1,
        name: "Other review",
      },
    ],
  })
  const move = (taskId: string, status: string, columnId: string | null) =>
    f.read(workspaceKey, f.headA.id, {
      suffix: "/projects/" + project.id + "/tasks/" + taskId,
      method: "PATCH",
      body: { status, columnId },
    })
  for (const [variant, taskId, status, columnId, expected] of [
    ["V061", "other-task", "DONE", null, 404],
    ["V062", task.id, "IN_PROGRESS", "other-column", 404],
    ["V063", task.id, "DONE", "local-column", 400],
  ] as const) {
    await t.test(variant, async () => {
      const before = await protectedSnapshot(f.db)
      const response = await move(taskId, status, columnId)
      const body = await response.text()
      assert.equal(response.status, expected, body)
      assert.deepEqual(await protectedSnapshot(f.db), before)
      t.diagnostic(
        JSON.stringify({
          variant,
          actor: f.headA.id,
          workspaceKey,
          taskId,
          status,
          columnId,
          http: response.status,
          body,
          protectedState: "equal",
        }),
      )
    })
  }
  for (const [variant, status, columnId, auditExpected] of [
    ["V060", "DONE", null, true],
    ["V064", "IN_PROGRESS", "local-column", true],
    ["V065", "IN_PROGRESS", null, false],
    ["V066", "IN_PROGRESS", null, false],
  ] as const) {
    await t.test(variant, async () => {
      const before = await protectedSnapshot(f.db)
      const response = await move(task.id, status, columnId)
      assert.equal(response.status, 200, await response.text())
      const after = await protectedSnapshot(f.db)
      const previous = before.Project.find((row) => row.id === project.id)!
      const saved = after.Project.find((row) => row.id === project.id)!
      assert.deepEqual(saved, {
        ...previous,
        updatedAt: saved.updatedAt,
        workPlan: makePlan([{ ...task, status }, sibling]),
      })
      const assignments = after.WorkspaceKanbanAssignment
      assert.deepEqual(
        assignments,
        columnId
          ? [{ workspaceKey, projectId: project.id, taskId: task.id, columnId }]
          : [],
      )
      const events = after.WorkflowEvent.filter(
        (row) => !before.WorkflowEvent.some(({ id }) => id === row.id),
      )
      const audits = after.ProjectManagementLog.filter(
        (row) => !before.ProjectManagementLog.some(({ id }) => id === row.id),
      )
      assert.deepEqual(
        events.map(({ actorId, type, entityId, requestId }) => [
          actorId,
          type,
          entityId,
          requestId,
        ]),
        [[f.headA.id, "WORKSPACE_TASK_UPDATED", project.id, project.requestId]],
      )
      assert.deepEqual(
        audits.map(({ actorId, event, projectId, targetId }) => [
          actorId,
          event,
          projectId,
          targetId,
        ]),
        auditExpected
          ? [[f.headA.id, "TASK_STATUS_CHANGED", project.id, task.id]]
          : [],
      )
      assert.deepEqual(
        {
          ...after,
          Project: after.Project.map((row) =>
            row.id === project.id ? previous : row,
          ),
          WorkspaceKanbanAssignment: before.WorkspaceKanbanAssignment,
          WorkflowEvent: after.WorkflowEvent.filter(
            (row) => !events.includes(row),
          ),
          ProjectManagementLog: after.ProjectManagementLog.filter(
            (row) => !audits.includes(row),
          ),
        },
        before,
      )
      t.diagnostic(
        JSON.stringify({
          variant,
          actor: f.headA.id,
          workspaceKey,
          status,
          columnId,
          saved,
          assignments,
          events,
          audits,
          protectedState: "equal after expected deltas",
        }),
      )
    })
  }
})

test("PG-054-T010 columns", async (t) => {
  const f = await fixture(t)
  const group = "pg054-columns"
  const other = "pg054-other-columns"
  for (const [id, projectId] of [
    [group, f.assignedA.id],
    [other, "pg054-project-a-unassigned"],
  ]) {
    await f.prisma.projectWorkspaceGroup.create({
      data: {
        id,
        name: id,
        structure: "SEPARATE",
        clientId: f.client.id,
        createdById: f.headA.id,
      },
    })
    await f.prisma.project.update({
      where: { id: projectId },
      data: { workspaceGroupId: id },
    })
  }
  const workspaceKey = "group:" + group
  const column = {
    id: "column-local",
    workspaceKey,
    name: "Initial",
    position: 1,
  }
  await f.prisma.workspaceKanbanColumn.createMany({
    data: [
      column,
      {
        id: "column-other",
        workspaceKey: "group:" + other,
        name: "Other",
        position: 1,
      },
    ],
  })
  const task = {
    id: "task-local",
    title: "Review",
    role: "Reviewer",
    status: "IN_PROGRESS",
  }
  await f.prisma.project.update({
    where: { id: f.assignedA.id },
    data: {
      workPlan: { phases: [{ id: "phase", title: "Delivery", tasks: [task] }] },
    },
  })
  await f.prisma.workspaceKanbanAssignment.create({
    data: {
      workspaceKey,
      columnId: column.id,
      projectId: f.assignedA.id,
      taskId: task.id,
    },
  })
  type ColumnOperation = { suffix: string; method: string; body: unknown }
  const execute = async (
    variant: string,
    operation: ColumnOperation,
    actor: string,
    expected: number,
    compare: (
      before: Awaited<ReturnType<typeof protectedSnapshot>>,
      after: Awaited<ReturnType<typeof protectedSnapshot>>,
    ) => void = assert.deepEqual,
  ) => {
    await t.test(variant, async () => {
      const before = await protectedSnapshot(f.db)
      const response = await f.read(workspaceKey, actor, operation)
      const observed = await response.text()
      const after = await protectedSnapshot(f.db)
      compare(before, after)
      t.diagnostic(
        JSON.stringify({
          variant,
          actor,
          workspaceKey,
          operation,
          expected,
          observed,
          columns: after.WorkspaceKanbanColumn,
          assignments: after.WorkspaceKanbanAssignment,
          actual: response.status,
          protectedState: "verified",
        }),
      )
      assert.equal(response.status, expected, observed)
    })
  }
  await execute(
    "V067",
    { suffix: "/columns", method: "POST", body: { name: "  New review  " } },
    f.headA.id,
    200,
    (before, after) => {
      const added = after.WorkspaceKanbanColumn.filter(
        (candidate) =>
          !before.WorkspaceKanbanColumn.some((row) => row.id === candidate.id),
      )
      assert.equal(added.length, 1)
      assert.deepEqual(added[0], {
        id: added[0].id,
        workspaceKey,
        name: "New review",
        position: 2,
      })
      assert.deepEqual(
        {
          ...after,
          WorkspaceKanbanColumn: after.WorkspaceKanbanColumn.filter(
            (row) => !added.includes(row),
          ),
        },
        before,
      )
    },
  )
  await execute(
    "V068",
    {
      suffix: "/columns/" + column.id,
      method: "PATCH",
      body: { name: "Renamed" },
    },
    f.headA.id,
    200,
    (before, after) => {
      const rows = after.WorkspaceKanbanColumn
      assert.deepEqual(
        rows.find((row) => row.id === column.id),
        { ...column, name: "Renamed" },
      )
      assert.deepEqual(
        {
          ...after,
          WorkspaceKanbanColumn: rows.map((row) =>
            row.id === column.id ? column : row,
          ),
        },
        before,
      )
    },
  )
  await execute(
    "V069",
    { suffix: "/columns/" + column.id, method: "DELETE", body: undefined },
    f.headA.id,
    200,
    (before, after) => {
      assert.deepEqual(after, {
        ...before,
        WorkspaceKanbanColumn: before.WorkspaceKanbanColumn.filter(
          (row) => row.id !== column.id,
        ),
        WorkspaceKanbanAssignment: before.WorkspaceKanbanAssignment.filter(
          (row) => row.columnId !== column.id,
        ),
      })
    },
  )
  await execute(
    "V070",
    {
      suffix: "/columns/column-other",
      method: "PATCH",
      body: { name: "Foreign rename" },
    },
    f.headA.id,
    404,
  )
  await execute(
    "V071",
    { suffix: "/columns", method: "POST", body: { name: "Staff column" } },
    f.staffA.id,
    403,
  )
  await execute(
    "V073",
    {
      suffix: "/columns",
      method: "POST",
      body: { name: "Bad placement", afterColumnId: "column-other" },
    },
    f.headA.id,
    400,
  )
  await f.prisma.project.update({
    where: { id: f.assignedA.id },
    data: { status: "COMPLETED" },
  })
  await execute(
    "V072",
    { suffix: "/columns", method: "POST", body: { name: "Archived column" } },
    f.headA.id,
    409,
  )
})

test("PG-054-T011 team lead", async (t) => {
  const f = await fixture(t)
  const first = f.assignedA.id
  const second = "pg054-project-a-unassigned"
  const group = "pg054-team"
  await f.prisma.projectWorkspaceGroup.create({
    data: {
      id: group,
      name: "Synthetic team",
      structure: "MULTI_WORKSTREAM",
      clientId: f.client.id,
      createdById: f.headA.id,
    },
  })
  await f.prisma.project.updateMany({
    where: { id: { in: [first, second] } },
    data: { workspaceGroupId: group },
  })
  const previous = await f.prisma.projectStaff.findFirstOrThrow({
    where: { projectId: first },
  })
  await f.prisma.projectStaff.update({
    where: { id: previous.id },
    data: { isTeamLead: true },
  })
  const replacement = await f.prisma.projectStaff.create({
    data: {
      projectId: second,
      employeeId: previous.employeeId,
      approvedById: f.headA.id,
    },
  })
  const foreignEmployee = await f.prisma.employee.findFirstOrThrow({
    where: { departmentId: f.departmentB.id },
  })
  const submit = (projectId: string, employeeId: string) =>
    f.read("group:" + group, f.headA.id, {
      suffix: "/projects/" + projectId + "/team-lead",
      method: "PUT",
      body: { employeeId },
    })
  const before = await protectedSnapshot(f.db)
  const response = await submit(second, replacement.employeeId)
  const after = await protectedSnapshot(f.db)
  const newAudits = after.ProjectManagementLog.filter(
    (row) => !before.ProjectManagementLog.some(({ id }) => id === row.id),
  )
  await t.test("V074", async () => {
    assert.equal(response.status, 200, await response.text())
    assert.deepEqual(
      after.ProjectStaff,
      before.ProjectStaff.map((row) => {
        if (row.id === previous.id) return { ...row, isTeamLead: false }
        if (row.id === replacement.id) return { ...row, isTeamLead: true }
        return row
      }),
    )
    assert.deepEqual(
      {
        ...after,
        ProjectStaff: before.ProjectStaff,
        ProjectManagementLog: after.ProjectManagementLog.filter(
          (row) => !newAudits.includes(row),
        ),
      },
      before,
    )
  })
  await t.test("V078", () => {
    assert.deepEqual(
      newAudits
        .map(({ event, actorId, targetId, projectId }) => [
          event,
          actorId,
          targetId,
          projectId,
        ])
        .sort(),
      [
        ["TEAM_LEAD_CHANGED", f.headA.id, replacement.employeeId, first],
        ["TEAM_LEAD_CHANGED", f.headA.id, replacement.employeeId, second],
      ].sort(),
    )
    t.diagnostic(
      JSON.stringify({
        variants: ["V074", "V078"],
        actor: f.headA.id,
        status: response.status,
        assignments: after.ProjectStaff,
        newAudits,
      }),
    )
  })
  const denied = async (
    variant: string,
    projectId: string,
    employeeId: string,
    expected: number,
  ) => {
    await t.test(variant, async () => {
      const pre = await protectedSnapshot(f.db)
      const result = await submit(projectId, employeeId)
      const body = await result.text()
      assert.equal(result.status, expected, body)
      assert.deepEqual(await protectedSnapshot(f.db), pre)
      t.diagnostic(
        JSON.stringify({
          variant,
          actor: f.headA.id,
          group,
          projectId,
          employeeId,
          expected,
          actual: result.status,
          body,
          protectedState: "equal",
        }),
      )
    })
  }
  await denied("V075", f.assignedB.id, replacement.employeeId, 409)
  await denied("V076", second, foreignEmployee.id, 409)
  await f.prisma.employee.update({
    where: { id: replacement.employeeId },
    data: { status: "INACTIVE" },
  })
  await denied("V076-inactive", second, replacement.employeeId, 409)
  await f.prisma.project.update({
    where: { id: f.assignedB.id },
    data: { workspaceGroupId: group },
  })
  await denied("V077", second, replacement.employeeId, 403)
})

test("PG-054-T012 lifecycle", async (t) => {
  const f = await fixture(t)
  const project = f.assignedA
  assert.ok(project.requestId)
  const sibling = "pg054-project-a-unassigned"
  const group = "pg054-lifecycle"
  const task = {
    id: "pg054-lifecycle-task",
    title: "Review",
    role: "Reviewer",
    status: "DONE",
  }
  const plan = { phases: [{ id: "phase", title: "Delivery", tasks: [task] }] }
  await f.prisma.projectWorkspaceGroup.create({
    data: {
      id: group,
      name: "Synthetic lifecycle",
      structure: "MULTI_WORKSTREAM",
      clientId: f.client.id,
      createdById: f.headA.id,
    },
  })
  await f.prisma.project.updateMany({
    where: { id: { in: [project.id, sibling] } },
    data: { workspaceGroupId: group, workPlan: plan },
  })
  await f.prisma.project.update({
    where: { id: sibling },
    data: { status: "COMPLETED" },
  })
  const file = await f.prisma.workflowFile.create({
    data: {
      requestId: project.requestId,
      uploaderId: f.staffA.id,
      uploadId: "pg054-lifecycle-deliverable",
      name: "delivery.txt",
      mimeType: "text/plain",
      size: 8,
      sha256: createHash("sha256").update("Delivery").digest("hex"),
      data: Buffer.from("Delivery"),
      clientVisible: true,
    },
  })
  const milestone = await f.prisma.projectMilestone.create({
    data: {
      projectId: project.id,
      title: "Synthetic delivery",
      deliveryStatus: "SENT_TO_CLIENT",
      workflowFileId: file.id,
    },
  })
  const submit = (action: string, actor = f.headA.id) =>
    f.read("group:" + group, actor, {
      suffix: "/status",
      method: "POST",
      body: { action },
    })
  const reject = async (
    variant: string,
    action: string,
    statuses: number[],
    actor = f.headA.id,
  ) => {
    await t.test(variant, async () => {
      const before = await protectedSnapshot(f.db)
      const response = await submit(action, actor)
      const body = await response.text()
      assert.deepEqual(await protectedSnapshot(f.db), before)
      assert.ok(statuses.includes(response.status), body)
      t.diagnostic(
        JSON.stringify({
          variant,
          actor,
          action,
          status: response.status,
          body,
          protectedState: "equal",
        }),
      )
    })
  }
  await f.prisma.project.update({
    where: { id: project.id },
    data: {
      workPlan: {
        phases: [
          { ...plan.phases[0], tasks: [{ ...task, status: "IN_PROGRESS" }] },
        ],
      },
    },
  })
  await reject("V082", "COMPLETE", [409])
  await f.prisma.project.update({
    where: { id: project.id },
    data: { workPlan: plan },
  })
  await f.prisma.projectMilestone.update({
    where: { id: milestone.id },
    data: { deliveryStatus: "APPROVED" },
  })
  await reject("V083", "COMPLETE", [409])
  await f.prisma.projectMilestone.update({
    where: { id: milestone.id },
    data: { deliveryStatus: "SENT_TO_CLIENT" },
  })
  await f.prisma.project.update({
    where: { id: sibling },
    data: { status: "PLANNED" },
  })
  await reject("V084-PLANNED", "COMPLETE", [409])
  // A workspace whose services were all cancelled must never become completed.
  await f.prisma.project.updateMany({
    where: { id: { in: [project.id, sibling] } },
    data: { status: "CANCELLED" },
  })
  await reject("V084-CANCELLED", "COMPLETE", [409])
  await f.prisma.project.update({
    where: { id: project.id },
    data: { status: "IN_PROGRESS" },
  })
  await f.prisma.project.update({
    where: { id: sibling },
    data: { status: "COMPLETED" },
  })
  await reject("V085", "INVALID", [400])
  await reject("V086-staff", "ON_HOLD", [403], f.staffA.id)
  await reject("V086-foreign", "ON_HOLD", [404], f.headB.id)
  const invoiceData = {
    requestId: project.requestId,
    clientId: f.client.id,
    createdById: f.headA.id,
    description: "Legacy service charge",
    total: 100,
    issueDate: new Date(),
    dueDate: new Date(),
  }
  const invoice = await f.prisma.invoice.create({
    data: {
      ...invoiceData,
      invoiceNumber: "PG054-LEGACY-BALANCE",
      status: "ISSUED",
    },
  })
  const unpaid = await submit("COMPLETE")
  assert.equal(unpaid.status, 409)
  assert.match(await unpaid.text(), /paid in full/)
  await f.prisma.invoicePayment.create({
    data: {
      invoiceId: invoice.id,
      amount: 100,
      paidAt: new Date(),
      createdById: f.headA.id,
      idempotencyKey: "pg054-legacy-settlement",
    },
  })
  const draft = await f.prisma.invoice.create({
    data: { ...invoiceData, invoiceNumber: "PG054-LEGACY-DRAFT" },
  })
  const waitingForBilling = await submit("COMPLETE")
  assert.equal(waitingForBilling.status, 409)
  assert.match(await waitingForBilling.text(), /draft invoices/)
  await f.prisma.invoice.update({
    where: { id: draft.id },
    data: { status: "CANCELLED" },
  })
  const waitingForClient = await submit("COMPLETE")
  assert.equal(waitingForClient.status, 409)
  assert.match(
    await waitingForClient.text(),
    /client must accept every deliverable/,
  )
  await f.prisma.projectDeliverableClientReview.create({
    data: {
      milestoneId: milestone.id,
      workflowFileId: file.id,
      clientId: f.client.id,
      status: "APPROVED",
    },
  })
  for (const [variant, action, status, event] of [
    ["V079", "ON_HOLD", "ON_HOLD", "WORKSPACE_ON_HOLD"],
    ["V080", "RESUME", "IN_PROGRESS", "WORKSPACE_RESUMED"],
    ["V081", "COMPLETE", "COMPLETED", "WORKSPACE_COMPLETED"],
  ] as const) {
    await t.test(variant, async () => {
      const before = await protectedSnapshot(f.db)
      const response = await submit(action)
      assert.equal(response.status, 200, await response.text())
      const after = await protectedSnapshot(f.db)
      const previous = before.Project.find((row) => row.id === project.id)!
      const saved = after.Project.find((row) => row.id === project.id)!
      assert.deepEqual(saved, {
        ...previous,
        status,
        updatedAt: saved.updatedAt,
      })
      after.Project = after.Project.map((row) =>
        row.id === project.id ? previous : row,
      )
      const removeAdded = (table: string) => {
        const added = after[table].filter(
          (row) => !before[table].some(({ id }) => id === row.id),
        )
        after[table] = after[table].filter((row) => !added.includes(row))
        return added
      }
      const events = removeAdded("WorkflowEvent")
      const audits = removeAdded("ProjectManagementLog")
      assert.deepEqual(
        events.map(({ actorId, entityId, type, requestId }) => [
          actorId,
          entityId,
          type,
          requestId,
        ]),
        [[f.headA.id, project.id, event, project.requestId]],
      )
      assert.deepEqual(
        audits.map(({ actorId, projectId, event, outcome }) => [
          actorId,
          projectId,
          event,
          outcome,
        ]),
        [[f.headA.id, project.id, event, "SUCCESS"]],
      )
      const serviceAudits = removeAdded("ServiceOperationLog")
      if (action === "COMPLETE") {
        const request = after.ServiceRequest.find(
          (row) => row.id === project.requestId,
        )!
        const oldRequest = before.ServiceRequest.find(
          (row) => row.id === project.requestId,
        )!
        assert.deepEqual(request, {
          ...oldRequest,
          status: "CONCLUDED",
          updatedAt: request.updatedAt,
        })
        after.ServiceRequest = after.ServiceRequest.map((row) =>
          row.id === project.requestId ? oldRequest : row,
        )
        assert.deepEqual(
          serviceAudits.map(({ actorId, requestId, event, outcome }) => [
            actorId,
            requestId,
            event,
            outcome,
          ]),
          [[f.headA.id, project.requestId, "REQUEST_CONCLUDED", "SUCCESS"]],
        )
      } else {
        assert.deepEqual(serviceAudits, [])
      }
      assert.deepEqual(after, before)
      t.diagnostic(
        JSON.stringify({
          variant,
          actor: f.headA.id,
          action,
          status,
          saved,
          events,
          audits,
          serviceAudits,
          protectedState: "equal after expected deltas",
        }),
      )
    })
  }
})

test("PG-054-T013 change request review", async (t) => {
  const f = await fixture(t)
  const projectId = f.assignedA.id
  const otherProjectId = "pg054-project-a-unassigned"
  for (const [id, target, kind] of [
    ["approve", projectId, "CHANGE"],
    ["decline", projectId, "CHANGE"],
    ["role-check", projectId, "CHANGE"],
    ["foreign", otherProjectId, "CHANGE"],
    ["different-kind", projectId, "CANCELLATION"],
  ] as const) {
    await f.prisma.projectChangeRequest.create({
      data: {
        id,
        projectId: target,
        requestedById: f.client.id,
        kind,
        details: "Synthetic review request",
      },
    })
  }
  const review = (
    target: string,
    id: string,
    actor: string,
    decision: string,
    responseNote: string,
  ) =>
    fetch(f.base + "/projects/" + target + "/change-requests/" + id, {
      method: "PATCH",
      headers: {
        authorization: "Bearer " + f.sessions.get(actor),
        "content-type": "application/json",
      },
      body: JSON.stringify({ decision, responseNote }),
    })
  for (const [variant, id, decision, note] of [
    ["V087", "approve", "ACCEPTED", ""],
    ["V088", "decline", "NOT_APPROVED", "  No.  "],
  ] as const) {
    await t.test(variant, async (lane) => {
      const before = await protectedSnapshot(f.db)
      const response = await review(projectId, id, f.headA.id, decision, note)
      assert.equal(response.status, 200, await response.text())
      const after = await protectedSnapshot(f.db)
      const row = after.ProjectChangeRequest.find((item) => item.id === id)!
      const prior = before.ProjectChangeRequest.find((item) => item.id === id)!
      assert.ok(row.reviewedAt)
      assert.deepEqual(row, {
        ...prior,
        status: decision,
        responseNote: note.trim() || null,
        reviewedAt: row.reviewedAt,
        updatedAt: row.updatedAt,
        reviewedById: f.headA.id,
      })
      await lane.test(variant === "V088" ? "V190" : "attribution", () => {
        assert.equal(row.responseNote, note.trim() || null)
      })
      const audit = after.ProjectManagementLog.filter(
        (item) =>
          !before.ProjectManagementLog.some((prior) => prior.id === item.id),
      )
      assert.deepEqual(
        audit.map(({ actorId, event, targetId, projectId, outcome }) => [
          actorId,
          event,
          targetId,
          projectId,
          outcome,
        ]),
        [[f.headA.id, "CHANGE_REQUEST_REVIEWED", id, projectId, "SUCCESS"]],
      )
      const oldProject = before.Project.find((item) => item.id === projectId)!
      const newProject = after.Project.find((item) => item.id === projectId)!
      assert.deepEqual(newProject, {
        ...oldProject,
        updatedAt: newProject.updatedAt,
      })
      assert.deepEqual(
        {
          ...after,
          Project: after.Project.map((item) =>
            item.id === projectId ? oldProject : item,
          ),
          ProjectChangeRequest: after.ProjectChangeRequest.map((item) =>
            item.id === id ? prior : item,
          ),
          ProjectManagementLog: after.ProjectManagementLog.filter(
            (item) => !audit.includes(item),
          ),
        },
        before,
      )
      t.diagnostic(
        JSON.stringify({
          variant,
          actor: f.headA.id,
          decision,
          projectId,
          row,
          audit,
          protectedState: "equal after expected deltas",
        }),
      )
    })
  }
  for (const [variant, id, actor, expected] of [
    ["V089", "foreign", f.headA.id, 409],
    ["V090-staff", "role-check", f.staffA.id, 403],
    ["V090-client", "role-check", f.client.id, 403],
    ["V091", "approve", f.headA.id, 409],
    ["V191", "different-kind", f.headA.id, 409],
  ] as const) {
    await t.test(variant, async () => {
      const before = await protectedSnapshot(f.db)
      const response = await review(projectId, id, actor, "ACCEPTED", "")
      const observed = await response.text()
      assert.deepEqual(await protectedSnapshot(f.db), before)
      assert.equal(response.status, expected, observed)
      if (expected === 409)
        assert.deepEqual(JSON.parse(observed), {
          error: "This change request has already been reviewed",
        })
      t.diagnostic(
        JSON.stringify({
          variant,
          actor,
          projectId,
          id,
          expected,
          actual: response.status,
          observed,
          protectedState: "equal",
        }),
      )
    })
  }
})

test("PG-054-T014 cancellation request review", async (t) => {
  const f = await fixture(t)
  const first = f.assignedA
  const second = await f.prisma.project.update({
    where: { id: "pg054-project-a-unassigned" },
    data: { status: "IN_PROGRESS" },
  })
  assert.ok(first.requestId && second.requestId)
  await f.prisma.requestWorkflow.updateMany({
    where: { requestId: { in: [first.requestId, second.requestId] } },
    data: { state: "ACTIVE_PROJECT" },
  })
  await f.prisma.workflowPayment.create({
    data: {
      requestId: second.requestId,
      amount: 50,
      currency: "PHP",
      status: "VERIFIED",
      isTest: true,
    },
  })
  await f.prisma.projectChangeRequest.createMany({
    data: [
      { id: "cancel-approve", projectId: first.id, kind: "CANCELLATION" },
      { id: "cancel-decline", projectId: first.id, kind: "CANCELLATION" },
      { id: "cancel-paid", projectId: second.id, kind: "CANCELLATION" },
      { id: "change-first", projectId: first.id, kind: "CHANGE" },
      { id: "change-second", projectId: second.id, kind: "CHANGE" },
    ].map((row) => ({
      ...row,
      requestedById: f.client.id,
      details: "Synthetic request",
    })) as {
      id: string
      projectId: string
      kind: "CANCELLATION" | "CHANGE"
      requestedById: string
      details: string
    }[],
  })
  const review = (
    projectId: string,
    id: string,
    decision: string,
    responseNote = "",
  ) =>
    fetch(f.base + "/projects/" + projectId + "/cancellation-requests/" + id, {
      method: "PATCH",
      headers: {
        authorization: "Bearer " + f.sessions.get(f.headA.id),
        "content-type": "application/json",
      },
      body: JSON.stringify({ decision, responseNote }),
      signal: AbortSignal.timeout(10_000),
    })
  const reject = async (variant: string, id: string) => {
    await t.test(variant, async () => {
      const before = await protectedSnapshot(f.db)
      const response = await review(first.id, id, "ACCEPTED")
      const body: unknown = await response.json()
      assert.deepEqual(await protectedSnapshot(f.db), before)
      assert.equal(response.status, 409)
      if (variant !== "V096") {
        assert.deepEqual(body, {
          error: "This cancellation request has already been reviewed",
        })
      }
      t.diagnostic(
        JSON.stringify({
          variant,
          actor: f.headA.id,
          id,
          status: response.status,
          body,
          protectedState: "equal",
        }),
      )
    })
  }
  await reject("V094", "cancel-paid")
  await reject("V192", "change-first")
  for (const [variant, project, id, decision, note, pendingChange] of [
    [
      "V093",
      first,
      "cancel-decline",
      "NOT_APPROVED",
      "Synthetic decline",
      "change-first",
    ],
    ["V092", first, "cancel-approve", "ACCEPTED", "", "change-first"],
    ["V095", second, "cancel-paid", "ACCEPTED", "", "change-second"],
  ] as const) {
    await t.test(variant, async () => {
      const before = await protectedSnapshot(f.db)
      const response = await review(project.id, id, decision, note)
      assert.equal(response.status, 200, await response.text())
      const after = await protectedSnapshot(f.db)
      const accepted = decision === "ACCEPTED"
      const remove = (table: string) => {
        const added = after[table].filter(
          (row) => !before[table].some(({ id }) => id === row.id),
        )
        after[table] = after[table].filter((row) => !added.includes(row))
        return added
      }
      const row = after.ProjectChangeRequest.find((r) => r.id === id)!
      const previous = before.ProjectChangeRequest.find((r) => r.id === id)!
      assert.ok(row.reviewedAt)
      assert.deepEqual(row, {
        ...previous,
        status: decision,
        responseNote: note || null,
        reviewedById: f.headA.id,
        reviewedAt: row.reviewedAt,
        updatedAt: row.updatedAt,
      })
      const priorProject = before.Project.find((r) => r.id === project.id)!
      const savedProject = after.Project.find((r) => r.id === project.id)!
      assert.deepEqual(savedProject, {
        ...priorProject,
        status: accepted ? "CANCELLED" : priorProject.status,
        updatedAt: savedProject.updatedAt,
      })
      after.Project = after.Project.map((r) =>
        r.id === project.id ? priorProject : r,
      )
      const audits = remove("ProjectManagementLog")
      const events = remove("WorkflowEvent")
      const serviceAudits = remove("ServiceOperationLog")
      const notifications = remove("WorkflowNotification")
      assert.deepEqual(
        notifications.map(({ eventId, requestId, userId, readAt }) => [
          eventId,
          requestId,
          userId,
          readAt,
        ]),
        [[events[0]?.id, project.requestId, f.client.id, null]],
      )
      assert.deepEqual(
        audits.map(({ actorId, targetId, projectId, event, outcome }) => [
          actorId,
          targetId,
          projectId,
          event,
          outcome,
        ]),
        [
          [
            f.headA.id,
            id,
            project.id,
            "CANCELLATION_REQUEST_REVIEWED",
            "SUCCESS",
          ],
        ],
      )
      assert.deepEqual(
        events.map(({ actorId, entityId, requestId, type }) => [
          actorId,
          entityId,
          requestId,
          type,
        ]),
        [
          [
            f.headA.id,
            project.id,
            project.requestId,
            accepted
              ? "PROJECT_CANCELLATION_APPROVED"
              : "PROJECT_CANCELLATION_DECLINED",
          ],
        ],
      )
      if (accepted) {
        const request = after.ServiceRequest.find(
          (r) => r.id === project.requestId,
        )!
        const oldRequest = before.ServiceRequest.find(
          (r) => r.id === project.requestId,
        )!
        assert.deepEqual(request, {
          ...oldRequest,
          status: "CANCELLED",
          updatedAt: request.updatedAt,
        })
        after.ServiceRequest = after.ServiceRequest.map((r) =>
          r.id === project.requestId ? oldRequest : r,
        )
        const workflow = after.RequestWorkflow.find(
          (r) => r.requestId === project.requestId,
        )!
        const oldWorkflow = before.RequestWorkflow.find(
          (r) => r.requestId === project.requestId,
        )!
        assert.deepEqual(workflow, {
          ...oldWorkflow,
          state: "CANCELLED",
          updatedAt: workflow.updatedAt,
        })
        after.RequestWorkflow = after.RequestWorkflow.map((r) =>
          r.requestId === project.requestId ? oldWorkflow : r,
        )
        const byRequest = (
          a: Record<string, unknown>,
          b: Record<string, unknown>,
        ) => String(a.requestId).localeCompare(String(b.requestId))
        after.RequestWorkflow.sort(byRequest)
        before.RequestWorkflow.sort(byRequest)
        const change = after.ProjectChangeRequest.find(
          (r) => r.id === pendingChange,
        )!
        const prior = before.ProjectChangeRequest.find(
          (r) => r.id === pendingChange,
        )!
        assert.ok(change.reviewedAt)
        assert.deepEqual(change, {
          ...prior,
          status: "NOT_APPROVED",
          responseNote:
            "This project was cancelled after the client's cancellation request was approved.",
          reviewedById: f.headA.id,
          reviewedAt: change.reviewedAt,
          updatedAt: change.updatedAt,
        })
        after.ProjectChangeRequest = after.ProjectChangeRequest.map((r) =>
          r.id === pendingChange ? prior : r,
        )
      }
      assert.deepEqual(
        serviceAudits.map(({ actorId, requestId, event, outcome }) => [
          actorId,
          requestId,
          event,
          outcome,
        ]),
        accepted
          ? [[f.headA.id, project.requestId, "REQUEST_CANCELLED", "SUCCESS"]]
          : [],
      )
      after.ProjectChangeRequest = after.ProjectChangeRequest.map((r) =>
        r.id === id ? previous : r,
      )
      assert.deepEqual(after, before)
      t.diagnostic(
        JSON.stringify({
          variant,
          actor: f.headA.id,
          row,
          savedProject,
          audits,
          events,
          serviceAudits,
          protectedState: "equal after expected deltas",
        }),
      )
    })
  }
  await reject("V096", "cancel-approve")
})

test("PG-054-T015 note creation and revision", async (t) => {
  const f = await fixture(t)
  const project = f.assignedA
  const foreignNote = await f.prisma.projectNote.create({
    data: {
      projectId: f.assignedB.id,
      createdById: f.staffA.id,
      revisions: {
        create: {
          revision: 1,
          content: "Foreign synthetic note",
          authorId: f.staffA.id,
          status: "APPROVED",
        },
      },
    },
  })
  const submit = (actor: string, content: string, noteId?: string) =>
    f.read("ungrouped-project:" + project.id, actor, {
      suffix:
        "/projects/" +
        project.id +
        "/notes" +
        (noteId ? "/" + noteId + "/revisions" : ""),
      method: "POST",
      body: { content },
    })
  let noteId = ""
  const record = async (variant: string, number: number, content: string) => {
    await t.test(variant, async () => {
      const before = await protectedSnapshot(f.db)
      const response = await submit(f.staffA.id, content, noteId || undefined)
      assert.equal(response.status, 201, await response.text())
      const after = await protectedSnapshot(f.db)
      const revision = after.ProjectNoteRevision.filter(
        (r) => !before.ProjectNoteRevision.some(({ id }) => id === r.id),
      )
      assert.equal(revision.length, 1)
      const saved = revision[0]
      if (!noteId) noteId = String(saved.noteId)
      assert.deepEqual(
        [
          saved.noteId,
          saved.revision,
          saved.content,
          saved.authorId,
          saved.status,
          saved.clientVisible,
        ],
        [noteId, number, content.trim(), f.staffA.id, "SUBMITTED", false],
      )
      const note = after.ProjectNote.find(({ id }) => id === noteId)!
      assert.deepEqual(
        [note.projectId, note.createdById],
        [project.id, f.staffA.id],
      )
      const event = after.WorkflowEvent.filter(
        (r) => !before.WorkflowEvent.some(({ id }) => id === r.id),
      )
      assert.deepEqual(
        event.map(({ requestId, entityId, actorId, type }) => [
          requestId,
          entityId,
          actorId,
          type,
        ]),
        [[project.requestId, saved.id, f.staffA.id, "PROJECT_NOTE_SUBMITTED"]],
      )
      const oldNote = before.ProjectNote.find(({ id }) => id === noteId)
      if (oldNote)
        assert.deepEqual(note, { ...oldNote, updatedAt: note.updatedAt })
      const oldProject = before.Project.find(({ id }) => id === project.id)!
      const newProject = after.Project.find(({ id }) => id === project.id)!
      assert.deepEqual(newProject, {
        ...oldProject,
        updatedAt: newProject.updatedAt,
      })
      assert.deepEqual(
        {
          ...after,
          Project: after.Project.map((row) =>
            row.id === project.id ? oldProject : row,
          ),
          ProjectNote: after.ProjectNote.flatMap((row) =>
            row.id !== noteId ? [row] : oldNote ? [oldNote] : [],
          ),
          ProjectNoteRevision: after.ProjectNoteRevision.filter(
            (row) => row.id !== saved.id,
          ),
          WorkflowEvent: after.WorkflowEvent.filter(
            (row) => !event.includes(row),
          ),
        },
        before,
      )
      t.diagnostic(
        JSON.stringify({
          variant,
          actor: f.staffA.id,
          note,
          revision,
          event,
          protectedState: "equal after expected deltas",
          linkedVariant: "V102",
        }),
      )
    })
  }
  await record("V097", 1, "  Synthetic note  ")
  if (noteId) {
    await f.prisma.projectNoteRevision.updateMany({
      where: { noteId },
      data: { status: "APPROVED" },
    })
    await record("V098", 2, "Synthetic revision")
  }
  for (const [variant, actor, content, target, expected] of [
    ["V099", f.staffA.id, "Synthetic foreign edit", foreignNote.id, 404],
    ["V100", "pg054-staff-b", "Synthetic unauthorized note", undefined, 404],
    ["V101", f.staffA.id, " ", undefined, 400],
  ] as const) {
    await t.test(variant, async () => {
      const before = await protectedSnapshot(f.db)
      const response = await submit(actor, content, target)
      const body = await response.text()
      assert.deepEqual(await protectedSnapshot(f.db), before)
      assert.equal(response.status, expected, body)
      t.diagnostic(
        JSON.stringify({
          variant,
          actor,
          content,
          target,
          expected,
          actual: response.status,
          body,
          protectedState: "equal",
        }),
      )
    })
  }
})

test("PG-054-T016 note decisions", async (t) => {
  const f = await fixture(t)
  const project = f.assignedA
  const lead = f.staffA.id
  const head = f.headA.id
  await f.prisma.projectStaff.updateMany({
    where: { projectId: project.id },
    data: { isTeamLead: true },
  })
  const makeNote = async (id: string, authorId: string) =>
    f.prisma.projectNote.create({
      data: {
        id,
        projectId: project.id,
        createdById: authorId,
        revisions: {
          create: {
            id: id + "-revision",
            revision: 1,
            content: "Synthetic decision",
            authorId,
          },
        },
      },
    })
  const note = await makeNote("pg054-decision", lead)
  const other = await makeNote("pg054-other-decision", head)
  await f.prisma.projectNoteRevision.update({
    where: { id: note.id + "-revision" },
    data: {
      status: "APPROVED",
      clientVisible: true,
      publishedById: head,
      publishedAt: new Date("2026-01-01"),
    },
  })
  const revision = await f.prisma.projectNoteRevision.create({
    data: {
      id: "pg054-revision-two",
      noteId: note.id,
      revision: 2,
      content: "Synthetic newer note",
      authorId: lead,
    },
  })
  const submit = (
    actor: string,
    noteId: string,
    revisionId: string,
    operation: string,
    body?: unknown,
  ) =>
    f.read("ungrouped-project:" + project.id, actor, {
      suffix:
        "/projects/" +
        project.id +
        "/notes/" +
        noteId +
        "/revisions/" +
        revisionId +
        "/" +
        operation,
      method: operation === "review" ? "PATCH" : "POST",
      body,
    })
  const deny = async (
    variant: string,
    actor: string,
    noteId: string,
    revisionId: string,
    operation: string,
    expected: number,
    body?: unknown,
  ) => {
    await t.test(variant, async () => {
      const before = await protectedSnapshot(f.db)
      const response = await submit(actor, noteId, revisionId, operation, body)
      const observed = await response.text()
      assert.deepEqual(await protectedSnapshot(f.db), before)
      assert.equal(response.status, expected, observed)
      t.diagnostic(
        JSON.stringify({
          variant,
          actor,
          noteId,
          revisionId,
          operation,
          expected,
          observed,
          protectedState: "equal",
        }),
      )
    })
  }
  const approve = { action: "APPROVE", clientVisible: true }
  await deny(
    "V104",
    lead,
    note.id,
    other.id + "-revision",
    "review",
    404,
    approve,
  )
  await deny("V108", f.headB.id, note.id, revision.id, "review", 404, approve)
  await deny("V195", lead, note.id, revision.id, "review", 403, {
    action: "REQUEST_REVISION",
    feedback: "Please revise",
  })
  await deny("V196", head, note.id, revision.id, "review", 403, approve)
  await deny("V197", lead, other.id, other.id + "-revision", "review", 400, {
    action: "REJECT",
    feedback: "Please revise",
    clientVisible: true,
  })

  const verifyMutation = async (
    variant: string,
    actor: string,
    operation: string,
    check: (
      before: Record<string, unknown>,
      after: Record<string, unknown>,
    ) => void,
    expectedEvents: string[][],
    body?: unknown,
  ) => {
    await t.test(variant, async (lane) => {
      const before = await protectedSnapshot(f.db)
      const response = await submit(
        actor,
        note.id,
        revision.id,
        operation,
        body,
      )
      assert.equal(response.status, 200, await response.text())
      const after = await protectedSnapshot(f.db)
      const previous = before.ProjectNoteRevision.find(
        ({ id }) => id === revision.id,
      )!
      const saved = after.ProjectNoteRevision.find(
        ({ id }) => id === revision.id,
      )!
      check(previous, saved)
      const oldPublication = before.ProjectNoteRevision.find(
        ({ id }) => id === note.id + "-revision",
      )!
      const publication = after.ProjectNoteRevision.find(
        ({ id }) => id === oldPublication.id,
      )!
      if (operation === "review") {
        await lane.test("V193", () =>
          assert.deepEqual(
            [saved.clientVisible, saved.publishedById],
            [true, actor],
          ),
        )
        await lane.test("V194", () =>
          assert.deepEqual(publication, {
            ...oldPublication,
            clientVisible: false,
            supersededAt: saved.reviewedAt,
            supersededByRevisionId: revision.id,
          }),
        )
      } else {
        assert.deepEqual(publication, oldPublication)
      }
      const events = after.WorkflowEvent.filter(
        (row) => !before.WorkflowEvent.some(({ id }) => id === row.id),
      )
      assert.deepEqual(
        events
          .map(({ actorId, requestId, entityId, type, internal }) => {
            assert.deepEqual(
              [actorId, requestId, internal],
              [actor, project.requestId, true],
            )
            return [String(entityId), String(type)]
          })
          .sort(),
        expectedEvents.sort(),
      )
      for (const [table, id] of [
        ["Project", project.id],
        ["ProjectNote", note.id],
      ]) {
        const old = before[table].find((row) => row.id === id)!
        const current = after[table].find((row) => row.id === id)!
        assert.deepEqual(current, { ...old, updatedAt: current.updatedAt })
        after[table] = after[table].map((row) => (row.id === id ? old : row))
      }
      assert.deepEqual(
        {
          ...after,
          WorkflowEvent: after.WorkflowEvent.filter(
            (row) => !events.includes(row),
          ),
          ProjectNoteRevision: after.ProjectNoteRevision.map((row) =>
            row.id === saved.id
              ? previous
              : row.id === publication.id
                ? oldPublication
                : row,
          ),
        },
        before,
      )
      t.diagnostic(
        JSON.stringify({
          variant,
          actor,
          operation,
          noteId: note.id,
          saved,
          publication,
          events,
          protectedState: "equal after expected deltas",
        }),
      )
    })
  }
  await verifyMutation(
    "V105",
    lead,
    "escalate",
    (before, after) => {
      assert.ok(after.escalatedAt)
      assert.deepEqual(after, {
        ...before,
        status: "ESCALATED",
        escalatedAt: after.escalatedAt,
      })
    },
    [[revision.id, "PROJECT_NOTE_ESCALATED"]],
  )
  await verifyMutation(
    "V103",
    head,
    "review",
    (before, after) => {
      assert.ok(after.reviewedAt)
      assert.deepEqual(after, {
        ...before,
        status: "APPROVED",
        reviewedById: head,
        reviewedAt: after.reviewedAt,
        publishedById: head,
        publishedAt: after.reviewedAt,
        clientVisible: true,
      })
    },
    [
      [revision.id, "PROJECT_NOTE_APPROVED"],
      [revision.id, "PROJECT_NOTE_PUBLISHED"],
      [note.id + "-revision", "PROJECT_NOTE_PUBLICATION_SUPERSEDED"],
    ],
    approve,
  )
  await verifyMutation(
    "V106",
    head,
    "unpublish",
    (before, after) => {
      assert.ok(after.unpublishedAt)
      assert.deepEqual(after, {
        ...before,
        clientVisible: false,
        unpublishedById: head,
        unpublishedAt: after.unpublishedAt,
      })
    },
    [[revision.id, "PROJECT_NOTE_UNPUBLISHED"]],
  )
  await deny("V107", head, note.id, revision.id, "unpublish", 409)
})

test("PG-054-T017 deliverable metadata and review", async (t) => {
  const f = await fixture(t)
  const project = f.assignedA
  assert.ok(project.requestId)
  const head = f.headA.id
  const uploader = f.staffA.id
  const bytes = Buffer.from("PG-054 review fixture")
  for (const id of [
    "metadata",
    "deliver-approve",
    "deliver-reject",
    "deliver-escalate",
  ]) {
    await f.prisma.projectMilestone.create({
      data: { id, projectId: project.id, title: id },
    })
    if (id === "metadata") continue
    const file = await f.prisma.workflowFile.create({
      data: {
        id: id + "-file",
        requestId: project.requestId,
        uploaderId: uploader,
        uploadId: id,
        name: "synthetic.txt",
        mimeType: "text/plain",
        data: bytes,
        size: bytes.length,
        sha256: createHash("sha256").update(bytes).digest("hex"),
        clientVisible: false,
      },
    })
    await f.prisma.projectMilestone.update({
      where: { id },
      data: { workflowFileId: file.id, deliveryStatus: "IN_REVIEW" },
    })
    await f.prisma.projectDeliverableSubmission.create({
      data: {
        id: id + "-submission",
        milestoneId: id,
        workflowFileId: file.id,
        submittedById: uploader,
        version: 1,
        status: "IN_REVIEW",
      },
    })
  }
  await f.prisma.projectMilestone.create({
    data: {
      id: "other-milestone",
      projectId: "pg054-project-a-unassigned",
      title: "Other project sentinel",
    },
  })
  const submit = (
    id: string,
    operation: string,
    actor: string,
    body?: unknown,
  ) =>
    f.read("ungrouped-project:" + project.id, actor, {
      suffix:
        "/projects/" +
        project.id +
        "/deliverables/" +
        id +
        (operation ? "/" + operation : ""),
      method: operation ? "POST" : "PATCH",
      body,
    })
  for (const [variant, id, operation, status, body] of [
    ["V110", "other-milestone", "", 404, { title: "Foreign metadata" }],
    ["V115", "deliver-approve", "send", 403, undefined],
  ] as const) {
    await t.test(variant, async () => {
      const before = await protectedSnapshot(f.db)
      const response = await submit(id, operation, head, body)
      const observed = await response.text()
      assert.deepEqual(await protectedSnapshot(f.db), before)
      assert.equal(response.status, status, observed)
      t.diagnostic(
        JSON.stringify({
          variant,
          actor: head,
          id,
          operation,
          status,
          observed,
          protectedState: "equal",
        }),
      )
    })
  }
  const lane = async (
    variant: string,
    id: string,
    operation: string,
    actor: string,
    event: string,
    audit: string | null,
    body?: unknown,
  ) => {
    await t.test(variant, async () => {
      const before = await protectedSnapshot(f.db)
      const response = await submit(id, operation, actor, body)
      assert.equal(response.status, 200, await response.text())
      const after = await protectedSnapshot(f.db)
      const deltas = <T extends keyof typeof after>(table: T) =>
        after[table].filter(
          (row) => !before[table].some(({ id }) => row.id === id),
        )
      const previous = before.ProjectMilestone.find((row) => row.id === id)!
      const milestone = after.ProjectMilestone.find((row) => row.id === id)!
      const revisionBefore = before.ProjectDeliverableSubmission.find(
        (row) => row.milestoneId === id,
      )
      const revision = after.ProjectDeliverableSubmission.find(
        (row) => row.milestoneId === id,
      )
      const events = deltas("WorkflowEvent")
      const audits = deltas("ProjectManagementLog")
      assert.deepEqual(
        events.map(({ actorId, requestId, entityId, type }) => [
          actorId,
          requestId,
          entityId,
          type,
        ]),
        [
          [
            actor,
            project.requestId,
            operation === "send" ? id + "-file" : id,
            event,
          ],
        ],
      )
      assert.deepEqual(
        audits.map(({ actorId, projectId, targetId, event }) => [
          actorId,
          projectId,
          targetId,
          event,
        ]),
        audit ? [[actor, project.id, id, audit]] : [],
      )
      const priorProject = before.Project.find((row) => row.id === project.id)!
      const updatedProject = after.Project.find((row) => row.id === project.id)!
      assert.deepEqual(updatedProject, {
        ...priorProject,
        updatedAt: updatedProject.updatedAt,
      })
      if (!operation) {
        assert.deepEqual(milestone, {
          ...previous,
          title: "Renamed synthetic deliverable",
          description: "Description",
          expectedFileType: "text/plain",
          updatedAt: milestone.updatedAt,
        })
      } else if (operation === "approve" || operation === "reject") {
        const status = operation === "approve" ? "APPROVED" : "REJECTED"
        const reason =
          operation === "approve" ? null : "Revise the synthetic attachment"
        assert.ok(milestone.reviewedAt)
        assert.deepEqual(milestone, {
          ...previous,
          deliveryStatus: status,
          rejectionReason: reason,
          reviewedAt: milestone.reviewedAt,
          reviewedById: actor,
          updatedAt: milestone.updatedAt,
        })
        assert.deepEqual(revision, {
          ...revisionBefore,
          status,
          feedback: reason,
          reviewedById: actor,
          reviewedAt: milestone.reviewedAt,
          updatedAt: revision?.updatedAt,
        })
      } else if (operation === "escalate") {
        assert.deepEqual(milestone, previous)
        assert.ok(revision?.escalatedAt)
        assert.deepEqual(revision, {
          ...revisionBefore,
          status: "ESCALATED",
          escalatedAt: revision.escalatedAt,
          updatedAt: revision.updatedAt,
        })
      } else {
        assert.ok(milestone.sentToClientAt)
        assert.deepEqual(milestone, {
          ...previous,
          deliveryStatus: "SENT_TO_CLIENT",
          sentToClientById: actor,
          sentToClientAt: milestone.sentToClientAt,
          updatedAt: milestone.updatedAt,
        })
        assert.deepEqual(revision, {
          ...revisionBefore,
          status: "SENT_TO_CLIENT",
          updatedAt: revision?.updatedAt,
        })
        const file = after.WorkflowFile.find((row) => row.id === id + "-file")!
        assert.deepEqual(file, {
          ...before.WorkflowFile.find((row) => row.id === file.id),
          clientVisible: true,
        })
      }
      t.diagnostic(
        JSON.stringify({
          variant,
          actor,
          id,
          operation,
          milestone,
          revision,
          events,
          audits,
          status: 200,
        }),
      )
      if (operation === "send") {
        const messages = deltas("ProjectMessage")
        const notifications = deltas("WorkflowNotification")
        assert.deepEqual(
          messages.map(
            ({ projectId, senderId, body, clientVisible, deliverable }) => [
              projectId,
              senderId,
              body,
              clientVisible,
              deliverable,
            ],
          ),
          [
            [
              project.id,
              actor,
              "Shared a deliverable.",
              true,
              {
                id,
                title: previous.title,
                fileId: id + "-file",
                fileName: "synthetic.txt",
                kind: "delivery",
              },
            ],
          ],
        )
        assert.deepEqual(notifications, [])
        assert.equal(events[0].internal, false)
        const workflowBefore = before.RequestWorkflow.find(
          (row) => row.requestId === project.requestId,
        )!
        const workflow = after.RequestWorkflow.find(
          (row) => row.requestId === project.requestId,
        )!
        assert.deepEqual(workflow, {
          ...workflowBefore,
          version: Number(workflowBefore.version) + 1,
          updatedAt: workflow.updatedAt,
        })
        const requestBefore = before.ServiceRequest.find(
          (row) => row.id === project.requestId,
        )!
        const request = after.ServiceRequest.find(
          (row) => row.id === project.requestId,
        )!
        assert.deepEqual(request, {
          ...requestBefore,
          updatedAt: request.updatedAt,
        })
        after.RequestWorkflow = after.RequestWorkflow.map((row) =>
          row.requestId === project.requestId ? workflowBefore : row,
        )
        for (const snapshot of [before, after]) {
          snapshot.RequestWorkflow.sort((left, right) =>
            String(left.requestId).localeCompare(String(right.requestId)),
          )
        }
        after.ServiceRequest = after.ServiceRequest.map((row) =>
          row.id === project.requestId ? requestBefore : row,
        )
        after.WorkflowFile = after.WorkflowFile.map((row) =>
          row.id === id + "-file" ? { ...row, clientVisible: false } : row,
        )
        after.ProjectMessage = after.ProjectMessage.filter(
          (row) => !messages.includes(row),
        )
        t.diagnostic(
          JSON.stringify({
            variant,
            workflow,
            request,
            messages,
            notifications,
          }),
        )
      }
      assert.deepEqual(
        {
          ...after,
          Project: after.Project.map((row) =>
            row.id === project.id ? priorProject : row,
          ),
          ProjectMilestone: after.ProjectMilestone.map((row) =>
            row.id === id ? previous : row,
          ),
          ProjectDeliverableSubmission: after.ProjectDeliverableSubmission.map(
            (row) => (row.id === revision?.id ? revisionBefore : row),
          ),
          WorkflowEvent: after.WorkflowEvent.filter(
            (row) => !events.includes(row),
          ),
          ProjectManagementLog: after.ProjectManagementLog.filter(
            (row) => !audits.includes(row),
          ),
        },
        before,
      )
    })
  }
  await lane(
    "V109",
    "metadata",
    "",
    head,
    "PROJECT_DELIVERABLE_UPDATED",
    "DELIVERABLE_UPDATED",
    {
      title: " Renamed synthetic deliverable ",
      description: " Description ",
      expectedFileType: "text/plain",
      deliveryStatus: "SENT_TO_CLIENT",
    },
  )
  await lane(
    "V111",
    "deliver-approve",
    "approve",
    head,
    "PROJECT_DELIVERABLE_APPROVED",
    "DELIVERABLE_APPROVED",
  )
  await lane(
    "V112",
    "deliver-reject",
    "reject",
    head,
    "PROJECT_DELIVERABLE_REJECTED",
    "DELIVERABLE_REJECTED",
    { reason: "Revise the synthetic attachment" },
  )
  await lane(
    "V114",
    "deliver-approve",
    "send",
    uploader,
    "PROJECT_DELIVERABLE_SENT_TO_CLIENT",
    "DELIVERABLE_SHARED",
  )
  await f.prisma.projectStaff.updateMany({
    where: { projectId: project.id },
    data: { isTeamLead: true },
  })
  await lane(
    "V113",
    "deliver-escalate",
    "escalate",
    uploader,
    "PROJECT_DELIVERABLE_ESCALATED",
    null,
  )
})

test("PG-054-T018 attachment lifecycle", async (t) => {
  const connect = PrismaPg.prototype.connect
  const sql: string[] = []
  PrismaPg.prototype.connect = async function () {
    const adapter = await connect.call(this)
    const start = adapter.startTransaction.bind(adapter)
    adapter.startTransaction = async (...args) => {
      const tx = await start(...args)
      const query = tx.queryRaw.bind(tx)
      tx.queryRaw = (input) => {
        if (/"WorkflowFile"/i.test(input.sql)) sql.push(input.sql)
        return query(input)
      }
      return tx
    }
    return adapter
  }
  t.after(() => {
    PrismaPg.prototype.connect = connect
  })
  const f = await fixture(t)
  const project = f.assignedA
  assert.ok(project.requestId)
  const actor = f.staffA.id
  const head = f.headA.id
  const bytes = Buffer.from("PG-054 synthetic attachment\n")
  const older = Buffer.from("PG-054 historical attachment\n")
  const digest = (content: Buffer) =>
    createHash("sha256").update(content).digest("hex")
  const id = "pg054-attachment"
  await f.prisma.projectMilestone.createMany({
    data: [
      { id, projectId: project.id, title: "Synthetic attachment" },
      {
        id: "pg054-other-milestone",
        projectId: project.id,
        title: "Other attachment",
      },
    ],
  })
  for (const [milestoneId, submissionId] of [
    [id, "pg054-old"],
    ["pg054-other-milestone", "pg054-other-submission"],
  ]) {
    const file = await f.prisma.workflowFile.create({
      data: {
        id: submissionId + "-file",
        requestId: project.requestId,
        uploaderId: actor,
        uploadId: submissionId,
        name: submissionId + ".txt",
        mimeType: "text/plain",
        size: older.length,
        data: older,
        sha256: digest(older),
        clientVisible: false,
      },
    })
    await f.prisma.projectDeliverableSubmission.create({
      data: {
        id: submissionId,
        milestoneId,
        workflowFileId: file.id,
        submittedById: actor,
        status: "WITHDRAWN",
        version: 1,
      },
    })
  }
  const base = "/projects/" + project.id + "/deliverables/" + id
  const request = (
    suffix: string,
    method = "GET",
    user = actor,
    body?: unknown,
  ) =>
    f.read("ungrouped-project:" + project.id, user, {
      suffix: base + suffix,
      method,
      body,
    })
  const payload = {
    name: "synthetic note.txt",
    mimeType: "text/plain",
    uploadId: "05400000-0000-4000-8000-000000000018",
    content: bytes.toString("base64"),
    note: "Synthetic attachment note",
  }
  const deny = async (
    variant: string,
    expected: number,
    suffix: string,
    method: string,
    user: string,
    body?: unknown,
  ) => {
    await t.test(variant, async () => {
      const before = await protectedSnapshot(f.db)
      sql.length = 0
      const response = await request(suffix, method, user, body)
      const observed = await response.text()
      assert.deepEqual(await protectedSnapshot(f.db), before)
      assert.equal(response.status, expected, observed)
      assert.ok(
        !sql.some((query) => /INSERT\s+INTO/i.test(query)),
        JSON.stringify(sql),
      )
      for (const query of sql.filter((statement) =>
        /\."data"/i.test(statement),
      )) {
        // An empty Prisma relation emits IN (NULL), which cannot select a byte row.
        assert.match(
          query,
          /WHERE "public"\."WorkflowFile"\."id" IN \(NULL\) OFFSET \$1$/i,
        )
      }
      t.diagnostic(
        JSON.stringify({
          variant,
          user,
          suffix,
          method,
          status: response.status,
          observed,
          fileQueries: sql,
          protectedState: "equal",
        }),
      )
    })
  }
  await deny("V117", 400, "/attachment", "POST", actor, {
    ...payload,
    content: "?",
  })
  await deny(
    "V120 foreign version under another milestone",
    404,
    "/submissions/pg054-other-submission/attachment",
    "GET",
    actor,
  )
  await deny(
    "V120 foreign actor for matching milestone and version",
    404,
    "/submissions/pg054-old/attachment",
    "GET",
    f.headB.id,
  )
  await deny("V200", 403, "/attachment", "POST", head, payload)
  let currentFile = ""
  const changed = (
    before: Record<string, Record<string, unknown>[]>,
    after: Record<string, Record<string, unknown>[]>,
    table: string,
  ) =>
    after[table].filter((row) => !before[table].some(({ id }) => row.id === id))
  await t.test("V116", async () => {
    const before = await protectedSnapshot(f.db)
    const response = await request("/attachment", "POST", actor, payload)
    assert.equal(response.status, 201, await response.text())
    const after = await protectedSnapshot(f.db)
    const files = changed(before, after, "WorkflowFile")
    assert.equal(files.length, 1)
    currentFile = String(files[0].id)
    const result = await f.db.query(
      'SELECT id, name, "mimeType", size, sha256, encode(data, \'hex\') AS hex FROM "WorkflowFile" WHERE id = $1',
      [currentFile],
    )
    assert.deepEqual(result.rows, [
      {
        id: currentFile,
        name: payload.name,
        mimeType: payload.mimeType,
        size: bytes.length,
        sha256: digest(bytes),
        hex: bytes.toString("hex"),
      },
    ])
    assert.deepEqual(
      changed(before, after, "ProjectDeliverableSubmission").map(
        ({
          milestoneId,
          workflowFileId,
          version,
          submittedById,
          note,
          status,
        }) => [
          milestoneId,
          workflowFileId,
          version,
          submittedById,
          note,
          status,
        ],
      ),
      [[id, currentFile, 2, actor, payload.note, "IN_REVIEW"]],
    )
    assert.deepEqual(
      changed(before, after, "ProjectMessage").map(
        ({
          senderId,
          projectId,
          clientMessageId,
          body,
          clientVisible,
          deliverable,
        }) => [
          senderId,
          projectId,
          clientMessageId,
          body,
          clientVisible,
          deliverable,
        ],
      ),
      [
        [
          actor,
          project.id,
          payload.uploadId,
          payload.note,
          false,
          {
            id,
            title: "Synthetic attachment",
            fileId: currentFile,
            fileName: payload.name,
            kind: "submission",
            sha256: digest(bytes),
          },
        ],
      ],
    )
    assert.deepEqual(
      changed(before, after, "WorkflowEvent").map(
        ({ actorId, requestId, entityId, type }) => [
          actorId,
          requestId,
          entityId,
          type,
        ],
      ),
      [[actor, project.requestId, id, "PROJECT_DELIVERABLE_UPLOADED"]],
    )
    assert.deepEqual(
      changed(before, after, "ProjectManagementLog").map(
        ({ actorId, projectId, targetId, event }) => [
          actorId,
          projectId,
          targetId,
          event,
        ],
      ),
      [[actor, project.id, id, "ATTACHMENT_ADDED"]],
    )
    const milestone = after.ProjectMilestone.find((row) => row.id === id)!
    const priorMilestone = before.ProjectMilestone.find((row) => row.id === id)!
    assert.deepEqual(milestone, {
      ...priorMilestone,
      deliveryStatus: "IN_REVIEW",
      workflowFileId: currentFile,
      updatedAt: milestone.updatedAt,
    })
    const prior = before.Project.find((row) => row.id === project.id)!
    const persisted = after.Project.find((row) => row.id === project.id)!
    assert.deepEqual(persisted, { ...prior, updatedAt: persisted.updatedAt })
    after.Project = after.Project.map((row) =>
      row.id === project.id ? prior : row,
    )
    after.ProjectMilestone = after.ProjectMilestone.map((row) =>
      row.id === id ? priorMilestone : row,
    )
    for (const table of [
      "WorkflowFile",
      "ProjectDeliverableSubmission",
      "ProjectMessage",
      "WorkflowEvent",
      "ProjectManagementLog",
    ]) {
      after[table] = after[table].filter(
        (row) => !changed(before, after, table).includes(row),
      )
    }
    assert.deepEqual(after, before)
    t.diagnostic(
      JSON.stringify({
        variant: "V116",
        actor,
        id,
        status: 201,
        file: result.rows,
        milestone,
        protectedState: "equal after expected deltas",
      }),
    )
  })
  await deny("V198", 201, "/attachment", "POST", actor, payload)
  await deny("V199", 409, "/attachment", "POST", actor, {
    ...payload,
    content: older.toString("base64"),
  })
  await deny("V122", 403, "/attachment", "DELETE", head)
  for (const [variant, suffix, expected, name] of [
    ["V118", "/attachment", bytes, payload.name],
    ["V119", "/submissions/pg054-old/attachment", older, "pg054-old.txt"],
  ] as const) {
    await t.test(variant, async (lane) => {
      const before = await protectedSnapshot(f.db)
      const response = await request(suffix)
      assert.equal(response.status, 200)
      const received = Buffer.from(await response.arrayBuffer())
      assert.deepEqual(received, expected)
      assert.equal(digest(received), digest(expected))
      await lane.test("V201 defensive headers", () => {
        assert.equal(
          response.headers.get("content-type"),
          "text/plain; charset=utf-8",
        )
        assert.equal(
          response.headers.get("content-length"),
          String(expected.length),
        )
        assert.equal(response.headers.get("x-content-type-options"), "nosniff")
        assert.equal(
          response.headers.get("content-security-policy"),
          "sandbox; default-src 'none'",
        )
        assert.equal(
          response.headers.get("content-disposition"),
          "attachment; filename=\"download.txt\"; filename*=UTF-8''" +
            encodeURIComponent(name),
        )
      })
      assert.deepEqual(await protectedSnapshot(f.db), before)
      t.diagnostic(
        JSON.stringify({
          variant,
          actor,
          suffix,
          status: response.status,
          sha256: digest(received),
          headers: Object.fromEntries(response.headers),
          protectedState: "equal",
        }),
      )
    })
  }
  await t.test("V121", async () => {
    const before = await protectedSnapshot(f.db)
    const response = await request("/attachment", "DELETE")
    assert.equal(response.status, 200, await response.text())
    const after = await protectedSnapshot(f.db)
    const milestone = after.ProjectMilestone.find((row) => row.id === id)!
    const oldMilestone = before.ProjectMilestone.find((row) => row.id === id)!
    assert.deepEqual(milestone, {
      ...oldMilestone,
      workflowFileId: null,
      deliveryStatus: "NOT_SUBMITTED",
      updatedAt: milestone.updatedAt,
    })
    const revision = after.ProjectDeliverableSubmission.find(
      (row) => row.workflowFileId === currentFile,
    )!
    const oldRevision = before.ProjectDeliverableSubmission.find(
      (row) => row.id === revision.id,
    )!
    assert.deepEqual(revision, {
      ...oldRevision,
      status: "WITHDRAWN",
      updatedAt: revision.updatedAt,
    })
    const events = changed(before, after, "WorkflowEvent")
    const audits = changed(before, after, "ProjectManagementLog")
    assert.deepEqual(
      events.map(({ actorId, entityId, type }) => [actorId, entityId, type]),
      [[actor, id, "PROJECT_DELIVERABLE_REMOVED"]],
    )
    assert.deepEqual(
      audits.map(({ actorId, projectId, targetId, event }) => [
        actorId,
        projectId,
        targetId,
        event,
      ]),
      [[actor, project.id, id, "ATTACHMENT_REMOVED"]],
    )
    const prior = before.Project.find((row) => row.id === project.id)!
    const persisted = after.Project.find((row) => row.id === project.id)!
    assert.deepEqual(persisted, { ...prior, updatedAt: persisted.updatedAt })
    assert.deepEqual(
      {
        ...after,
        Project: after.Project.map((row) =>
          row.id === project.id ? prior : row,
        ),
        ProjectMilestone: after.ProjectMilestone.map((row) =>
          row.id === id ? oldMilestone : row,
        ),
        ProjectDeliverableSubmission: after.ProjectDeliverableSubmission.map(
          (row) => (row.workflowFileId === currentFile ? oldRevision : row),
        ),
        WorkflowEvent: after.WorkflowEvent.filter(
          (row) => !events.includes(row),
        ),
        ProjectManagementLog: after.ProjectManagementLog.filter(
          (row) => !audits.includes(row),
        ),
      },
      before,
    )
    t.diagnostic(
      JSON.stringify({
        variant: "V121",
        actor,
        milestone,
        revision,
        events,
        audits,
        protectedState: "equal after expected deltas",
      }),
    )
  })
})

test("PG-054-T008 task creation", async (t) => {
  const f = await fixture(t)
  const project = f.assignedA
  const identity = "ungrouped-project:" + project.id
  const phase = { id: "pg054-phase", title: "Delivery", tasks: [] }
  await f.prisma.project.update({
    where: { id: project.id },
    data: { workPlan: { phases: [phase] } },
  })
  await f.prisma.project.update({
    where: { id: "pg054-project-a-unassigned" },
    data: { workPlan: { phases: [{ ...phase, id: "pg054-other-phase" }] } },
  })
  const submit = (actor: string, phaseId: string, title: string) =>
    f.read(identity, actor, {
      suffix: "/projects/" + project.id + "/tasks",
      method: "POST",
      body: { phaseId, title },
    })
  await t.test("V055", async () => {
    const before = await protectedSnapshot(f.db)
    const response = await submit(f.headA.id, phase.id, "  Synthetic task  ")
    assert.equal(response.status, 200, await response.text())
    const after = await protectedSnapshot(f.db)
    const previous = before.Project.find((row) => row.id === project.id)!
    const persisted = after.Project.find((row) => row.id === project.id)!
    const saved = persisted.workPlan as {
      phases: { tasks: { id: string }[] }[]
    }
    const id = saved.phases[0].tasks[0].id
    assert.match(id, /^[0-9a-f-]{36}$/)
    assert.deepEqual(persisted, {
      ...previous,
      updatedAt: persisted.updatedAt,
      workPlan: {
        phases: [
          {
            ...phase,
            tasks: [
              {
                id,
                title: "Synthetic task",
                role: "Project team",
                status: "NOT_STARTED",
              },
            ],
          },
        ],
      },
    })
    const newRows = (table: string) =>
      after[table].filter(
        (row) => !before[table].some(({ id }) => row.id === id),
      )
    const events = newRows("WorkflowEvent")
    const audits = newRows("ProjectManagementLog")
    assert.deepEqual(
      events.map(({ actorId, requestId, entityId, type }) => [
        actorId,
        requestId,
        entityId,
        type,
      ]),
      [[f.headA.id, project.requestId, project.id, "WORKSPACE_TASK_ADDED"]],
    )
    assert.deepEqual(
      audits.map(({ actorId, projectId, targetId, event, outcome }) => [
        actorId,
        projectId,
        targetId,
        event,
        outcome,
      ]),
      [[f.headA.id, project.id, id, "TASK_ADDED", "SUCCESS"]],
    )
    after.Project = after.Project.map((row) =>
      row.id === project.id ? previous : row,
    )
    after.WorkflowEvent = after.WorkflowEvent.filter(
      (row) => row.id !== events[0].id,
    )
    after.ProjectManagementLog = after.ProjectManagementLog.filter(
      (row) => row.id !== audits[0].id,
    )
    assert.deepEqual(after, before)
    t.diagnostic(
      JSON.stringify({
        variant: "V055",
        actor: f.headA.id,
        status: 200,
        persisted,
        events,
        audits,
        protectedState: "equal after expected deltas",
      }),
    )
  })
  const denied = async (
    variant: string,
    actor: string,
    phaseId: string,
    title: string,
    expected: number,
  ) => {
    await t.test(variant, async () => {
      const before = await protectedSnapshot(f.db)
      const response = await submit(actor, phaseId, title)
      const observed = await response.text()
      assert.equal(response.status, expected, observed)
      assert.deepEqual(await protectedSnapshot(f.db), before)
      t.diagnostic(
        JSON.stringify({
          variant,
          actor,
          phaseId,
          title,
          status: response.status,
          observed,
          protectedState: "equal",
        }),
      )
    })
  }
  await denied("V056", f.headA.id, "pg054-other-phase", "Synthetic task", 404)
  await denied("V058", f.headA.id, phase.id, " ", 400)
  await denied("V059", "pg054-staff-b", phase.id, "Synthetic task", 404)
  await denied(
    "Assigned staff cannot add tasks",
    f.staffA.id,
    phase.id,
    "Synthetic task",
    403,
  )
  await f.prisma.project.update({
    where: { id: project.id },
    data: {
      workPlan: {
        phases: [
          {
            ...phase,
            tasks: Array.from({ length: 50 }, (_, index) => ({
              id: "task-" + index,
              title: "Seed task " + index,
              role: "Project team",
              status: "NOT_STARTED",
            })),
          },
        ],
      },
    },
  })
  await denied("V057", f.headA.id, phase.id, "Task fifty-one", 400)
})

test("PG-054-T007 plan save and stale version", async (t) => {
  const connect = PrismaPg.prototype.connect
  let armed = false
  let injected = false
  PrismaPg.prototype.connect = async function () {
    const adapter = await connect.call(this)
    const start = adapter.startTransaction.bind(adapter)
    adapter.startTransaction = async (...args) => {
      const tx = await start(...args)
      const query = tx.queryRaw.bind(tx)
      tx.queryRaw = async (input) => {
        const result = await query(input)
        if (armed && /INSERT INTO .*"ProjectManagementLog"/i.test(input.sql)) {
          armed = false
          injected = true
          throw new Error("PG-054 injected after plan audit insert")
        }
        return result
      }
      return tx
    }
    return adapter
  }
  t.after(() => {
    PrismaPg.prototype.connect = connect
  })
  const f = await fixture(t)
  const project = f.assignedA
  const identity = "ungrouped-project:" + project.id
  const task = {
    id: "pg054-plan-task",
    title: "Synthetic review",
    role: "Reviewer",
    status: "NOT_STARTED",
  }
  const plan = {
    phases: [{ id: "pg054-plan-phase", title: "Delivery", tasks: [task] }],
  }
  const otherIdentity = "ungrouped-project:pg054-project-a-unassigned"
  const assignment = await f.prisma.projectStaff.findFirstOrThrow({
    where: { projectId: project.id },
  })
  const otherEmployee = await f.prisma.employee.findFirstOrThrow({
    where: { departmentId: f.departmentB.id },
  })
  const latest = async () => {
    const response = await f.read(identity, f.headA.id)
    assert.equal(response.status, 200)
    return ((await response.json()) as { workstreams: { updatedAt: string }[] })
      .workstreams[0].updatedAt
  }
  const put = (
    actor: string,
    expectedUpdatedAt: string,
    bodyPlan: unknown,
    target = identity,
  ) =>
    f.read(target, actor, {
      suffix: "/projects/" + project.id + "/plan",
      method: "PUT",
      body: { expectedUpdatedAt, plan: bodyPlan },
    })
  const initialVersion = await latest()
  const approvedPlan = {
    phases: [
      {
        ...plan.phases[0],
        tasks: [{ ...task, employeeId: assignment.employeeId }],
      },
    ],
  }
  const successful = async (
    variant: string,
    actor: string,
    version: string,
    nextPlan: unknown,
  ) => {
    await t.test(variant, async () => {
      const before = await protectedSnapshot(f.db)
      const response = await put(actor, version, nextPlan)
      assert.equal(response.status, 200, await response.text())
      const after = await protectedSnapshot(f.db)
      const oldProject = before.Project.find((row) => row.id === project.id)!
      const saved = after.Project.find((row) => row.id === project.id)!
      assert.deepEqual(saved, {
        ...oldProject,
        updatedAt: saved.updatedAt,
        workPlan: nextPlan,
      })
      const delta = (table: string) =>
        after[table].filter(
          ({ id }) => !before[table].some((row) => row.id === id),
        )
      const events = delta("WorkflowEvent")
      const logs = delta("ProjectManagementLog")
      assert.deepEqual(
        events.map(({ actorId, entityId, requestId, type }) => [
          actorId,
          entityId,
          requestId,
          type,
        ]),
        [[actor, project.id, project.requestId, "WORKSPACE_TASK_UPDATED"]],
      )
      assert.deepEqual(
        logs.map(({ actorId, projectId, event, outcome }) => [
          actorId,
          projectId,
          event,
          outcome,
        ]),
        [[actor, project.id, "PLAN_UPDATED", "SUCCESS"]],
      )
      after.Project = after.Project.map((row) =>
        row.id === project.id ? oldProject : row,
      )
      after.WorkflowEvent = after.WorkflowEvent.filter(
        (row) => row.id !== events[0].id,
      )
      after.ProjectManagementLog = after.ProjectManagementLog.filter(
        (row) => row.id !== logs[0].id,
      )
      assert.deepEqual(after, before)
      t.diagnostic(
        JSON.stringify({
          variant,
          actor,
          status: response.status,
          project: saved,
          events,
          logs,
          protectedState: "equal after expected deltas",
        }),
      )
    })
  }
  await successful("V047", f.headA.id, initialVersion, approvedPlan)
  const denied = async (
    variant: string,
    actor: string,
    status: number,
    version: string,
    nextPlan: unknown,
    target = identity,
  ) => {
    await t.test(variant, async () => {
      const before = await protectedSnapshot(f.db)
      const response = await put(actor, version, nextPlan, target)
      const observed = await response.text()
      assert.equal(response.status, status, observed)
      assert.deepEqual(await protectedSnapshot(f.db), before)
      t.diagnostic(
        JSON.stringify({
          variant,
          actor,
          target,
          status,
          observed,
          protectedState: "equal",
        }),
      )
    })
  }
  await denied("V048", f.headA.id, 409, initialVersion, plan)
  const beforeIndependentWrite = await latest()
  const independentPlan = {
    phases: [{ ...approvedPlan.phases[0], title: "Independent winner" }],
  }
  await f.db.query(
    'UPDATE "Project" SET "workPlan" = $1::jsonb, "updatedAt" = $2 WHERE id = $3',
    [JSON.stringify(independentPlan), "2032-01-01T00:00:00Z", project.id],
  )
  await denied("V189", f.headA.id, 409, beforeIndependentWrite, plan)
  await denied("V049", f.headA.id, 404, await latest(), plan, otherIdentity)
  await denied("V050", f.headA.id, 409, await latest(), {
    phases: [
      { ...plan.phases[0], tasks: [{ ...task, employeeId: otherEmployee.id }] },
    ],
  })
  const assignedEdit = {
    phases: [{ ...approvedPlan.phases[0], title: "Updated delivery" }],
  }
  await denied(
    "Assigned staff cannot save plans",
    f.staffA.id,
    403,
    await latest(),
    assignedEdit,
  )
  await f.prisma.projectStaff.update({
    where: { id: assignment.id },
    data: { isTeamLead: true },
  })
  await successful("V051", f.staffA.id, await latest(), assignedEdit)
  await denied("V052", f.staffA.id, 403, await latest(), plan)
  await t.test("V054", async () => {
    const version = await latest()
    const before = await protectedSnapshot(f.db)
    armed = true
    const response = await put(f.headA.id, version, plan)
    armed = false
    assert.equal(response.status, 500)
    assert.equal(injected, true)
    const correlationId = response.headers.get("x-correlation-id")
    assert.ok(correlationId)
    // The error handler records incidents asynchronously after the response.
    for (let attempt = 0; attempt < 40; attempt++) {
      const readback = await f.db.query(
        'SELECT id FROM "ProjectManagementLog" WHERE "correlationId" = $1',
        [correlationId],
      )
      if (readback.rows.length) break
      await new Promise((resolve) => setTimeout(resolve, 25))
    }
    const after = await protectedSnapshot(f.db)
    const incident = after.ProjectManagementLog.filter(
      (row) => row.correlationId === correlationId,
    )
    assert.deepEqual(
      incident.map(({ event, outcome, actorId, status }) => [
        event,
        outcome,
        actorId,
        status,
      ]),
      [["API_FAILURE", "FAILURE", f.headA.id, 500]],
    )
    after.ProjectManagementLog = after.ProjectManagementLog.filter(
      (row) => row.correlationId !== correlationId,
    )
    after.ServiceOperationLog = after.ServiceOperationLog.filter((row) => {
      if (row.correlationId !== correlationId) return true
      assert.equal(row.outcome, "FAILURE")
      return false
    })
    assert.deepEqual(after, before)
    t.diagnostic(
      JSON.stringify({
        variant: "V054",
        actor: f.headA.id,
        status: 500,
        incident,
        protectedState: "equal apart from correlated failure incidents",
      }),
    )
  })
  await f.prisma.project.update({
    where: { id: project.id },
    data: { status: "COMPLETED" },
  })
  await denied("V053", f.headA.id, 409, await latest(), plan)
})

test("PG-054-T003 session and role admission", async (t) => {
  const f = await fixture(t)
  const id = "ungrouped-project:" + f.assignedA.id
  for (const [variant, actor, status] of [
    ["V014", undefined, 401],
    ["V015", "invalid", 401],
    ["V019", f.client.id, 403],
    ["V020", f.admin.id, 403],
    ["V021", f.superadmin.id, 403],
  ] as const) {
    await t.test(variant, async () =>
      assert.equal((await f.read(id, actor)).status, status),
    )
  }
  const past = new Date("2025-01-01T00:00:00Z")
  await t.test("V016", async () => {
    await f.prisma.session.updateMany({
      where: { userId: f.staffA.id },
      data: { expiresAt: past },
    })
    assert.equal((await f.read(id, f.staffA.id)).status, 401)
  })
  for (const [variant, data] of [
    ["V017", { isActive: false }],
    ["V018", { isActive: true, accountDeletedAt: past }],
  ] as const) {
    await t.test(variant, async () => {
      await f.prisma.user.update({ where: { id: "pg054-staff-b" }, data })
      assert.equal((await f.read(id, "pg054-staff-b")).status, 401)
    })
  }
  await t.test("V022", async () => {
    await f.prisma.session.updateMany({
      where: { userId: f.headA.id },
      data: { lastActiveAt: past },
    })
    const snapshot = async () =>
      (
        await f.db.query(
          `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name`,
        )
      ).rows
    const tables = await snapshot()
    const capture = async () => {
      const rows = []
      for (const { table_name } of tables as { table_name: string }[]) {
        assert.match(table_name, /^[a-zA-Z_][a-zA-Z0-9_]*$/)
        const fields =
          table_name === "Session"
            ? "to_jsonb(row) - 'lastActiveAt'"
            : "to_jsonb(row)"
        rows.push(
          (
            await f.db.query(
              `SELECT ${fields} AS record FROM "${table_name}" row ORDER BY 1`,
            )
          ).rows,
        )
      }
      return rows
    }
    const before = await capture()
    assert.equal((await f.read(id, f.headA.id)).status, 200)
    assert.deepEqual(await capture(), before)
    const touched = await f.prisma.session.findFirstOrThrow({
      where: { userId: f.headA.id },
    })
    assert.ok(touched.lastActiveAt && touched.lastActiveAt > past)
  })
})

test("PG-054-T004 typed lookup and collision", async (t) => {
  const f = await fixture(t)
  const collision = "pg054-project-a-unassigned"
  await f.prisma.projectWorkspaceGroup.create({
    data: {
      id: collision,
      name: "Synthetic group",
      structure: "SEPARATE",
      clientId: f.client.id,
      createdById: f.headA.id,
    },
  })
  await f.prisma.project.update({
    where: { id: f.assignedA.id },
    data: { workspaceGroupId: collision },
  })
  for (const [variant, identity, expected] of [
    ["V023", "group:" + collision, f.assignedA.id],
    ["V024", "ungrouped-project:" + collision, collision],
    ["V025", collision, f.assignedA.id],
  ] as const) {
    await t.test(variant, async () => {
      const response = await f.read(identity, f.headA.id)
      assert.equal(response.status, 200)
      const body = (await response.json()) as { workstreams: { id: string }[] }
      assert.deepEqual(
        body.workstreams.map(({ id }) => id),
        [expected],
      )
    })
  }
  for (const [variant, identity, status] of [
    ["V026", "group:pg054-unknown", 404],
    ["V027", "ungrouped-project:" + f.assignedB.id, 404],
    ["V028", "bad:" + collision, 400],
    ["V029", "ungrouped-project:" + f.assignedA.id, 404],
  ] as const) {
    await t.test(variant, async () => {
      const response = await f.read(identity, f.headA.id)
      assert.equal(response.status, status)
      assert.deepEqual(await response.json(), {
        error:
          status === 404
            ? "Project workspace not found"
            : "Invalid project workspace ID",
      })
    })
  }
})

test("PG-054-T005 relationship scope", async (t) => {
  const f = await fixture(t)
  const local = "ungrouped-project:" + f.assignedA.id
  const foreign = "ungrouped-project:" + f.assignedB.id
  const assignment = await f.prisma.projectStaff.findFirstOrThrow({
    where: { projectId: f.assignedA.id },
  })
  const expectProject = async (identity: string, actor: string, id: string) => {
    const response = await f.read(identity, actor)
    assert.equal(response.status, 200)
    const body = (await response.json()) as {
      workstreams: { id: string; requestId: string | null }[]
    }
    assert.deepEqual(
      body.workstreams.map((row) => row.id),
      [id],
    )
    return body.workstreams[0]
  }
  await t.test("V030", async () => {
    await f.prisma.projectStaff.create({
      data: {
        projectId: f.assignedB.id,
        employeeId: assignment.employeeId,
        approvedById: f.headB.id,
      },
    })
    await expectProject(local, f.staffA.id, f.assignedA.id)
    await expectProject(foreign, f.staffA.id, f.assignedB.id)
  })
  await t.test("V031", async () => {
    await f.prisma.user.update({
      where: { id: "pg054-staff-b" },
      data: { departmentId: f.departmentA.id },
    })
    assert.equal((await f.read(local, "pg054-staff-b")).status, 404)
  })
  await t.test("V032", async () => {
    await f.prisma.user.update({
      where: { id: f.headA.id },
      data: { departmentId: f.departmentB.id },
    })
    await expectProject(local, f.headA.id, f.assignedA.id)
    assert.equal((await f.read(foreign, f.headA.id)).status, 404)
  })
  await t.test("V033", async () => {
    await f.prisma.department.update({
      where: { id: f.departmentA.id },
      data: { headId: null },
    })
    assert.equal((await f.read(local, f.headA.id)).status, 404)
  })
  await t.test("V034", async () => {
    await f.prisma.employee.update({
      where: { id: assignment.employeeId },
      data: { status: "INACTIVE" },
    })
    await expectProject(local, f.staffA.id, f.assignedA.id)
  })
  await t.test("V035", async () => {
    await f.prisma.projectStaff.delete({ where: { id: assignment.id } })
    assert.equal((await f.read(local, f.staffA.id)).status, 404)
  })
  await t.test("V036", async () => {
    const id = "pg054-requestless"
    await f.prisma.project.create({
      data: { id, name: "Synthetic requestless", clientId: f.client.id },
    })
    await f.prisma.projectStaff.create({
      data: {
        projectId: id,
        employeeId: assignment.employeeId,
        approvedById: f.headA.id,
      },
    })
    const row = await expectProject("ungrouped-project:" + id, f.staffA.id, id)
    assert.equal(row.requestId, null)
  })
})
