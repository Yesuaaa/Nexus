import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import type { Prisma, Role } from "../../../src/generated/prisma/client.js"
import { startPgliteApp } from "../../support/pglite-app.js"
import { actor, on, seedWorkload, week } from "../../support/pg044-workload.js"
import { pg057Snapshot } from "../../support/pg057-inbox.js"

test(
  "PG-063 T007 separates weekly allocations from the eligible project picker",
  { timeout: 120000 },
  async (t) => {
    const { prisma, db, base } = await startPgliteApp(t)
    const seed = await seedWorkload(prisma)
    const foreignDepartment = await prisma.department.create({
      data: { name: "PG063 foreign project scope" },
    })
    const foreignAccount = await actor(
      prisma,
      "pg063-foreign-allocation",
      "STAFF",
    )
    const former = await prisma.employee.create({
      data: {
        employeeId: "PG063-PICKER-FORMER",
        fullName: "Synthetic former assignee",
        userId: foreignAccount.user.id,
        departmentId: foreignDepartment.id,
      },
    })
    const service = await prisma.service.create({
      data: { name: "PG063 project picker", description: "Synthetic" },
    })
    const targets: {
      label: string
      id: string
      weeklyHours: number
      picker: boolean
      overlap: boolean
    }[] = []
    for (const [index, spec] of [
      [
        "Sunday midnight",
        "PLANNED",
        "2026-11-15T00:00:00.000Z",
        null,
        false,
        true,
        true,
      ],
      [
        "Sunday noon",
        "IN_PROGRESS",
        "2026-11-15T12:00:00.000Z",
        null,
        false,
        true,
        false,
      ],
      [
        "Monday equality",
        "IN_PROGRESS",
        null,
        "2026-11-09T00:00:00.000Z",
        false,
        true,
        true,
      ],
      [
        "Earlier end",
        "PLANNED",
        null,
        "2026-11-08T00:00:00.000Z",
        false,
        true,
        false,
      ],
      ["Null bounds", "ON_HOLD", null, null, false, false, true],
      ["Terminal project", "COMPLETED", null, null, false, false, false],
      ["Foreign picker project", "PLANNED", null, null, true, false, false],
    ].entries()) {
      const [label, status, start, end, foreign, picker, overlap] = spec as [
        string,
        "PLANNED" | "IN_PROGRESS" | "ON_HOLD" | "COMPLETED",
        string | null,
        string | null,
        boolean,
        boolean,
        boolean,
      ]
      const request = await prisma.serviceRequest.create({
        data: {
          clientId: seed.client.user.id,
          serviceId: service.id,
          title: label,
          acceptedDepartmentId: foreign
            ? foreignDepartment.id
            : seed.department.id,
          workflow: {
            create: {
              state:
                status === "PLANNED"
                  ? "READY_FOR_ACTIVATION"
                  : "ACTIVE_PROJECT",
            },
          },
        },
      })
      const project = await prisma.project.create({
        data: {
          clientId: seed.client.user.id,
          name: label,
          requestId: request.id,
          status,
          createdAt: on(`2026-11-${10 + index}`),
        },
      })
      const weeklyHours = index + 4
      if (!foreign) {
        await prisma.projectStaff.create({
          data: {
            projectId: project.id,
            employeeId: seed.staff.id,
            approvedById: seed.head.user.id,
            weeklyHours,
            allocationStart: start ? new Date(start) : null,
            allocationEnd: end ? new Date(end) : null,
          },
        })
      }
      targets.push({ label, id: project.id, weeklyHours, picker, overlap })
    }
    const scopedProject = targets[0]
    await prisma.projectStaff.create({
      data: {
        projectId: scopedProject.id,
        employeeId: former.id,
        approvedById: seed.head.user.id,
        weeklyHours: 2,
      },
    })
    const before = await pg057Snapshot(db)
    const response = await fetch(`${base}/workload?week=${week}`, {
      headers: { authorization: `Bearer ${seed.head.token}` },
    })
    assert.equal(response.status, 200)
    const result = (await response.json()) as {
      staff: {
        id: string
        assignments: { projectId: string; weeklyHours: number }[]
      }[]
      projects: {
        id: string
        staff: { employeeId: string; employeeName: string; eligible: boolean }[]
      }[]
    }
    const row = result.staff.find(({ id }) => id === seed.staff.id)!
    for (const [index, target] of targets.entries()) {
      const id = `V${String(67 + index).padStart(3, "0")}`
      await t.test(`${id} ${target.label} A021–A023`, () => {
        assert.deepEqual(
          row.assignments
            .filter(({ projectId }) => projectId === target.id)
            .map(({ weeklyHours }) => weeklyHours),
          target.overlap ? [target.weeklyHours] : [],
        )
        assert.equal(
          result.projects.some(({ id: projectId }) => projectId === target.id),
          target.picker,
        )
      })
    }
    assert.deepEqual(
      result.projects.map(({ id }) => id),
      targets
        .filter(({ picker }) => picker)
        .reverse()
        .map(({ id }) => id),
    )
    assert.deepEqual(
      new Set(row.assignments.map(({ projectId }) => projectId)),
      new Set([
        seed.project.id,
        ...targets.filter(({ overlap }) => overlap).map(({ id }) => id),
      ]),
    )
    assert.equal(
      result.staff.some(({ id }) => id === former.id),
      false,
    )
    assert.deepEqual(
      result.projects.flatMap(({ id, staff }) =>
        staff
          .filter(({ employeeId }) => employeeId === former.id)
          .map(({ employeeName, eligible }) => ({
            id,
            employeeName,
            eligible,
          })),
      ),
      [
        {
          id: scopedProject.id,
          employeeName: "Synthetic former assignee",
          eligible: false,
        },
      ],
    )
    assert.deepEqual(await pg057Snapshot(db), before)
  },
)

