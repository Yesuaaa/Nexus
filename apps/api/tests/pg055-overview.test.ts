import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"
import { PrismaPg } from "@prisma/adapter-pg"
import { issueSession } from "../src/features/auth/auth.service.js"
import { seedPg053 } from "./support/pg053-project-workspace.js"
import { startPgliteApp } from "./support/pglite-app.js"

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
  const actors = await seedPg053(app.prisma, "pg055")
  async function overview(token?: string) {
    return fetch(app.origin + "/api/project-workspace/overview", {
      headers: token ? { authorization: "Bearer " + token } : {},
    })
  }
  return {
    ...app,
    ...actors,
    overview,
    headToken: actors.sessions.get(actors.headA.id)!,
  }
}

async function protectedState(
  db: Awaited<ReturnType<typeof fixture>>["db"],
  allowSessionTouch = false,
) {
  const tables = await db.query<{ table_name: string }>(
    "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name",
  )
  const rows: Record<string, { row: Record<string, unknown> }[]> = {}
  for (const { table_name: table } of tables.rows) {
    assert.match(table, /^[a-zA-Z_][a-zA-Z0-9_]*$/)
    const fields =
      table === "Session" && allowSessionTouch
        ? "to_jsonb(r)-'lastActiveAt'"
        : "to_jsonb(r)"
    rows[table] = (
      await db.query<{ row: Record<string, unknown> }>(
        "SELECT " + fields + ' AS row FROM "' + table + '" r ORDER BY 1',
      )
    ).rows
  }
  return rows
}

test("PG-055-T001 auth session gate", async (t) => {
  const f = await fixture(t)
  const mint = async (suffix: string) => {
    const user = await f.prisma.user.create({
      data: {
        id: "pg055-" + suffix,
        email: suffix + "@example.test",
        passwordHash: "test-only",
        role: "STAFF",
      },
    })
    return { user, token: (await issueSession(user)).token }
  }
  const expired = await mint("expired")
  const disabled = await mint("disabled")
  const deleted = await mint("deleted")
  const revoked = await mint("revoked")
  await f.prisma.session.updateMany({
    where: { userId: expired.user.id },
    data: { expiresAt: new Date(0) },
  })
  await f.prisma.user.update({
    where: { id: disabled.user.id },
    data: { isActive: false },
  })
  await f.prisma.user.update({
    where: { id: deleted.user.id },
    data: { accountDeletedAt: new Date() },
  })
  await f.prisma.session.deleteMany({ where: { userId: revoked.user.id } })
  let transactions = 0
  const engine = f.prisma.$transaction
  f.prisma.$transaction = new Proxy(engine, {
    apply(target, context, args) {
      transactions++
      return Reflect.apply(target, context, args)
    },
  })
  t.after(() => {
    f.prisma.$transaction = engine
  })
  for (const [id, token] of [
    ["V001", undefined],
    ["V002", "malformed"],
    ["V003", expired.token],
    ["V004", disabled.token],
    ["V005", deleted.token],
    ["V006", revoked.token],
  ] as const) {
    await t.test(id, async (lane) => {
      const before = await protectedState(f.db)
      const count = transactions
      const response = await f.overview(token)
      const result = await response.json()
      lane.diagnostic(
        JSON.stringify({
          id,
          assertionIds: ["A001", "A002", "A003"],
          status: response.status,
          result,
        }),
      )
      assert.equal(response.status, 401)
      assert.equal(transactions, count)
      assert.deepEqual(await protectedState(f.db), before)
    })
  }
})

