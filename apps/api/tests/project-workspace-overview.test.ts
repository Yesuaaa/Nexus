import assert from "node:assert/strict"
import { test } from "node:test"
import { issueSession } from "../src/features/auth/auth.service.js"
import type { ProjectStatus, Role } from "../src/generated/prisma/client.js"
import type { ProjectTaskStatus } from "../src/features/project-workspace/templates.js"
import { startPgliteApp } from "./support/pglite-app.js"
import { pg055BaseTotals, seedPg055 } from "./support/pg055-overview.js"

type TaskInput = {
  id: string
  title: string
  status: ProjectTaskStatus
  dueDate?: string | null
}

type OverviewResponse = {
  totals: {
    totalProjects: number
    inProgress: number
    completed: number
    onHold: number
    planned: number
    cancelled: number
    workspaceGroups: number
    projectsWithTasks: number
    projectsWithoutTasks: number
    totalTasks: number
    completedTasks: number
    outstandingTasks: number
    upcomingTasks: number
    overdueTasks: number
  }
  statusDistribution: { status: ProjectStatus; count: number }[]
  clientDistribution: { id: string; name: string; projectCount: number }[]
  workspaceProgress: {
    identity: string
    kind: "group" | "ungrouped-project"
    name: string
    projectCount: number
    completedTasks: number
    totalTasks: number
  }[]
  upcomingDeadlines: {
    id: string
    title: string
    projectId: string
    projectName: string
    dueDate: string
    status: ProjectTaskStatus
  }[]
  overdueTaskList: {
    id: string
    title: string
    projectId: string
    projectName: string
    dueDate: string
    status: ProjectTaskStatus
  }[]
}

function dateInZone(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date)
  const part = (type: string) => parts.find((item) => item.type === type)!.value
  return `${part("year")}-${part("month")}-${part("day")}`
}

function shiftDate(value: string, days: number) {
  const [year, month, day] = value.split("-").map(Number)
  return new Date(Date.UTC(year!, month! - 1, day! + days))
    .toISOString()
    .slice(0, 10)
}

function plan(tasks: TaskInput[]) {
  return {
    phases: [
      {
        id: "phase-1",
        title: "Delivery",
        tasks: tasks.map((task) => ({ role: "Designer", ...task })),
      },
    ],
  }
}