test(
  "PG-063 T014 allocation boundaries and allowed overcapacity",
  { timeout: 120000 },
  async (t) => {
    const { prisma, db, base } = await startPgliteApp(t)
    const seed = await seedWorkload(prisma)
    const service = await prisma.service.create({
      data: { name: "PG063 assignment service", description: "Synthetic" },
    })
    const request = await prisma.serviceRequest.create({
      data: {
        clientId: seed.client.user.id,
        serviceId: service.id,
        title: "PG063 assignment",
        acceptedDepartmentId: seed.department.id,
        workflow: { create: { state: "READY_FOR_ACTIVATION" } },
      },
    })
    const project = await prisma.project.create({
      data: {
        clientId: seed.client.user.id,
        name: "PG063 assignment",
        requestId: request.id,
      },
    })
    const send = (weeklyHours: number, endDate: string) =>
      fetch(`${base}/workload/assignment`, {
        method: "PUT",
        headers: {
          authorization: `Bearer ${seed.head.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          projectId: project.id,
          employeeId: seed.staff.id,
          week,
          weeklyHours,
          endDate,
        }),
      })
    for (const [id, hours, endDate] of [
      ["V111", 0.25, "2026-11-15"],
      ["V112", 168, "2026-11-15"],
      ["V119", 10, week],
      ["V120", 12, "2026-11-30"],
    ] as const) {
      await t.test(`${id} A047 A048 A049`, async () => {
        const response = await send(hours, endDate)
        assert.equal(response.status, 200)
        assert.deepEqual(await response.json(), { saved: true })
        assert.deepEqual(
          (
            await db.query(
              'SELECT "weeklyHours", "allocationStart"::text, "allocationEnd"::text, "approvedById" FROM "ProjectStaff" WHERE "projectId"=$1 AND "employeeId"=$2',
              [project.id, seed.staff.id],
            )
          ).rows,
          [
            {
              weeklyHours: hours,
              allocationStart: `${week} 00:00:00`,
              allocationEnd: `${endDate} 00:00:00`,
              approvedById: seed.head.user.id,
            },
          ],
        )
        const result = await fetch(`${base}/workload?week=${week}`, {
          headers: { authorization: `Bearer ${seed.head.token}` },
        })
        assert.equal(result.status, 200)
        const payload = (await result.json()) as {
          staff: {
            id: string
            assignments: { projectId: string; weeklyHours: number }[]
          }[]
        }
        assert.equal(
          payload.staff
            .find(({ id }) => id === seed.staff.id)
            ?.assignments.find(({ projectId }) => projectId === project.id)
            ?.weeklyHours,
          hours,
        )
      })
    }
    for (const [id, hours, endDate, message] of [
      ["V113", 0, week, "Hours must be between 0 and 168"],
      ["V114", -1, week, "Hours must be between 0 and 168"],
      ["V115", 168.01, week, "Hours must be between 0 and 168"],
      ["V116", 8, "2026-11-9", "Choose an end date"],
      [
        "V117",
        8,
        "2026-02-30",
        "End date must be on or after the starting week",
      ],
      [
        "V118",
        8,
        "2026-11-08",
        "End date must be on or after the starting week",
      ],
    ] as const) {
      await t.test(`${id} A047 A050`, async () => {
        const before = await pg057Snapshot(db)
        const response = await send(hours, endDate)
        assert.equal(response.status, 400)
        assert.deepEqual(await response.json(), { error: message })
        assert.deepEqual(await pg057Snapshot(db), before)
      })
    }
  },
)

test(
  "PG-063 T010 approved leave stays in scoped planning context",
  { timeout: 120000 },
  async (t) => {
    const { prisma, db, base } = await startPgliteApp(t)
    const seed = await seedWorkload(prisma)
    const outside = await prisma.department.create({
      data: { name: "PG063 leave outside" },
    })
    const outsider = await actor(prisma, "pg063-leave-outsider", "STAFF")
    const foreign = await prisma.employee.create({
      data: {
        employeeId: "PG063-LEAVE-FOREIGN",
        fullName: "Foreign leave",
        departmentId: outside.id,
        userId: outsider.user.id,
      },
    })
    const policy = await prisma.attendancePolicy.create({
      data: {
        name: "PG063 Manila leave",
        timeZone: "Asia/Manila",
        days: {
          create: Array.from({ length: 7 }, (_, weekday) => ({
            weekday,
            isWorkingDay: weekday > 0 && weekday < 6,
            requiredMinutes: weekday > 0 && weekday < 6 ? 480 : 0,
          })),
        },
      },
    })
    for (const [employeeId, requestedById, entries] of [
      [
        seed.lead.id,
        seed.head.user.id,
        [
          ["2026-11-10", "APPROVED", 180],
          ["2026-11-11", "APPROVED", 60],
          ["2026-11-12", "SUBMITTED", 120],
          ["2026-11-13", "CANCELLED", 90],
          ["2026-11-14", "APPROVED", 0],
          ["2026-11-16", "APPROVED", 120],
        ],
      ],
      [foreign.id, outsider.user.id, [["2026-11-10", "APPROVED", 360]]],
    ] as const) {
      const assignment = await prisma.attendancePolicyAssignment.create({
        data: {
          employeeId,
          policyId: policy.id,
          effectiveFrom: on("2026-11-02"),
        },
      })
      for (const [date, status, leaveMinutes] of entries) {
        await prisma.leaveRequest.create({
          data: {
            requestKey: randomUUID(),
            employeeId,
            requestedById,
            type: "ANNUAL",
            status,
            reason: "Synthetic scoped leave",
            startDate: on(date),
            endDate: on(date),
            days: {
              create: {
                employeeId,
                assignmentId: assignment.id,
                workDate: on(date),
                timeZone: "Asia/Manila",
                policyName: policy.name,
                baseRequiredMinutes: 480,
                leaveMinutes,
              },
            },
          },
        })
      }
    }
    const conversation = await prisma.requestConversation.create({
      data: { clientId: seed.client.user.id, departmentId: seed.department.id },
    })
    const minutes = [
      ["2026-11-09T15:00:00Z", "2026-11-09T16:00:00Z", false],
      ["2026-11-09T16:00:00Z", "2026-11-09T17:00:00Z", true],
    ] as const
    const expectedCommitments: { id: string; overlapsLeave: boolean }[] = []
    for (const [start, end, overlapsLeave] of minutes) {
      const meeting = await prisma.conversationMeeting.create({
        data: {
          conversationId: conversation.id,
          clientActionId: randomUUID(),
          startsAt: new Date(start),
          endsAt: new Date(end),
          status: "SCHEDULED",
          location: "Synthetic",
          notes: "Synthetic",
        },
      })
      expectedCommitments.push({ id: `meeting-${meeting.id}`, overlapsLeave })
    }
    for (const [id, predicate] of [
      ["V082", "approved 180+60"],
      ["V083", "pending and cancelled excluded"],
      ["V084", "foreign leave excluded"],
      ["V085", "Manila boundary"],
      ["V086", "ordinary roster member"],
    ] as const) {
      await t.test(`${id} ${predicate} A032–A034`, async () => {
        const before = await pg057Snapshot(db)
        const response = await fetch(`${base}/workload?week=${week}`, {
          headers: { authorization: `Bearer ${seed.head.token}` },
        })
        assert.equal(response.status, 200)
        type Row = {
          id: string
          capacity: { scheduledHours: number; timeOffHours: number } | null
          planning: {
            approvedLeave: unknown[]
            approvedLeaveHours: number
            commitments: { id: string; overlapsLeave: boolean }[]
          }
        }
        const { staff } = (await response.json()) as { staff: Row[] }
        assert.equal(
          staff.some(({ id: employeeId }) => employeeId === foreign.id),
          false,
        )
        const head = staff.find(
          ({ id: employeeId }) => employeeId === seed.lead.id,
        )!
        assert.deepEqual(head.planning.approvedLeave, [
          { workDate: "2026-11-10", minutes: 180 },
          { workDate: "2026-11-11", minutes: 60 },
        ])
        assert.equal(head.planning.approvedLeaveHours, 4)
        assert.deepEqual(
          head.planning.commitments.map(({ id, overlapsLeave }) => ({
            id,
            overlapsLeave,
          })),
          expectedCommitments,
        )
        assert.equal(head.capacity, null)
        const member = staff.find(
          ({ id: employeeId }) => employeeId === seed.staff.id,
        )!
        assert.deepEqual(member.planning.approvedLeave, [])
        assert.equal(member.planning.approvedLeaveHours, 0)
        assert.equal(member.capacity?.scheduledHours, 40)
        assert.equal(member.capacity?.timeOffHours, 8)
        assert.deepEqual(await pg057Snapshot(db), before)
      })
    }
  },
)

test(
  "PG-063 T012 validates capacity boundaries and protects stored state",
  { timeout: 120000 },
  async (t) => {
    const { prisma, db, base } = await startPgliteApp(t)
    const local = await prisma.department.create({
      data: { name: "PG063 Capacity" },
    })
    const foreign = await prisma.department.create({
      data: { name: "PG063 Outside" },
    })
    const actor = (name: string, departmentId: string) =>
      prisma.user.create({
        data: {
          fullName: name,
          email: `${name}@pg063.test`,
          passwordHash: "test-only",
          role: "STAFF",
          departmentId,
        },
      })
    const head = await actor("capacity-head", local.id)
    const alice = await actor("capacity-alice", local.id)
    const outsider = await actor("capacity-foreign", foreign.id)
    await prisma.department.update({
      where: { id: local.id },
      data: { headId: head.id },
    })
    const target = await prisma.employee.create({
      data: {
        employeeId: "PG063-CAP-LOCAL",
        fullName: "Capacity Alice",
        userId: alice.id,
        departmentId: local.id,
      },
    })
    const other = await prisma.employee.create({
      data: {
        employeeId: "PG063-CAP-FOREIGN",
        fullName: "Capacity Foreign",
        userId: outsider.id,
        departmentId: foreign.id,
      },
    })
    const { token } = await issueSession(head)
    const week = "2026-11-09"
    const mutate = (input: Record<string, unknown>) =>
      fetch(`${base}/workload/capacity`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          employeeId: target.id,
          week,
          scheduledHours: 40,
          timeOffHours: 0,
          ...input,
        }),
      })
    const { rows: tables } = await db.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
    )
    async function snapshot(excludeAllowed: boolean) {
      const observed: Record<string, unknown[]> = {}
      for (const { tablename } of tables) {
        if (!/^[A-Za-z0-9_]+$/.test(tablename))
          throw new Error("Unexpected owned table name")
        const expression =
          tablename === "Session"
            ? "to_jsonb(t) - 'lastActiveAt'"
            : tablename === "Employee" && excludeAllowed
              ? "CASE WHEN id = $1 THEN to_jsonb(t) - 'updatedAt' ELSE to_jsonb(t) END"
              : "to_jsonb(t)"
        if (
          excludeAllowed &&
          (tablename === "WorkloadCapacity" ||
            tablename === "ServiceOperationLog")
        )
          continue
        const values =
          tablename === "Employee" && excludeAllowed ? [target.id] : []
        const { rows } = await db.query(
          `SELECT ${expression} AS record FROM "${tablename}" t ORDER BY 1`,
          values,
        )
        observed[tablename] = rows
      }
      return observed
    }
    for (const [id, scheduledHours, timeOffHours] of [
      ["V093", 0, 0],
      ["V094", 168, 168],
      ["V095", 37.1, 0],
    ] as const) {
      await t.test(id, async () => {
        const before = await snapshot(true)
        const oldCapacity = await prisma.workloadCapacity.findMany({
          orderBy: { id: "asc" },
        })
        const oldAudit = await prisma.serviceOperationLog.findMany({
          orderBy: { id: "asc" },
        })
        const response = await mutate({ scheduledHours, timeOffHours })
        assert.equal(response.status, 200, "A040")
        assert.deepEqual(await response.json(), { saved: true }, "A040")
        const persisted = await prisma.workloadCapacity.findUniqueOrThrow({
          where: { employeeId_week: { employeeId: target.id, week } },
        })
        assert.deepEqual(
          persisted,
          {
            id: oldCapacity[0]?.id ?? persisted.id,
            employeeId: target.id,
            week,
            scheduledHours,
            timeOffHours,
            updatedById: head.id,
          },
          "A042",
        )
        assert.deepEqual(
          await prisma.workloadCapacity.findMany(),
          [persisted],
          "A042",
        )
        const newLogs = await prisma.serviceOperationLog.findMany({
          orderBy: { id: "asc" },
        })
        const priorIds = new Set(oldAudit.map(({ id }) => id))
        assert.deepEqual(
          newLogs.filter(({ id }) => priorIds.has(id)),
          oldAudit,
          "A042",
        )
        const added = newLogs.filter(({ id }) => !priorIds.has(id))
        assert.equal(added.length, 1, "A042")
        assert.equal(added[0].event, "CAPACITY_UPDATED", "A042")
        assert.equal(added[0].actorId, head.id, "A042")
        assert.equal(added[0].subjectId, target.id, "A042")
        const expectedChanges: {
          field: string
          before: number | string | null
          after: number | string
        }[] = [
          {
            field: "Scheduled hours",
            before: oldCapacity[0]?.scheduledHours ?? null,
            after: scheduledHours,
          },
          {
            field: "Time off hours",
            before: oldCapacity[0]?.timeOffHours ?? null,
            after: timeOffHours,
          },
        ]
        if (id === "V093")
          expectedChanges.unshift({
            field: "Week",
            before: null,
            after: week,
          })
        assert.deepEqual(added[0].changes, expectedChanges, "A042")
        assert.deepEqual(await snapshot(true), before, "A042 protected records")
      })
    }
    const hours = "Hours must be between 0 and 168"
    const employee = "Choose staff with an active account in your department"
    const invalid: [string, Record<string, unknown>, number, string][] = [
      ["V096", { scheduledHours: -1 }, 400, hours],
      ["V097", { scheduledHours: 168.01 }, 400, hours],
      ["V098", { scheduledHours: "40" }, 400, hours],
      ["V099", { scheduledHours: null }, 400, hours],
      [
        "V100",
        { scheduledHours: 8, timeOffHours: 9 },
        400,
        "Time off cannot exceed scheduled hours",
      ],
      ["V101", { week: "2026-11-9" }, 400, "Choose a valid week"],
      ["V102 foreign", { employeeId: other.id }, 404, employee],
      ["V102 missing", { employeeId: "pg063-missing" }, 404, employee],
    ]
    for (const [id, input, status, error] of invalid) {
      await t.test(id, async () => {
        const before = await snapshot(false)
        const response = await mutate(input)
        assert.equal(response.status, status, "A040")
        assert.deepEqual(await response.json(), { error }, "A040")
        assert.deepEqual(await snapshot(false), before, "A041")
      })
    }
  },
)

test(
  "PG-063 T003 workload roster uses current scoped STAFF accounts",
  { timeout: 120000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const local = await prisma.department.create({
      data: { name: "PG063 Planning" },
    })
    const foreign = await prisma.department.create({
      data: { name: "PG063 Foreign" },
    })
    const localTeam = await prisma.team.create({
      data: { departmentId: local.id, name: "Planning Team" },
    })
    const foreignTeam = await prisma.team.create({
      data: { departmentId: foreign.id, name: "Foreign Team" },
    })
    const account = (
      name: string,
      role: Role = "STAFF",
      extra: Partial<Prisma.UserUncheckedCreateInput> = {},
    ) =>
      prisma.user.create({
        data: {
          fullName: name,
          email: `${name.toLowerCase()}@pg063.test`,
          passwordHash: "test-only",
          role,
          departmentId: local.id,
          ...extra,
        },
      })
    const head = await account("Head")
    await prisma.department.update({
      where: { id: local.id },
      data: { headId: head.id },
    })
    const { token } = await issueSession(head)
    const employee = (
      name: string,
      extra: Partial<Prisma.EmployeeUncheckedCreateInput>,
    ) =>
      prisma.employee.create({
        data: {
          employeeId: `PG063-${name}`,
          fullName: name,
          departmentId: local.id,
          ...extra,
        },
      })
    const alice = await employee("Alice", {
      userId: (await account("Alice")).id,
      position: "Planner",
      profileSpecialties: ["Synthetic scheduling"],
      teamId: localTeam.id,
    })
    const bea = await employee("Bea", {
      userId: (await account("Bea")).id,
      status: "ON_LEAVE",
    })
    const cody = await employee("Cody", {
      userId: (await account("Cody")).id,
      status: "INACTIVE",
    })
    const week = "2026-11-09"
    await prisma.workloadCapacity.create({
      data: {
        employeeId: alice.id,
        week,
        scheduledHours: 40,
        timeOffHours: 8,
        updatedById: head.id,
      },
    })
    const expectedRoster = [
      {
        id: alice.id,
        fullName: "Alice",
        position: "Planner",
        profileSpecialties: ["Synthetic scheduling"],
        status: "ACTIVE",
        team: { id: localTeam.id, name: localTeam.name },
      },
      {
        id: bea.id,
        fullName: "Bea",
        position: null,
        profileSpecialties: [],
        status: "ON_LEAVE",
        team: null,
      },
      {
        id: cody.id,
        fullName: "Cody",
        position: null,
        profileSpecialties: [],
        status: "INACTIVE",
        team: null,
      },
    ]
    type Row = (typeof expectedRoster)[number] & {
      capacity: { scheduledHours: number; timeOffHours: number } | null
      assignments: unknown[]
    }
    const read = async () => {
      const response = await fetch(`${base}/workload?week=${week}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      assert.equal(response.status, 200)
      return (await response.json()) as {
        week: string
        staff: Row[]
        projects: unknown[]
      }
    }
    const baseline = await read()
    const observe = async () => {
      const { staff, projects } = await read()
      assert.deepEqual(
        staff.map((row) => row.id),
        [alice.id, bea.id, cody.id],
        "A007",
      )
      assert.deepEqual(
        staff.map(
          ({ id, fullName, position, profileSpecialties, status, team }) => ({
            id,
            fullName,
            position,
            profileSpecialties,
            status,
            team,
          }),
        ),
        expectedRoster,
        "A008 and A009",
      )
      for (const row of staff) {
        assert.equal(Object.hasOwn(row, "userId"), false, "A010")
        assert.equal(Object.hasOwn(row, "projectAssignments"), false, "A010")
      }
      assert.deepEqual(
        staff.map(
          (row) =>
            row.capacity && {
              scheduledHours: row.capacity.scheduledHours,
              timeOffHours: row.capacity.timeOffHours,
            },
        ),
        [{ scheduledHours: 40, timeOffHours: 8 }, null, null],
        "A011",
      )
      assert.deepEqual(
        staff.map((row) => row.assignments),
        [[], [], []],
        "A011",
      )
      assert.deepEqual(staff, baseline.staff, "A011")
      assert.deepEqual(projects, [], "A011")
    }
    await t.test("V038 active, on-leave and inactive employees", observe)
    await t.test("V039 no linked account", async () => {
      await employee("Unlinked", {})
      await observe()
    })
    await t.test("V040 disabled and deleted accounts", async (v) => {
      await v.test("disabled", async () => {
        await employee("Disabled", {
          userId: (await account("Disabled", "STAFF", { isActive: false })).id,
        })
        await observe()
      })
      await v.test("deleted", async () => {
        await employee("Deleted", {
          userId: (
            await account("Deleted", "STAFF", {
              accountDeletedAt: new Date("2026-11-01T00:00:00Z"),
            })
          ).id,
        })
        await observe()
      })
    })
    await t.test("V041 linked USER", async () => {
      await employee("WrongRole", {
        userId: (await account("WrongRole", "USER")).id,
      })
      await observe()
    })
    await t.test(
      "V042 foreign department, team and capacity do not enter roster",
      async () => {
        const henry = await employee("Henry", {
          departmentId: foreign.id,
          teamId: foreignTeam.id,
          userId: (
            await account("Henry", "STAFF", { departmentId: foreign.id })
          ).id,
        })
        await prisma.workloadCapacity.create({
          data: {
            employeeId: henry.id,
            week,
            scheduledHours: 168,
            timeOffHours: 0,
            updatedById: head.id,
          },
        })
        await observe()
      },
    )
  },
)