test("PG-055-T003 accepted scope noninterference", async (t) => {
  const f = await fixture(t)
  const employeeA = await f.prisma.employee.findUniqueOrThrow({
    where: { employeeId: "pg055-emp-a" },
  })
  const employeeB = await f.prisma.employee.findUniqueOrThrow({
    where: { employeeId: "pg055-emp-b" },
  })
  await f.prisma.projectWorkspaceGroup.create({
    data: {
      id: "pg055-scope-group",
      name: "Synthetic mixed group",
      clientId: f.client.id,
      structure: "SEPARATE",
      createdById: f.headA.id,
    },
  })
  await f.prisma.project.update({
    where: { id: f.assignedA.id },
    data: {
      workspaceGroupId: "pg055-scope-group",
      workPlan: {
        phases: [
          {
            id: "scope-phase",
            title: "Synthetic phase",
            tasks: [
              {
                id: "visible",
                title: "Synthetic visible task",
                role: "Reviewer",
                status: "NOT_STARTED",
                dueDate: "2000-01-01",
              },
            ],
          },
        ],
      },
    },
  })
  const base = await f.overview(f.headToken)
  assert.equal(base.status, 200)
  const expected = await base.json()
  for (const [variant, writer] of [
    [
      "V016",
      () =>
        f.prisma.project.update({
          where: { id: f.assignedB.id },
          data: {
            name: "FOREIGN-055",
            status: "COMPLETED",
            workPlan: {
              phases: [
                {
                  id: "foreign-phase",
                  title: "Foreign phase",
                  tasks: [
                    {
                      id: "FOREIGN-055-task",
                      title: "FOREIGN-055 deadline",
                      role: "Reviewer",
                      status: "NOT_STARTED",
                      dueDate: "2000-01-01",
                    },
                  ],
                },
              ],
            },
          },
        }),
    ],
    [
      "V019",
      () =>
        f.prisma.projectStaff.create({
          data: {
            id: "pg055-assignment-b-to-a",
            employeeId: employeeB.id,
            projectId: f.assignedA.id,
            approvedById: f.headA.id,
          },
        }),
    ],
    [
      "V020",
      () =>
        f.prisma.projectStaff.create({
          data: {
            id: "pg055-assignment-a-to-b",
            employeeId: employeeA.id,
            projectId: f.assignedB.id,
            approvedById: f.headB.id,
          },
        }),
    ],
    [
      "V021",
      () =>
        f.prisma.project.update({
          where: { id: f.assignedB.id },
          data: { workspaceGroupId: "pg055-scope-group" },
        }),
    ],
    [
      "V022",
      () =>
        f.prisma.projectMilestone.create({
          data: {
            id: "pg055-foreign-milestone",
            projectId: f.assignedB.id,
            title: "FOREIGN-055 milestone",
          },
        }),
    ],
    [
      "V022.workload",
      async () => {
        const existing = await f.prisma.projectStaff.findFirstOrThrow({
          where: { projectId: f.assignedB.id, employeeId: employeeB.id },
        })
        return f.prisma.projectStaff.update({
          where: { id: existing.id },
          data: { weeklyHours: 31 },
        })
      },
    ],
    [
      "V017",
      () =>
        f.prisma.serviceRequest.update({
          where: { id: f.assignedB.requestId! },
          data: { acceptedDepartmentId: null, serviceId: f.serviceA.id },
        }),
    ],
    [
      "V018",
      () =>
        f.prisma.project.update({
          where: { id: f.assignedB.id },
          data: { requestId: null },
        }),
    ],
  ] as const) {
    await t.test(variant, async (lane) => {
      const preWriter = await protectedState(f.db, true)
      const changed = await writer()
      const before = await protectedState(f.db, true)
      const table = (
        {
          V016: "Project",
          V017: "ServiceRequest",
          V018: "Project",
          V019: "ProjectStaff",
          V020: "ProjectStaff",
          V021: "Project",
          V022: "ProjectMilestone",
          "V022.workload": "ProjectStaff",
        } as const
      )[variant]
      const written = before[table].find(({ row }) => row.id === changed.id)
      assert.ok(written)
      const previous = preWriter[table].find(({ row }) => row.id === changed.id)
      const fields = (
        {
          V016: ["name", "status", "workPlan", "updatedAt"],
          V017: ["acceptedDepartmentId", "serviceId", "updatedAt"],
          V018: ["requestId", "updatedAt"],
          V019: ["projectId", "employeeId", "approvedById"],
          V020: ["projectId", "employeeId", "approvedById"],
          V021: ["workspaceGroupId", "updatedAt"],
          V022: ["projectId", "title"],
          "V022.workload": ["weeklyHours"],
        } as const
      )[variant]
      const writerValues = Object.fromEntries(
        fields
          .filter((field) => field !== "updatedAt")
          .map((field) => [field, Reflect.get(changed, field)]),
      )
      assert.deepEqual(
        Object.fromEntries(
          Object.keys(writerValues).map((key) => [key, written.row[key]]),
        ),
        writerValues,
      )
      if (previous) {
        const withoutFields = (row: Record<string, unknown>) =>
          Object.fromEntries(
            Object.entries(row).filter(
              ([key]) => !fields.some((field) => field === key),
            ),
          )
        assert.deepEqual(
          withoutFields(written.row),
          withoutFields(previous.row),
        )
      }
      assert.deepEqual(
        {
          ...before,
          [table]: before[table].filter(({ row }) => row.id !== changed.id),
        },
        {
          ...preWriter,
          [table]: preWriter[table].filter(({ row }) => row.id !== changed.id),
        },
      )
      if (variant === "V016") {
        const foreignResponse = await f.overview(f.sessions.get(f.headB.id))
        assert.equal(foreignResponse.status, 200)
        const foreign = (await foreignResponse.json()) as {
          totals: { completed: number; overdueTasks: number }
          overdueTaskList: { id: string }[]
        }
        assert.equal(foreign.totals.completed, 1)
        assert.equal(foreign.totals.overdueTasks, 1)
        assert.deepEqual(
          foreign.overdueTaskList.map(({ id }) => id),
          ["FOREIGN-055-task"],
        )
      }
      const response = await f.overview(f.headToken)
      const actual = await response.json()
      const scope = await f.db.query<{ id: string }>(
        'SELECT p.id FROM "Project" p JOIN "ServiceRequest" r ON r.id=p."requestId" WHERE r."acceptedDepartmentId"=$1 ORDER BY p.id',
        [f.departmentA.id],
      )
      assert.equal(response.status, 200)
      assert.deepEqual(
        scope.rows.map(({ id }) => id),
        [f.assignedA.id, "pg055-project-a-unassigned"],
      )
      assert.deepEqual(actual, expected)
      assert.equal(JSON.stringify(actual).includes("FOREIGN-055"), false)
      assert.deepEqual(await protectedState(f.db, true), before)
      lane.diagnostic(
        JSON.stringify({
          variant,
          scope: scope.rows,
          actual,
          writerTarget: changed.id,
          protectedAfterWrite: "equal",
        }),
      )
    })
  }
})