test(
  "workspace overview aggregates only the department's projects and tasks",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, origin } = await startPgliteApp(t)
    async function user(name: string, role: Role, settings = {}) {
      const record = await prisma.user.create({
        data: {
          email: `${name.toLowerCase().replaceAll(" ", "-")}@example.com`,
          fullName: name,
          role,
          settings,
          passwordHash: "test-only",
        },
      })
      return { ...record, token: (await issueSession(record)).token }
    }
    const [head, otherHead, staff, firstClient, secondClient] =
      await Promise.all([
        user("Design Head", "STAFF", { timeZone: "America/Los_Angeles" }),
        user("Operations Head", "STAFF"),
        user("Ordinary Staff", "STAFF"),
        user("Client One", "USER"),
        user("Client Two", "USER"),
      ])
    const own = await prisma.department.create({
      data: { name: "Design", headId: head.id },
    })
    const other = await prisma.department.create({
      data: { name: "Operations", headId: otherHead.id },
    })
    await prisma.user.update({
      where: { id: head.id },
      data: { departmentId: other.id },
    })
    const service = await prisma.service.create({
      data: { name: "Design service", description: "Test service" },
    })
    const group = await prisma.projectWorkspaceGroup.create({
      data: {
        name: "Shared workspace name",
        structure: "MULTI_WORKSTREAM",
        clientId: firstClient.id,
        createdById: head.id,
      },
    })
    const timeZone = "America/Los_Angeles"
    const today = dateInZone(new Date(), timeZone)
    const yesterday = shiftDate(today, -1)
    const day3 = shiftDate(today, 3)
    const day14 = shiftDate(today, 14)
    const day15 = shiftDate(today, 15)
    async function project(input: {
      name: string
      departmentId: string | null
      status: ProjectStatus
      clientId?: string
      workspaceGroupId?: string
      tasks?: TaskInput[]
      hasPlan?: boolean
      noRequest?: boolean
    }) {
      const request = input.noRequest
        ? null
        : await prisma.serviceRequest.create({
            data: {
              clientId: input.clientId ?? firstClient.id,
              serviceId: service.id,
              title: input.name,
              acceptedDepartmentId: input.departmentId,
            },
          })
      return prisma.project.create({
        data: {
          name: input.name,
          clientId: input.clientId ?? firstClient.id,
          status: input.status,
          requestId: request?.id,
          workspaceGroupId: input.workspaceGroupId,
          ...(input.hasPlan
            ? { workPlan: plan(input.tasks ?? []) }
            : input.tasks?.length
              ? { workPlan: plan(input.tasks) }
              : {}),
        },
      })
    }
    const activeProject = await project({
      name: "Design project in shared group",
      departmentId: own.id,
      status: "IN_PROGRESS",
      workspaceGroupId: group.id,
      tasks: [
        {
          id: "done-yesterday",
          title: "Finished task",
          status: "DONE",
          dueDate: yesterday,
        },
        {
          id: "late-open",
          title: "Overdue task",
          status: "IN_PROGRESS",
          dueDate: yesterday,
        },
        {
          id: "due-today",
          title: "Due today task",
          status: "NOT_STARTED",
          dueDate: today,
        },
        {
          id: "due-in-14",
          title: "Fourteen day task",
          status: "NOT_STARTED",
          dueDate: day14,
        },
        {
          id: "due-in-15",
          title: "Fifteen day task",
          status: "IN_PROGRESS",
          dueDate: day15,
        },
        { id: "no-date", title: "Unscheduled task", status: "IN_PROGRESS" },
      ],
    })
    const secondGroupProject = await project({
      name: "Second design project in group",
      departmentId: own.id,
      status: "PLANNED",
      clientId: secondClient.id,
      workspaceGroupId: group.id,
      tasks: [
        {
          id: "due-in-3",
          title: "Three day task",
          status: "NOT_STARTED",
          dueDate: day3,
        },
      ],
    })
    await project({
      name: "Completed design project",
      departmentId: own.id,
      status: "COMPLETED",
      tasks: [
        {
          id: "completed-task",
          title: "Completed task",
          status: "DONE",
          dueDate: yesterday,
        },
      ],
    })
    await project({
      name: "On hold design project",
      departmentId: own.id,
      status: "ON_HOLD",
      clientId: secondClient.id,
      hasPlan: true,
    })
    await project({
      name: "Cancelled design project",
      departmentId: own.id,
      status: "CANCELLED",
      clientId: secondClient.id,
    })
    const unplannedProject = await project({
      name: "Unplanned design project",
      departmentId: own.id,
      status: "PLANNED",
      tasks: [],
    })
    await project({
      name: "Design project with duplicate task IDs",
      departmentId: own.id,
      status: "PLANNED",
      workspaceGroupId: group.id,
      tasks: [
        {
          id: "duplicate-deadline",
          title: "Duplicate deadline one",
          status: "NOT_STARTED",
          dueDate: today,
        },
        {
          id: "duplicate-deadline",
          title: "Duplicate deadline two",
          status: "NOT_STARTED",
          dueDate: today,
        },
      ],
    })
    await project({
      name: "Operations confidential project",
      departmentId: other.id,
      status: "COMPLETED",
      clientId: secondClient.id,
      workspaceGroupId: group.id,
      tasks: [
        {
          id: "foreign-deadline",
          title: "Foreign confidential task",
          status: "IN_PROGRESS",
          dueDate: today,
        },
        ...Array.from({ length: 4 }, (_, index) => ({
          id: `foreign-${index}`,
          title: `Foreign task ${index}`,
          status: "DONE" as const,
        })),
      ],
    })
    await project({
      name: "Unaccepted confidential project",
      departmentId: null,
      status: "IN_PROGRESS",
      tasks: [
        {
          id: "unaccepted-deadline",
          title: "Unaccepted task",
          status: "NOT_STARTED",
          dueDate: today,
        },
      ],
    })
    await project({
      name: "Project without accepted request",
      departmentId: own.id,
      status: "PLANNED",
      noRequest: true,
      tasks: [
        {
          id: "requestless-task",
          title: "Requestless task",
          status: "NOT_STARTED",
          dueDate: today,
        },
      ],
    })

    async function getOverview(token: string) {
      return fetch(`${origin}/api/project-workspace/overview`, {
        headers: { authorization: `Bearer ${token}` },
      })
    }
    assert.equal((await getOverview(staff.token)).status, 403)
    const otherResponse = await getOverview(otherHead.token)
    assert.equal(otherResponse.status, 200)
    const otherOverview = (await otherResponse.json()) as OverviewResponse
    assert.equal(otherOverview.totals.totalProjects, 1)
    assert.equal(otherOverview.totals.totalTasks, 5)
    assert.equal(
      otherOverview.totals.upcomingTasks + otherOverview.totals.overdueTasks,
      1,
    )
    const response = await getOverview(head.token)
    assert.equal(response.status, 200)
    const overview = (await response.json()) as OverviewResponse

    assert.deepEqual(overview.totals, {
      totalProjects: 7,
      inProgress: 1,
      completed: 1,
      onHold: 1,
      planned: 3,
      cancelled: 1,
      workspaceGroups: 1,
      projectsWithTasks: 3,
      projectsWithoutTasks: 4,
      totalTasks: 8,
      completedTasks: 2,
      outstandingTasks: 6,
      upcomingTasks: 3,
      overdueTasks: 1,
    })
    assert.deepEqual(
      Object.fromEntries(
        overview.statusDistribution.map(({ status, count }) => [status, count]),
      ),
      {
        PLANNED: 3,
        IN_PROGRESS: 1,
        ON_HOLD: 1,
        COMPLETED: 1,
        CANCELLED: 1,
      },
    )
    assert.equal(
      overview.statusDistribution.reduce((sum, item) => sum + item.count, 0),
      overview.totals.totalProjects,
    )
    assert.deepEqual(
      overview.clientDistribution.map(({ name, projectCount }) => [
        name,
        projectCount,
      ]),
      [
        ["Client One", 4],
        ["Client Two", 3],
      ],
    )
    assert.deepEqual(
      overview.workspaceProgress.find(
        ({ identity }) => identity === `group:${group.id}`,
      ),
      {
        identity: `group:${group.id}`,
        kind: "group",
        name: group.name,
        projectCount: 3,
        completedTasks: 1,
        totalTasks: 7,
      },
    )
    assert.deepEqual(
      overview.workspaceProgress.find(
        ({ identity }) =>
          identity === `ungrouped-project:${unplannedProject.id}`,
      ),
      {
        identity: `ungrouped-project:${unplannedProject.id}`,
        kind: "ungrouped-project",
        name: unplannedProject.name,
        projectCount: 1,
        completedTasks: 0,
        totalTasks: 0,
      },
    )
    assert.deepEqual(
      overview.upcomingDeadlines.map(({ id }) => id).sort(),
      ["due-today", "due-in-14", "due-in-3"].sort(),
    )
    assert.deepEqual(
      overview.overdueTaskList.map(({ id }) => id),
      ["late-open"],
    )
    assert.equal(
      JSON.stringify(overview).includes("Operations confidential"),
      false,
    )
    assert.equal(
      JSON.stringify(overview).includes("Foreign confidential"),
      false,
    )
    assert.equal(
      JSON.stringify(overview).includes("Unaccepted confidential"),
      false,
    )
    assert.equal("updatedAt" in overview, false)
    assert.notEqual(activeProject.id, secondGroupProject.id)

    const earlyTimeZone = "Etc/GMT+12"
    const lateTimeZone = "Pacific/Kiritimati"
    const earlyToday = dateInZone(new Date(), earlyTimeZone)
    assert.ok(dateInZone(new Date(), lateTimeZone) > earlyToday)
    await prisma.project.updateMany({
      where: { request: { acceptedDepartmentId: own.id } },
      data: { workPlan: { phases: [] } },
    })
    await prisma.project.update({
      where: { id: activeProject.id },
      data: {
        workPlan: plan([
          {
            id: "timezone-boundary-task",
            title: "Timezone boundary task",
            status: "NOT_STARTED",
            dueDate: earlyToday,
          },
        ]),
      },
    })
    await prisma.user.update({
      where: { id: head.id },
      data: { settings: { timeZone: earlyTimeZone } },
    })
    const earlyResponse = await getOverview(head.token)
    assert.equal(earlyResponse.status, 200)
    const earlyOverview = (await earlyResponse.json()) as OverviewResponse
    assert.equal(earlyOverview.totals.upcomingTasks, 1)
    assert.equal(earlyOverview.totals.overdueTasks, 0)
    assert.deepEqual(
      earlyOverview.upcomingDeadlines.map(({ id }) => id),
      ["timezone-boundary-task"],
    )

    await prisma.user.update({
      where: { id: head.id },
      data: { settings: { timeZone: lateTimeZone } },
    })
    const lateResponse = await getOverview(head.token)
    assert.equal(lateResponse.status, 200)
    const lateOverview = (await lateResponse.json()) as OverviewResponse
    assert.equal(lateOverview.totals.upcomingTasks, 0)
    assert.equal(lateOverview.totals.overdueTasks, 1)
    assert.deepEqual(
      lateOverview.overdueTaskList.map(({ id }) => id),
      ["timezone-boundary-task"],
    )

    const pg055 = await seedPg055(prisma, "pg055-retained")
    const readPg055 = (actor: string, suffix = "") =>
      fetch(origin + "/api/project-workspace/overview" + suffix, {
        headers: { authorization: "Bearer " + pg055.sessions.get(actor) },
      })
    const snapshotPg055 = async () => {
      const tables = await prisma.$queryRaw<{ table_name: string }[]>`
        SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name
      `
      const snapshot = new Map<string, unknown>()
      for (const { table_name: name } of tables) {
        assert.match(name, /^[A-Za-z_][A-Za-z_0-9]*$/)
        const value =
          name === "Session" ? "to_jsonb(r)-'lastActiveAt'" : "to_jsonb(r)"
        snapshot.set(
          name,
          await prisma.$queryRawUnsafe(
            "SELECT " + value + ' AS row FROM "' + name + '" r ORDER BY 1',
          ),
        )
      }
      return snapshot
    }
    await t.test(
      "PG-055 T002 role and current head relationship",
      async (lane) => {
        for (const [variant, actor, status, expectedProjects] of [
          ["V007", pg055.headA.id, 200, 7],
          ["V008", pg055.headB.id, 200, 1],
          ["V009", pg055.staffA.id, 403, undefined],
          ["V011", pg055.client.id, 403, undefined],
          ["V012", pg055.admin.id, 403, undefined],
          ["V013", pg055.superadmin.id, 403, undefined],
          ["V014", pg055.headA.id, 200, 7],
        ] as const) {
          await lane.test(variant, async (step) => {
            const protectedBefore =
              status === 403 ? await snapshotPg055() : null
            const response = await readPg055(actor)
            const body = (await response.json()) as Partial<OverviewResponse>
            step.diagnostic(
              JSON.stringify({
                variant,
                actor,
                status: response.status,
                totals: body.totals,
              }),
            )
            assert.equal(response.status, status)
            assert.equal(body.totals?.totalProjects, expectedProjects)
            if (variant === "V007" || variant === "V008") {
              const dept =
                variant === "V007" ? pg055.departmentA.id : pg055.departmentB.id
              const scope = await prisma.$queryRaw<{ id: string }[]>`
                  SELECT p.id FROM "Project" p JOIN "ServiceRequest" r ON r.id=p."requestId"
                  WHERE r."acceptedDepartmentId"=${dept}
                `
              assert.deepEqual(
                scope.map(({ id }) => id).sort(),
                (variant === "V007"
                  ? [...pg055.ids]
                  : [pg055.assignedB.id]
                ).sort(),
              )
              assert.deepEqual(
                body.workspaceProgress?.map(({ identity }) => identity),
                variant === "V007"
                  ? [
                      "group:" + pg055.group,
                      ...pg055.ids
                        .slice(2)
                        .map((id) => "ungrouped-project:" + id),
                    ]
                  : ["ungrouped-project:" + pg055.assignedB.id],
              )
              step.diagnostic(
                JSON.stringify({
                  variant,
                  dept,
                  scope,
                  workspaceProgress: body.workspaceProgress,
                }),
              )
            }
            if (protectedBefore)
              assert.deepEqual(await snapshotPg055(), protectedBefore)
          })
        }
        await lane.test(
          "V015 inactive employee with current headship",
          async () => {
            await prisma.employee.create({
              data: {
                employeeId: "pg055-inactive-head",
                fullName: "Synthetic inactive head",
                userId: pg055.headA.id,
                departmentId: pg055.departmentA.id,
                status: "INACTIVE",
              },
            })
            const result = await readPg055(pg055.headA.id)
            assert.equal(result.status, 200)
            const body = (await result.json()) as OverviewResponse
            assert.equal(body.totals.totalProjects, 7)
          },
        )
        await lane.test("V010 former head", async () => {
          await prisma.department.update({
            where: { id: pg055.departmentA.id },
            data: { headId: pg055.staffA.id },
          })
          try {
            const before = await snapshotPg055()
            const result = await readPg055(pg055.headA.id)
            assert.equal(result.status, 403)
            assert.equal("totals" in ((await result.json()) as object), false)
            assert.deepEqual(await snapshotPg055(), before)
          } finally {
            await prisma.department.update({
              where: { id: pg055.departmentA.id },
              data: { headId: pg055.headA.id },
            })
          }
        })
      },
    )
    await t.test("PG-055 T004 T006 T007 T008 base fixture", async (lane) => {
      const response = await readPg055(pg055.headA.id)
      assert.equal(response.status, 200)
      const body = (await response.json()) as OverviewResponse
      lane.diagnostic(
        JSON.stringify({
          variants: ["V023", "V030", "V031", "V036", "V039", "V040", "V041"],
          body,
        }),
      )
      assert.deepEqual(body.totals, pg055BaseTotals)
      assert.deepEqual(body.statusDistribution, [
        { status: "PLANNED", count: 2 },
        { status: "IN_PROGRESS", count: 2 },
        { status: "ON_HOLD", count: 1 },
        { status: "COMPLETED", count: 1 },
        { status: "CANCELLED", count: 1 },
      ])
      assert.deepEqual(
        body.workspaceProgress.map(
          ({ identity, projectCount, completedTasks, totalTasks }) => [
            identity,
            projectCount,
            completedTasks,
            totalTasks,
          ],
        ),
        [
          ["group:" + pg055.group, 2, 2, 6],
          ...pg055.ids
            .slice(2)
            .map((id, index) => [
              "ungrouped-project:" + id,
              1,
              index === 0 ? 1 : 0,
              index === 0 ? 1 : 0,
            ]),
        ],
      )
      assert.deepEqual(
        body.upcomingDeadlines.map(({ id }) => id),
        ["b", "c"],
      )
      assert.deepEqual(
        body.overdueTaskList.map(({ id }) => id),
        ["a"],
      )
      assert.deepEqual(Object.keys(body).sort(), [
        "clientDistribution",
        "overdueTaskList",
        "statusDistribution",
        "totals",
        "upcomingDeadlines",
        "workspaceProgress",
      ])
      const shapes = [
        [body.statusDistribution, ["count", "status"]],
        [body.clientDistribution, ["id", "name", "projectCount"]],
        [
          body.workspaceProgress,
          [
            "completedTasks",
            "identity",
            "kind",
            "name",
            "projectCount",
            "totalTasks",
          ],
        ],
        [
          [...body.upcomingDeadlines, ...body.overdueTaskList],
          ["dueDate", "id", "projectId", "projectName", "status", "title"],
        ],
      ] as const
      for (const [records, keys] of shapes) {
        assert.ok(records.length)
        for (const record of records)
          assert.deepEqual(Object.keys(record).sort(), keys)
      }
      const manipulated = await readPg055(
        pg055.headA.id,
        "?departmentId=" + pg055.departmentB.id + "&status=COMPLETED&page=99",
      )
      assert.equal(manipulated.status, 200)
      assert.deepEqual(await manipulated.json(), body)
    })
    await t.test("PG-055 T006 stored plan variants", async (lane) => {
      const original = await prisma.project.findUniqueOrThrow({
        where: { id: pg055.ids[3] },
      })
      const task = {
        id: "sample",
        title: "Sample",
        role: "Reviewer",
        status: "DONE",
      }
      const phase = (id: string, tasks: object[]) => ({
        id,
        title: "Synthetic phase",
        tasks,
      })
      const trials = [
        ["V032.phase", { phases: [null] }],
        ["V032.task", { phases: [phase("phase", [{}])] }],
        [
          "V032.status",
          { phases: [phase("phase", [{ ...task, status: "INVALID" }])] },
        ],
        ["V032.role", { phases: [phase("phase", [{ ...task, role: 5 }])] }],
        ["V033.task", { phases: [phase("phase", [task, task])] }],
        [
          "V033.phase",
          { phases: [phase("phase", [task]), phase("phase", [])] },
        ],
        ["V033.cross", { phases: [phase(task.id, [task])] }],
        [
          "V035.role",
          {
            phases: [
              phase("phase", [
                { id: "sample", title: "Sample", status: "DONE" },
              ]),
            ],
          },
        ],
        [
          "V035.title",
          {
            phases: [
              phase("phase", [
                { id: "sample", role: "Reviewer", status: "DONE" },
              ]),
            ],
          },
        ],
      ] as const
      try {
        for (const [variant, workPlan] of trials) {
          await lane.test(variant, async (step) => {
            await prisma.project.update({
              where: { id: original.id },
              data: { workPlan: JSON.parse(JSON.stringify(workPlan)) },
            })
            const result = await readPg055(pg055.headA.id)
            assert.equal(result.status, 200)
            const body = (await result.json()) as OverviewResponse
            step.diagnostic(JSON.stringify({ variant, totals: body.totals }))
            assert.deepEqual(body.totals, pg055BaseTotals)
          })
        }
        await lane.test("V034 cross-project task ID reuse", async () => {
          await prisma.project.update({
            where: { id: original.id },
            data: {
              workPlan: { phases: [phase("reuse", [{ ...task, id: "g" }])] },
            },
          })
          const result = await readPg055(pg055.headA.id)
          assert.equal(result.status, 200)
          const body = (await result.json()) as OverviewResponse
          assert.equal(body.totals.totalTasks, 8)
          assert.equal(body.totals.completedTasks, 4)
        })
      } finally {
        assert.ok(original.workPlan)
        await prisma.project.update({
          where: { id: original.id },
          data: { workPlan: original.workPlan },
        })
      }
    })
    await t.test(
      "PG-055 T008 date parsing and preference fallbacks",
      async (lane) => {
        const original = await prisma.project.findUniqueOrThrow({
          where: { id: pg055.ids[0] },
        })
        assert.ok(original.workPlan)
        for (const [variant, dueDate] of [
          ["V042.empty", null],
          ["V042.shape", "2028-2-9"],
          ["V042.leap", "2027-02-29"],
          ["V042.day", "2028-04-31"],
          ["V042.month", "2028-13-01"],
          ["V043", "2020-02-29"],
        ] as const) {
          await lane.test(variant, async (step) => {
            await prisma.project.update({
              where: { id: original.id },
              data: {
                workPlan: {
                  phases: [
                    {
                      id: "calendar",
                      title: "Calendar",
                      tasks: [
                        {
                          id: "calendar-task",
                          title: "Calendar task",
                          role: "Reviewer",
                          status: "NOT_STARTED",
                          dueDate,
                        },
                      ],
                    },
                  ],
                },
              },
            })
            const result = await readPg055(pg055.headA.id)
            const raw = await result.text()
            step.diagnostic(
              JSON.stringify({ variant, status: result.status, raw }),
            )
            assert.equal(result.status, 200)
            const dto = JSON.parse(raw) as OverviewResponse
            assert.equal(dto.totals.totalTasks, 4)
            assert.equal(dto.totals.upcomingTasks, 0)
            assert.deepEqual(
              dto.overdueTaskList.map(({ id }) => id),
              variant === "V043" ? ["calendar-task"] : [],
            )
          })
        }
        await prisma.project.update({
          where: { id: original.id },
          data: { workPlan: original.workPlan },
        })
        for (const [variant, settings] of [
          ["V045.unset", {}],
          ["V045.invalid", { timeZone: "Invalid/Zone" }],
        ] as const) {
          await lane.test(variant, async () => {
            await prisma.user.update({
              where: { id: pg055.headA.id },
              data: { settings },
            })
            const response = await readPg055(pg055.headA.id)
            assert.equal(response.status, 200)
            assert.deepEqual(
              ((await response.json()) as OverviewResponse).totals,
              pg055BaseTotals,
            )
          })
        }
      },
    )
    await t.test(
      "PG-055 T007 V037 and V038 ordered workspace cap",
      async (lane) => {
        const ids = Array.from(
          { length: 9 },
          (_, i) => "pg055-retained-cap-" + i,
        )
        for (const id of ids) {
          await pg055.project(
            id,
            pg055.departmentA.id,
            pg055.serviceA.id,
            "PLANNED",
          )
          await prisma.project.update({
            where: { id },
            data: {
              name: "Equal synthetic progress name",
              workPlan: {
                phases: [
                  {
                    id: "phase",
                    title: "Phase",
                    tasks: [
                      {
                        id: "task",
                        title: "Task",
                        role: "Reviewer",
                        status: "NOT_STARTED",
                      },
                    ],
                  },
                ],
              },
            },
          })
        }
        const result = await readPg055(pg055.headA.id)
        assert.equal(result.status, 200)
        const dto = (await result.json()) as OverviewResponse
        lane.diagnostic(JSON.stringify(dto.workspaceProgress))
        assert.deepEqual(
          dto.workspaceProgress.map(({ identity }) => identity),
          ids.slice(0, 8).map((id) => "ungrouped-project:" + id),
        )
        assert.ok(
          dto.workspaceProgress.every(
            (row) => row.totalTasks === 1 && row.completedTasks === 0,
          ),
        )
      },
    )
    await t.test(
      "PG-055 T008 V044 pinned instant across time zones",
      async (lane) => {
        const pinnedHead = await prisma.user.create({
          data: {
            id: "pg055-pinned-head",
            email: "pg055-pinned-head@example.test",
            passwordHash: "test-only",
            role: "STAFF",
          },
        })
        const pinnedDepartment = await prisma.department.create({
          data: {
            id: "pg055-pinned-dept",
            name: "Synthetic pinned department",
            headId: pinnedHead.id,
          },
        })
        const pinnedProject = await pg055.project(
          "pg055-pinned-project",
          pinnedDepartment.id,
          pg055.serviceA.id,
          "PLANNED",
        )
        await prisma.project.update({
          where: { id: pinnedProject.id },
          data: {
            workPlan: {
              phases: [
                {
                  id: "pinned-phase",
                  title: "Pinned phase",
                  tasks: [
                    {
                      id: "pinned-task",
                      title: "Pinned task",
                      role: "Reviewer",
                      status: "NOT_STARTED",
                      dueDate: "2028-02-29",
                    },
                  ],
                },
              ],
            },
          },
        })
        lane.mock.timers.enable({
          apis: ["Date"],
          now: new Date("2028-02-29T12:00:00Z"),
        })
        try {
          const { token } = await issueSession(pinnedHead)
          for (const [zone, upcoming, overdue] of [
            ["Pacific/Honolulu", 1, 0],
            ["Pacific/Kiritimati", 0, 1],
          ] as const) {
            await lane.test(zone, async (step) => {
              await prisma.user.update({
                where: { id: pinnedHead.id },
                data: { settings: { timeZone: zone } },
              })
              const result = await getOverview(token)
              assert.equal(result.status, 200)
              const dto = (await result.json()) as OverviewResponse
              assert.equal(dto.totals.upcomingTasks, upcoming)
              assert.equal(dto.totals.overdueTasks, overdue)
              assert.deepEqual(
                dto.upcomingDeadlines.map(({ id }) => id),
                upcoming ? ["pinned-task"] : [],
              )
              assert.deepEqual(
                dto.overdueTaskList.map(({ id }) => id),
                overdue ? ["pinned-task"] : [],
              )
              step.diagnostic(
                JSON.stringify({
                  variant: "V044",
                  instant: new Date().toISOString(),
                  zone,
                  dto,
                }),
              )
            })
          }
        } finally {
          lane.mock.timers.reset()
        }
      },
    )
    await t.test(
      "PG-055 T004 V024 empty accepted scope and exact DTO",
      async (lane) => {
        await prisma.serviceRequest.updateMany({
          where: { acceptedDepartmentId: pg055.departmentA.id },
          data: { acceptedDepartmentId: null },
        })
        const result = await readPg055(pg055.headA.id)
        assert.equal(result.status, 200)
        const dto = (await result.json()) as OverviewResponse
        lane.diagnostic(JSON.stringify(dto))
        assert.deepEqual(Object.keys(dto).sort(), [
          "clientDistribution",
          "overdueTaskList",
          "statusDistribution",
          "totals",
          "upcomingDeadlines",
          "workspaceProgress",
        ])
        assert.deepEqual(
          dto.totals,
          Object.fromEntries(
            Object.keys(pg055BaseTotals).map((key) => [key, 0]),
          ),
        )
        assert.deepEqual(
          dto.statusDistribution,
          ["PLANNED", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "CANCELLED"].map(
            (status) => ({ status, count: 0 }),
          ),
        )
        assert.deepEqual(
          [
            dto.clientDistribution,
            dto.workspaceProgress,
            dto.upcomingDeadlines,
            dto.overdueTaskList,
          ],
          [[], [], [], []],
        )
      },
    )
  },
)
