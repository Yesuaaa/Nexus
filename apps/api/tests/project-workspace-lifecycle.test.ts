import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"
import { approveBooking, seedPg053 } from "./support/pg053-project-workspace.js"
import { startPgliteApp } from "./support/pglite-app.js"

async function fixture(t: TestContext) {
  const { prisma, base } = await startPgliteApp(t)
  const seed = await seedPg053(prisma, "lifecycle")
  const call = (path: string, actor: string, method = "GET", body?: unknown) =>
    fetch(base + "/project-workspace" + path, {
      method,
      headers: {
        authorization: "Bearer " + seed.sessions.get(actor),
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  return { prisma, call, ...seed }
}

const planWith = (status: string, extra: Record<string, unknown> = {}) => ({
  phases: [
    {
      id: "phase",
      title: "Delivery",
      tasks: [
        { id: "task", title: "Draft", role: "Designer", status, ...extra },
      ],
    },
  ],
})

test(
  "workspace setup keeps a plan staff already built, with its board columns",
  { timeout: 120_000 },
  async (t) => {
    const f = await fixture(t)
    const planned = f.assignedA
    const unplanned = await f.project(
      "lifecycle-unplanned",
      f.departmentA.id,
      f.serviceA.id,
      "PLANNED",
    )
    await approveBooking(f.prisma, f.headA.id, planned.requestId!)
    await approveBooking(f.prisma, f.headA.id, unplanned.requestId!)
    const { employeeId } = await f.prisma.projectStaff.findFirstOrThrow({
      where: { projectId: planned.id },
    })
    const plan = planWith("IN_PROGRESS", { employeeId })
    await f.prisma.project.update({
      where: { id: planned.id },
      data: { workPlan: plan },
    })
    const workspaceKey = `ungrouped-project:${planned.id}`
    const column = await f.prisma.workspaceKanbanColumn.create({
      data: { workspaceKey, name: "Waiting for client", position: 0 },
    })
    await f.prisma.workspaceKanbanAssignment.create({
      data: {
        workspaceKey,
        projectId: planned.id,
        taskId: "task",
        columnId: column.id,
      },
    })

    const bookings = (await (
      await f.call("/approved-bookings", f.headA.id)
    ).json()) as { projectId: string; existingPlan?: unknown }[]
    assert.deepEqual(
      new Map(
        bookings.map(({ projectId, existingPlan }) => [
          projectId,
          existingPlan,
        ]),
      ),
      new Map([
        [planned.id, { phases: 1, tasks: 1 }],
        [unplanned.id, undefined],
      ]),
    )

    const setup = (templateKeys: Record<string, string>) =>
      f.call("", f.headA.id, "POST", {
        requestIds: [planned.requestId, unplanned.requestId],
        structure: "MULTI_WORKSTREAM",
        name: "Joined delivery",
        templateKeys,
      })
    const template = "website-development"
    const replacing = await setup({
      [planned.requestId!]: template,
      [unplanned.requestId!]: template,
    })
    assert.equal(replacing.status, 409)
    assert.match(await replacing.text(), /already has a project plan/)
    const missing = await setup({})
    assert.equal(missing.status, 400)
    assert.equal(await f.prisma.projectWorkspaceGroup.count(), 0)
    const readPlan = async (id: string) =>
      (await f.prisma.project.findUniqueOrThrow({ where: { id } })).workPlan
    assert.deepEqual(await readPlan(planned.id), plan)

    const created = await setup({ [unplanned.requestId!]: template })
    assert.equal(created.status, 201, await created.clone().text())
    const { workspaces } = (await created.json()) as {
      workspaces: { id: string }[]
    }
    assert.deepEqual(await readPlan(planned.id), plan)
    assert.ok(await readPlan(unplanned.id))
    const groupKey = `group:${workspaces[0]!.id}`
    assert.deepEqual(
      await f.prisma.workspaceKanbanColumn.findMany({
        select: { id: true, workspaceKey: true, position: true },
      }),
      [{ id: column.id, workspaceKey: groupKey, position: 0 }],
    )
    assert.deepEqual(
      await f.prisma.workspaceKanbanAssignment.findMany({
        select: { workspaceKey: true, taskId: true, columnId: true },
      }),
      [{ workspaceKey: groupKey, taskId: "task", columnId: column.id }],
    )
  },
)

test(
  "a cancelled service does not stop the others from being completed",
  { timeout: 120_000 },
  async (t) => {
    const f = await fixture(t)
    const cancelled = "lifecycle-project-a-unassigned"
    const group = await f.prisma.projectWorkspaceGroup.create({
      data: {
        name: "Two services",
        structure: "MULTI_WORKSTREAM",
        clientId: f.client.id,
        createdById: f.headA.id,
      },
    })
    await f.prisma.project.updateMany({
      where: { id: { in: [f.assignedA.id, cancelled] } },
      data: { workspaceGroupId: group.id, workPlan: planWith("DONE") },
    })
    // The cancelled service still has open work, which no longer matters.
    await f.prisma.project.update({
      where: { id: cancelled },
      data: { status: "CANCELLED", workPlan: planWith("NOT_STARTED") },
    })
    await f.prisma.serviceRequest.update({
      where: { id: f.assignedA.requestId! },
      data: { agreedPrice: 0, currency: "PHP" },
    })
    const response = await f.call(
      `/group:${group.id}/status`,
      f.headA.id,
      "POST",
      { action: "COMPLETE" },
    )
    assert.equal(response.status, 200, await response.clone().text())
    const workspace = (await response.json()) as {
      status: string
      workstreams: { id: string; status: string }[]
    }
    assert.equal(workspace.status, "COMPLETED")
    assert.deepEqual(
      new Map(workspace.workstreams.map(({ id, status }) => [id, status])),
      new Map([
        [f.assignedA.id, "COMPLETED"],
        [cancelled, "CANCELLED"],
      ]),
    )
  },
)

test(
  "a plan save is refused only when the plan itself changed",
  { timeout: 120_000 },
  async (t) => {
    const f = await fixture(t)
    const path = `/ungrouped-project:${f.assignedA.id}`
    await f.prisma.project.update({
      where: { id: f.assignedA.id },
      data: { workPlan: planWith("NOT_STARTED") },
    })
    const opened = (
      (await (await f.call(path, f.headA.id)).json()) as {
        workstreams: { updatedAt: string; planVersion: string }[]
      }
    ).workstreams[0]!
    const save = (title: string, expectedPlanVersion?: string) =>
      f.call(`${path}/projects/${f.assignedA.id}/plan`, f.headA.id, "PUT", {
        plan: planWith("NOT_STARTED", { title }),
        expectedUpdatedAt: opened.updatedAt,
        expectedPlanVersion,
      })
    // A chat message, upload or review moves the project, not the plan.
    await f.prisma.project.update({
      where: { id: f.assignedA.id },
      data: { updatedAt: new Date(Date.now() + 60_000) },
    })
    const saved = await save("First edit", opened.planVersion)
    assert.equal(saved.status, 200, await saved.clone().text())
    const stale = await save("Second edit", opened.planVersion)
    assert.equal(stale.status, 409)
    // Pages opened before this release keep the stricter check.
    assert.equal((await save("Old page")).status, 409)
    const { workPlan } = await f.prisma.project.findUniqueOrThrow({
      where: { id: f.assignedA.id },
    })
    assert.match(JSON.stringify(workPlan), /First edit/)
  },
)

test(
  "a team lead without an active staff login no longer holds back the department head",
  { timeout: 120_000 },
  async (t) => {
    const f = await fixture(t)
    const path = `/ungrouped-project:${f.assignedA.id}`
    await f.prisma.projectStaff.updateMany({
      where: { projectId: f.assignedA.id },
      data: { isTeamLead: true },
    })
    const hasTeamLead = async () =>
      (
        (await (await f.call(path, f.headA.id)).json()) as {
          workstreams: { hasTeamLead: boolean; staff: object[] }[]
        }
      ).workstreams[0]!
    assert.equal((await hasTeamLead()).hasTeamLead, true)
    await f.prisma.user.update({
      where: { id: f.staffA.id },
      data: { role: "ADMIN" },
    })
    const promoted = await hasTeamLead()
    assert.equal(promoted.hasTeamLead, false)
    assert.equal("user" in promoted.staff[0]!, false)
  },
)

test(
  "cancelled projects leave no tasks in the department overview",
  { timeout: 120_000 },
  async (t) => {
    const f = await fixture(t)
    await f.prisma.project.update({
      where: { id: f.assignedA.id },
      data: { workPlan: planWith("IN_PROGRESS", { dueDate: "2020-01-01" }) },
    })
    const overview = async () => {
      const response = await f.call("/overview", f.headA.id)
      assert.equal(response.status, 200)
      const { totals, overdueTaskList } = (await response.json()) as {
        totals: { outstandingTasks: number; overdueTasks: number }
        overdueTaskList: unknown[]
      }
      return [
        totals.outstandingTasks,
        totals.overdueTasks,
        overdueTaskList.length,
      ]
    }
    assert.deepEqual(await overview(), [1, 1, 1])
    await f.prisma.project.update({
      where: { id: f.assignedA.id },
      data: { status: "CANCELLED" },
    })
    assert.deepEqual(await overview(), [0, 0, 0])
  },
)