test("PG-055-T005 client ranking and remainder", async (t) => {
  const f = await fixture(t)
  await f.prisma.serviceRequest.updateMany({
    where: { acceptedDepartmentId: f.departmentA.id },
    data: { acceptedDepartmentId: null },
  })
  for (let index = 0; index < 9; index++) {
    const client = await f.prisma.user.create({
      data: {
        id: "pg055-rank-" + index,
        email: "rank-" + index + "@example.test",
        fullName: "Rank " + index,
        role: "USER",
        passwordHash: "test-only",
      },
    })
    for (let ordinal = 0; ordinal < 10 - index; ordinal++) {
      const project = await f.project(
        "pg055-rank-" + index + "-" + ordinal,
        f.departmentA.id,
        f.serviceA.id,
        "PLANNED",
      )
      await f.prisma.project.update({
        where: { id: project.id },
        data: { clientId: client.id },
      })
    }
  }
  await t.test("V026 ordered ranking", async (lane) => {
    const response = await f.overview(f.headToken)
    const body = (await response.json()) as {
      clientDistribution: { id: string; name: string; projectCount: number }[]
    }
    const count = await f.db.query<{ id: string; count: number }>(
      'SELECT p."clientId" AS id, count(*)::int AS count FROM "Project" p JOIN "ServiceRequest" s ON s.id=p."requestId" WHERE s."acceptedDepartmentId"=$1 GROUP BY p."clientId" ORDER BY p."clientId"',
      [f.departmentA.id],
    )
    const names = [0, 1, 2, 3, 4, 5, 6]
    const expected = names.map((index) => ({
      id: "pg055-rank-" + index,
      name: "Rank " + index,
      projectCount: 10 - index,
    }))
    expected.splice(5, 0, {
      id: "other-clients",
      name: "Other clients",
      projectCount: 5,
    })
    lane.diagnostic(
      JSON.stringify({
        status: response.status,
        actual: body.clientDistribution,
        count: count.rows,
      }),
    )
    assert.equal(response.status, 200)
    assert.deepEqual(
      count.rows.map(({ count }) => count),
      [10, 9, 8, 7, 6, 5, 4, 3, 2],
    )
    assert.deepEqual(body.clientDistribution, expected)
  })
  await t.test("V027 same-name count tie at cap", async (lane) => {
    await f.prisma.user.updateMany({
      where: { id: { in: ["pg055-rank-6", "pg055-rank-7"] } },
      data: { fullName: "Same synthetic client name" },
    })
    const extra = await f.project(
      "pg055-rank-tie-extra",
      f.departmentA.id,
      f.serviceA.id,
      "PLANNED",
    )
    await f.prisma.project.update({
      where: { id: extra.id },
      data: { clientId: "pg055-rank-7" },
    })
    const response = await f.overview(f.headToken)
    assert.equal(response.status, 200)
    const body = (await response.json()) as {
      clientDistribution: { id: string; name: string; projectCount: number }[]
    }
    assert.deepEqual(
      body.clientDistribution.find(({ id }) => id === "pg055-rank-6"),
      {
        id: "pg055-rank-6",
        name: "Same synthetic client name",
        projectCount: 4,
      },
    )
    assert.equal(
      body.clientDistribution.some(({ id }) => id === "pg055-rank-7"),
      false,
    )
    assert.deepEqual(
      body.clientDistribution.find(({ id }) => id === "other-clients"),
      {
        id: "other-clients",
        name: "Other clients",
        projectCount: 6,
      },
    )
    lane.diagnostic(JSON.stringify(body.clientDistribution))
  })
  await t.test(
    "V028 blank name and V029 repeated client identity",
    async (lane) => {
      await f.prisma.user.update({
        where: { id: "pg055-rank-0" },
        data: { fullName: "" },
      })
      const before = await f.overview(f.headToken)
      assert.equal(before.status, 200)
      const body = (await before.json()) as {
        clientDistribution: { id: string; name: string; projectCount: number }[]
      }
      assert.deepEqual(body.clientDistribution[0], {
        id: "pg055-rank-0",
        name: "Unassigned client",
        projectCount: 10,
      })
      const row = await f.project(
        "pg055-repeated-owner",
        f.departmentA.id,
        f.serviceA.id,
        "PLANNED",
      )
      await f.prisma.project.update({
        where: { id: row.id },
        data: { clientId: "pg055-rank-0" },
      })
      const response = await f.overview(f.headToken)
      assert.equal(response.status, 200)
      const after = (await response.json()) as typeof body
      assert.deepEqual(after.clientDistribution, [
        { id: "pg055-rank-0", name: "Unassigned client", projectCount: 11 },
        ...body.clientDistribution.slice(1),
      ])
      lane.diagnostic(
        JSON.stringify({
          V028: body.clientDistribution[0],
          V029: after.clientDistribution[0],
        }),
      )
    },
  )
})

test("PG-055-T009 deadline cap and ordering", async (t) => {
  const f = await fixture(t)
  const today = new Date()
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    dateStyle: "short",
  }).format(today)
  assert.match(date, /^\d{4}-\d{2}-\d{2}$/)
  const yesterday = new Date(Date.parse(date + "T00:00:00Z") - 86400000)
    .toISOString()
    .slice(0, 10)
  const names = Array.from({ length: 10 }, (_, index) =>
    String(index).padStart(2, "0"),
  )
  await f.prisma.project.update({
    where: { id: f.assignedA.id },
    data: {
      workPlan: {
        phases: [
          {
            id: "phase",
            title: "Phase",
            tasks: [date, yesterday].flatMap((dueDate, bucket) =>
              [...names].reverse().map((key) => ({
                id: bucket + "-" + key,
                title: key,
                role: "Reviewer",
                status: "NOT_STARTED",
                dueDate,
              })),
            ),
          },
        ],
      },
    },
  })
  for (const [variant, field, counter, bucket] of [
    ["V046", "upcomingDeadlines", "upcomingTasks", 0],
    ["V047", "overdueTaskList", "overdueTasks", 1],
  ] as const) {
    await t.test(variant, async (lane) => {
      const response = await f.overview(f.headToken)
      assert.equal(response.status, 200)
      const body = (await response.json()) as Record<
        typeof field,
        { id: string; title: string }[]
      > & { totals: Record<typeof counter, number> }
      assert.equal(body.totals[counter], 10)
      assert.deepEqual(
        body[field].map(({ id }) => id),
        names.slice(0, 8).map((key) => bucket + "-" + key),
      )
      lane.diagnostic(
        JSON.stringify({
          variant,
          counter: body.totals[counter],
          rows: body[field],
        }),
      )
    })
  }
  await t.test("V048 same day Title and Project name", async (lane) => {
    const syntheticTask = (id: string, title: string, dueDate: string) => ({
      id,
      title,
      dueDate,
      status: "NOT_STARTED",
      role: "Reviewer",
    })
    for (const [id, label] of [
      [f.assignedA.id, "Alpha"],
      ["pg055-project-a-unassigned", "Beta"],
    ] as const) {
      await f.prisma.project.update({
        where: { id },
        data: {
          name: label,
          workPlan: {
            phases: [
              {
                id: "phase",
                title: "Phase",
                tasks: [
                  syntheticTask(label + "-z", "Zulu", date),
                  syntheticTask(label + "-a", "Able", date),
                  syntheticTask(label + "-old-z", "Zulu", yesterday),
                  syntheticTask(label + "-old-a", "Able", yesterday),
                ],
              },
            ],
          },
        },
      })
    }
    const response = await f.overview(f.headToken)
    assert.equal(response.status, 200)
    const body = (await response.json()) as {
      upcomingDeadlines: { id: string }[]
      overdueTaskList: { id: string }[]
    }
    assert.deepEqual(
      body.upcomingDeadlines.map(({ id }) => id),
      ["Alpha-a", "Beta-a", "Alpha-z", "Beta-z"],
    )
    assert.deepEqual(
      body.overdueTaskList.map(({ id }) => id),
      ["Alpha-old-a", "Beta-old-a", "Alpha-old-z", "Beta-old-z"],
    )
    lane.diagnostic(JSON.stringify(body))
  })
  await t.test("V049 blank title still occupies SQL cap", async (lane) => {
    await f.prisma.project.update({
      where: { id: "pg055-project-a-unassigned" },
      data: { workPlan: { phases: [] } },
    })
    await f.prisma.project.update({
      where: { id: f.assignedA.id },
      data: {
        workPlan: {
          phases: [
            {
              id: "phase",
              title: "Phase",
              tasks: names.map((name, index) => ({
                id: "case-" + name,
                title: index ? name : "",
                role: "Reviewer",
                status: "NOT_STARTED",
                dueDate: date,
              })),
            },
          ],
        },
      },
    })
    const response = await f.overview(f.headToken)
    assert.equal(response.status, 200)
    const body = (await response.json()) as {
      totals: { upcomingTasks: number }
      upcomingDeadlines: { id: string }[]
    }
    assert.equal(body.totals.upcomingTasks, 10)
    assert.deepEqual(
      body.upcomingDeadlines.map(({ id }) => id),
      names.slice(1, 8).map((name) => "case-" + name),
    )
    lane.diagnostic(JSON.stringify(body))
  })
})

test("PG-055-T010 read integrity and server error", async (t) => {
  const connect = PrismaPg.prototype.connect
  let fault = false
  let hits = 0
  PrismaPg.prototype.connect = async function () {
    const adapter = await connect.call(this)
    const start = adapter.startTransaction.bind(adapter)
    adapter.startTransaction = async (...args) => {
      const tx = await start(...args)
      const query = tx.queryRaw.bind(tx)
      tx.queryRaw = async (request) => {
        if (fault && request.sql.includes('AS "overdueTaskList"')) {
          hits++
          throw new Error("PG-055 injected analytics query fault")
        }
        return query(request)
      }
      return tx
    }
    return adapter
  }
  t.after(() => {
    PrismaPg.prototype.connect = connect
  })
  const f = await fixture(t)
  for (const [variant, token, status] of [
    ["V050", f.headToken, 200],
    ["V051", f.headToken, 200],
    ["V052", f.sessions.get(f.staffA.id), 403],
    ["V053", f.headToken, 500],
  ] as const) {
    await t.test(variant, async (lane) => {
      if (variant === "V050") {
        await f.prisma.session.updateMany({
          where: { userId: f.headA.id },
          data: { lastActiveAt: new Date(0) },
        })
      }
      const sessions = await f.prisma.session.findMany({
        orderBy: { id: "asc" },
        select: { id: true, userId: true, lastActiveAt: true },
      })
      const before = await protectedState(f.db, true)
      fault = variant === "V053"
      try {
        const response = await f.overview(token)
        const body = (await response.json()) as Record<string, unknown>
        lane.diagnostic(
          JSON.stringify({
            variant,
            status: response.status,
            faultHits: hits,
            correlationId: response.headers.get("x-correlation-id"),
          }),
        )
        assert.equal(response.status, status)
        if (status >= 400) assert.equal("totals" in body, false)
        if (fault) assert.equal(hits, 1)
        if (!fault) assert.deepEqual(await protectedState(f.db, true), before)
        const active = await f.prisma.session.findMany({
          orderBy: { id: "asc" },
          select: { id: true, userId: true, lastActiveAt: true },
        })
        if (variant === "V050") {
          const changed = active.filter(
            (row, index) =>
              +row.lastActiveAt! !== +sessions[index].lastActiveAt!,
          )
          assert.deepEqual(
            changed.map(({ userId }) => userId),
            [f.headA.id],
          )
        } else {
          assert.deepEqual(active, sessions)
        }
        if (fault) {
          const correlationId = response.headers.get("x-correlation-id")
          assert.match(correlationId ?? "", /^[a-f0-9-]{36}$/)
          let after = await protectedState(f.db, true)
          for (
            let attempt = 0;
            attempt < 25 &&
            !after.ProjectManagementLog.some(
              ({ row }) => row.correlationId === correlationId,
            );
            attempt++
          ) {
            await new Promise((resolve) => setTimeout(resolve, 20))
            after = await protectedState(f.db, true)
          }
          const incidents = after.ProjectManagementLog.filter(
            ({ row }) => row.correlationId === correlationId,
          )
          assert.equal(incidents.length, 1)
          const [{ row: incident }] = incidents
          assert.deepEqual(
            [
              incident.event,
              incident.outcome,
              incident.status,
              incident.actorId,
              incident.actorRole,
            ],
            ["API_FAILURE", "FAILURE", 500, f.headA.id, "STAFF"],
          )
          assert.match(
            String(incident.endpoint),
            /^GET \/api\/project-workspace\/overview$/,
          )
          assert.deepEqual(
            {
              ...after,
              ProjectManagementLog: after.ProjectManagementLog.filter(
                (row) => !incidents.includes(row),
              ),
            },
            before,
          )
          lane.diagnostic(
            JSON.stringify({
              variant,
              correlationId,
              incident,
              protectedState: "equal excluding exact correlated incident",
            }),
          )
        }
      } finally {
        fault = false
      }
    })
  }
})
