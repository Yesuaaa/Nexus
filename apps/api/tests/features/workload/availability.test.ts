import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import type { Role } from "../../../src/generated/prisma/client.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { startPgliteApp } from "../../support/pglite-app.js"
import { listInternalCalendar } from "../../../src/features/projects/calendar.service.js"
import { listClientCalendar } from "../../../src/features/projects/client-calendar.service.js"
import {
  signAccessToken,
  verifyAccessToken,
} from "../../../src/features/auth/auth.jwt.js"

test(
  "workload uses HR policy context without inventing availability",
  { timeout: 120000 },
  async (t) => {
    const { prisma, base, db } = await startPgliteApp(t)
    const department = await prisma.department.create({
      data: { name: "Planning" },
    })
    const outside = await prisma.department.create({
      data: { name: "Outside" },
    })
    async function actor(
      name: string,
      role: Role = "STAFF",
      departmentId = department.id,
    ) {
      const user = await prisma.user.create({
        data: {
          email: `${name}@planning.test`,
          fullName: name,
          passwordHash: "test-only",
          role,
          departmentId,
        },
      })
      const employee = await prisma.employee.create({
        data: {
          employeeId: `PLAN-${name}`,
          fullName: name,
          departmentId,
          userId: user.id,
        },
      })
      return { user, employee, token: (await issueSession(user)).token }
    }
    const head = await actor("head"),
      staff = await actor("staff"),
      foreign = await actor("foreign", "STAFF", outside.id),
      admin = await actor("admin", "ADMIN"),
      client = await actor("client", "USER")
    await prisma.department.update({
      where: { id: department.id },
      data: { headId: head.user.id },
    })
    await prisma.department.update({
      where: { id: outside.id },
      data: { headId: foreign.user.id },
    })
    async function policy(
      name: string,
      requiredMinutes: number,
      timeZone = "Asia/Manila",
    ) {
      return prisma.attendancePolicy.create({
        data: {
          name,
          timeZone,
          days: {
            create: Array.from({ length: 7 }, (_, weekday) => ({
              weekday,
              isWorkingDay: weekday > 0 && weekday < 6,
              requiredMinutes: weekday > 0 && weekday < 6 ? requiredMinutes : 0,
            })),
          },
        },
      })
    }
    const first = await policy("Flexible six hours", 360)
    const second = await policy("Flexible four hours", 240, "America/New_York")
    await prisma.attendancePolicyAssignment.createMany({
      data: [
        {
          employeeId: staff.employee.id,
          policyId: first.id,
          effectiveFrom: new Date("2026-01-01"),
          effectiveUntil: new Date("2026-11-11"),
        },
        {
          employeeId: staff.employee.id,
          policyId: second.id,
          effectiveFrom: new Date("2026-11-11"),
        },
        {
          employeeId: head.employee.id,
          policyId: first.id,
          effectiveFrom: new Date("2026-11-11"),
        },
        {
          employeeId: foreign.employee.id,
          policyId: first.id,
          effectiveFrom: new Date("2026-01-01"),
        },
      ],
    })
    await prisma.workloadCapacity.create({
      data: {
        employeeId: staff.employee.id,
        week: "2026-11-09",
        scheduledHours: 30,
        timeOffHours: 6,
        updatedById: head.user.id,
      },
    })
    const project = await prisma.project.create({
      data: {
        clientId: client.user.id,
        name: "Existing commitment",
        status: "IN_PROGRESS",
      },
    })
    await prisma.projectStaff.create({
      data: {
        projectId: project.id,
        employeeId: staff.employee.id,
        approvedById: head.user.id,
        weeklyHours: 28,
        allocationStart: new Date("2026-11-13"),
        allocationEnd: new Date("2026-11-16"),
      },
    })
    const conversation = await prisma.requestConversation.create({
      data: { clientId: client.user.id, departmentId: department.id },
    })
    async function meeting(
      start: string,
      end: string,
      status: "SCHEDULED" | "CANCELLED" | "COMPLETED" = "SCHEDULED",
      conversationId = conversation.id,
    ) {
      return prisma.conversationMeeting.create({
        data: {
          conversationId,
          clientActionId: randomUUID(),
          startsAt: new Date(start),
          endsAt: new Date(end),
          location: "Online",
          notes: "Planning",
          status,
        },
      })
    }
    const overnight = await meeting(
      "2026-11-13T20:00:00Z",
      "2026-11-14T04:00:00Z",
    )
    const intersecting = await meeting(
      "2026-11-14T03:00:00Z",
      "2026-11-14T05:00:00Z",
    )
    const adjacent = await meeting(
      "2026-11-14T05:00:00Z",
      "2026-11-14T06:00:00Z",
    ) // Adjacent, not overlapping.
    const cancelled = await meeting(
      "2026-11-14T02:00:00Z",
      "2026-11-14T06:00:00Z",
      "CANCELLED",
    )
    const completed = await meeting(
      "2026-11-14T02:00:00Z",
      "2026-11-14T06:00:00Z",
      "COMPLETED",
    )
    await meeting("2026-11-16T00:00:00Z", "2026-11-16T01:00:00Z") // Next week.
    const otherConversation = await prisma.requestConversation.create({
      data: { clientId: client.user.id, departmentId: outside.id },
    })
    await meeting(
      "2026-11-14T03:00:00Z",
      "2026-11-14T07:00:00Z",
      "SCHEDULED",
      otherConversation.id,
    )
    const service = await prisma.service.create({
      data: { name: "Planning service", description: "Test" },
    })
    const request = await prisma.serviceRequest.create({
      data: {
        clientId: client.user.id,
        serviceId: service.id,
        title: "Planning request",
        acceptedDepartmentId: department.id,
        workflow: { create: {} },
      },
    })
    const consultation = await prisma.workflowConsultation.create({
      data: {
        requestId: request.id,
        startsAt: new Date("2026-11-12T12:00:00Z"),
        endsAt: new Date("2026-11-12T13:00:00Z"),
        location: "Online",
      },
    })

    type Planning = {
      requirement: {
        totalHours: number | null
        knownHours: number
        days: {
          workDate: string
          requiredMinutes: number | null
          timeZone: string | null
          isWorkingDay: boolean | null
        }[]
      }
      confirmedAvailableSlots: null
      commitments: { id: string; startsAt: string; endsAt: string }[]
      overlaps: { firstId: string; secondId: string }[]
    }
    type Row = {
      id: string
      capacity: { scheduledHours: number; timeOffHours: number } | null
      assignments: { weeklyHours: number }[]
      planning: Planning
    }
    async function get(who = head, week = "2026-11-09") {
      return fetch(`${base}/workload?week=${week}`, {
        headers: { authorization: `Bearer ${who.token}` },
      })
    }
    async function rows(who = head, week?: string) {
      const response = await get(who, week)
      assert.equal(response.status, 200, await response.clone().text())
      return ((await response.json()) as { staff: Row[] }).staff
    }
    await t.test(
      "effective policy dates preserve flexible daily targets and rest days",
      async () => {
        const result = await rows()
        const member = result.find((row) => row.id === staff.employee.id)!
        assert.equal(member.planning.requirement.totalHours, 24)
        assert.deepEqual(
          member.planning.requirement.days.map((day) => day.requiredMinutes),
          [360, 360, 240, 240, 240, 0, 0],
        )
        assert.equal(
          member.planning.requirement.days[2]!.timeZone,
          "America/New_York",
        )
        assert.equal(member.planning.requirement.days[5]!.isWorkingDay, false)
        assert.equal(member.capacity!.scheduledHours, 30)
        assert.equal(member.capacity!.timeOffHours, 6)
        assert.equal(member.assignments[0]!.weeklyHours, 28) // Full overlapping week, no proration.
        assert.equal(member.planning.confirmedAvailableSlots, null)
        const headRow = result.find((row) => row.id === head.employee.id)!
        assert.equal(headRow.planning.requirement.totalHours, null)
        assert.equal(headRow.planning.requirement.knownHours, 18)
        assert.equal(
          headRow.planning.requirement.days[0]!.requiredMinutes,
          null,
        )
        assert.equal(headRow.capacity, null) // Policy is not substituted for missing capacity.
        assert.equal(
          result.some((row) => row.id === foreign.employee.id),
          false,
        )
        const next = (await rows(head, "2026-11-16")).find(
          (row) => row.id === staff.employee.id,
        )!
        assert.equal(next.planning.requirement.totalHours, 20)
        assert.equal(next.capacity, null)
        assert.equal(next.assignments.length, 1) // Existing inclusive allocation end.
      },
    )
    await t.test(
      "known busy times and overlaps belong only to the current head",
      async () => {
        const result = await rows()
        const headRow = result.find((row) => row.id === head.employee.id)!
        assert.equal(headRow.planning.commitments.length, 4)
        assert.equal(headRow.planning.overlaps.length, 1)
        assert.ok(
          headRow.planning.commitments.some(
            (item) =>
              item.startsAt === "2026-11-13T20:00:00.000Z" &&
              item.endsAt === "2026-11-14T04:00:00.000Z",
          ),
        )
        assert.deepEqual(
          result.find((row) => row.id === staff.employee.id)!.planning
            .commitments,
          [],
        )
        assert.equal((await rows(foreign))[0]!.planning.commitments.length, 1)
      },
    )
    await t.test(
      "shared calendar queries retain completed history without turning it into workload commitments",
      async () => {
        const internal = await listInternalCalendar(head.user.id, "mine")
        const clients = await listClientCalendar(client.user.id)
        for (const events of [internal.events, clients]) {
          assert.ok(
            events.some(
              (event) =>
                event.id === `meeting-${completed.id}` && event.completed,
            ),
          )
          assert.equal(
            events.some((event) => event.id === `meeting-${cancelled.id}`),
            false,
          )
        }
        const headRow = (await rows()).find(
          (row) => row.id === head.employee.id,
        )!
        assert.equal(headRow.planning.commitments.length, 4)
      },
    )
    await t.test(
      "clock-in and overnight actual hours do not alter planning or allocations",
      async () => {
        const before = await rows()
        const session = await prisma.attendanceWorkSession.create({
          data: {
            employeeId: staff.employee.id,
            startedAt: new Date("2026-11-13T20:00:00-05:00"),
          },
        })
        assert.deepEqual(await rows(), before)
        await prisma.attendanceWorkSession.update({
          where: { id: session.id },
          data: { endedAt: new Date("2026-11-14T04:00:00-05:00") },
        })
        assert.deepEqual(await rows(), before)
        assert.equal(await prisma.projectStaff.count(), 1)
        assert.equal(await prisma.workloadCapacity.count(), 1)
      },
    )
    await t.test(
      "PG-063 T008 exact weekly requirement labels and policy variants",
      async (lane) => {
        const dates = ["09", "10", "11", "12", "13", "14", "15"].map(
          (day) => `2026-11-${day}`,
        )
        function expected(
          minutes: (number | null)[],
          policies: ("first" | "second" | null)[],
        ) {
          return dates.map((workDate, index) => ({
            workDate,
            requiredMinutes: minutes[index],
            isWorkingDay: minutes[index] === null ? null : minutes[index] > 0,
            policyName:
              policies[index] === "first"
                ? first.name
                : policies[index] === "second"
                  ? second.name
                  : null,
            timeZone:
              policies[index] === "first"
                ? "Asia/Manila"
                : policies[index] === "second"
                  ? "America/New_York"
                  : null,
          }))
        }
        const complete = expected(
          [360, 360, 240, 240, 240, 0, 0],
          ["first", "first", "second", "second", "second", "second", "second"],
        )
        const missing = expected(
          [null, null, 360, 360, 360, 0, 0],
          [null, null, "first", "first", "first", "first", "first"],
        )
        for (const id of [
          "V074 midweek switch",
          "V077 explicit rest",
          "V078 time zones",
        ]) {
          await lane.test(`${id} A024 A025 A026 A027`, async () => {
            const member = (await rows()).find(
              (row) => row.id === staff.employee.id,
            )!
            assert.deepEqual(member.planning.requirement, {
              days: complete,
              knownHours: 24,
              totalHours: 24,
            })
            assert.equal(member.planning.confirmedAvailableSlots, null)
          })
        }
        await lane.test(
          "V076 missing coverage A024 A025 A026 A027",
          async () => {
            const member = (await rows()).find(
              (row) => row.id === head.employee.id,
            )!
            assert.deepEqual(member.planning.requirement, {
              days: missing,
              knownHours: 18,
              totalHours: null,
            })
            assert.equal(member.planning.confirmedAvailableSlots, null)
          },
        )
        await lane.test(
          "V075 canceled assignment A024 A025 A026 A027",
          async () => {
            const subject = await actor("pg063-cancelled-policy")
            const scheduled = await prisma.attendancePolicyAssignment.create({
              data: {
                employeeId: subject.employee.id,
                policyId: first.id,
                effectiveFrom: new Date("2026-11-09"),
              },
            })
            await prisma.attendancePolicyAssignment.update({
              where: { id: scheduled.id },
              data: { cancelledAt: new Date("2026-11-08T00:00:00Z") },
            })
            const member = (await rows()).find(
              (row) => row.id === subject.employee.id,
            )!
            assert.deepEqual(member.planning.requirement, {
              days: expected(Array(7).fill(null), Array(7).fill(null)),
              knownHours: 0,
              totalHours: null,
            })
            assert.equal(member.planning.confirmedAvailableSlots, null)
          },
        )
      },
    )
    await t.test(
      "PG-063 T009 exact commitment identity and independent planning state",
      async (lane) => {
        async function planningState() {
          const tables = [
            "AttendancePolicy",
            "AttendancePolicyDay",
            "AttendancePolicyAssignment",
            "AttendanceWorkSession",
            "AttendanceWorkday",
            "WorkloadCapacity",
            "ProjectStaff",
            "WorkflowConsultation",
            "ConversationMeeting",
          ]
          return Promise.all(
            tables.map(
              async (table) =>
                (
                  await db.query(
                    `SELECT to_jsonb(t) AS row FROM "${table}" t ORDER BY 1`,
                  )
                ).rows,
            ),
          )
        }
        const commits = [
          [
            `consultation-${consultation.id}`,
            "2026-11-12T12:00:00.000Z",
            "2026-11-12T13:00:00.000Z",
          ],
          [
            `meeting-${overnight.id}`,
            "2026-11-13T20:00:00.000Z",
            "2026-11-14T04:00:00.000Z",
          ],
          [
            `meeting-${intersecting.id}`,
            "2026-11-14T03:00:00.000Z",
            "2026-11-14T05:00:00.000Z",
          ],
          [
            `meeting-${adjacent.id}`,
            "2026-11-14T05:00:00.000Z",
            "2026-11-14T06:00:00.000Z",
          ],
        ]
        for (const id of [
          "V079 UTC and exact overlap",
          "V080 ordinary staff exclusions",
        ]) {
          await lane.test(`${id} A028 A029 A030 A031`, async () => {
            const before = await planningState()
            const list = await rows()
            const planning = list.find(
              (row) => row.id === head.employee.id,
            )!.planning
            assert.deepEqual(
              planning.commitments.map(({ id, startsAt, endsAt }) => [
                id,
                startsAt,
                endsAt,
              ]),
              commits,
            )
            assert.deepEqual(planning.overlaps, [
              {
                firstId: `meeting-${overnight.id}`,
                secondId: `meeting-${intersecting.id}`,
              },
            ])
            for (const member of list.filter(
              (row) => row.id !== head.employee.id,
            )) {
              assert.deepEqual(member.planning.commitments, [])
              assert.deepEqual(member.planning.overlaps, [])
            }
            assert.deepEqual(await planningState(), before)
          })
        }
        await lane.test(
          "V081 no mapped Employee A028 A029 A030 A031",
          async () => {
            await prisma.employee.update({
              where: { id: head.employee.id },
              data: { userId: null },
            })
            try {
              const before = await planningState()
              const list = await rows()
              assert.ok(list.some((row) => row.id === staff.employee.id))
              assert.equal(
                list.some((row) => row.id === head.employee.id),
                false,
              )
              for (const member of list) {
                assert.deepEqual(member.planning.commitments, [])
                assert.deepEqual(member.planning.overlaps, [])
              }
              assert.deepEqual(await planningState(), before)
            } finally {
              await prisma.employee.update({
                where: { id: head.employee.id },
                data: { userId: head.user.id },
              })
            }
          },
        )
      },
    )
    await t.test(
      "existing head-only permission is rechecked server-side",
      async () => {
        assert.equal(
          (await fetch(`${base}/workload?week=2026-11-09`)).status,
          401,
        )
        for (const who of [staff, admin, client])
          assert.equal((await get(who)).status, 403)
        await prisma.department.update({
          where: { id: department.id },
          data: { headId: null },
        })
        assert.equal((await get()).status, 403)
      },
    )
    await t.test(
      "PG-063 T002 direct workload authorization and independent state",
      async (lane) => {
        const superadmin = await actor("pg063-superadmin", "SUPERADMIN")
        const revoked = await actor("pg063-revoked")
        const revokedClaims = await verifyAccessToken(revoked.token)
        await prisma.session.delete({ where: { id: revokedClaims.sessionId } })
        const headClaims = await verifyAccessToken(head.token)
        const expired = await signAccessToken(
          headClaims.userId,
          headClaims.sessionId,
          new Date(Date.now() - 60_000),
        )
        const allocation = await prisma.projectStaff.findFirstOrThrow({
          where: { projectId: project.id, employeeId: staff.employee.id },
        })
        const week = "2026-11-09"
        const { rows: tables } = await db.query<{ tablename: string }>(
          "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
        )
        async function state() {
          const result: Record<string, unknown[]> = {}
          for (const { tablename } of tables) {
            if (!/^[A-Za-z0-9_]+$/.test(tablename))
              throw new Error("Unexpected owned table name")
            const value =
              tablename === "Session"
                ? "to_jsonb(t) - 'lastActiveAt'"
                : "to_jsonb(t)"
            result[tablename] = (
              await db.query(
                `SELECT ${value} AS row FROM "${tablename}" t ORDER BY 1`,
              )
            ).rows
          }
          return result
        }
        const unauthenticated = { error: "Authentication required" }
        const expiredSession = { error: "Invalid or expired session" }
        const denied = { error: "Only the department head can manage workload" }
        const unauthorized = [
          { name: "no bearer", token: "", status: 401, body: unauthenticated },
          { name: "USER", token: client.token, status: 403, body: denied },
          {
            name: "ordinary STAFF",
            token: staff.token,
            status: 403,
            body: denied,
          },
          { name: "ADMIN", token: admin.token, status: 403, body: denied },
          {
            name: "SUPERADMIN",
            token: superadmin.token,
            status: 403,
            body: denied,
          },
          { name: "former head", token: head.token, status: 403, body: denied },
        ]
        const current = await prisma.department.update({
          where: { id: department.id },
          data: { headId: head.user.id },
        })
        try {
          await lane.test("V008 A004 current head", async () => {
            assert.equal((await get()).status, 200)
          })
          await lane.test(
            "expired and revoked session lanes",
            async (sessionLane) => {
              const routes = [
                ["V010", "GET", `/workload?week=${week}`, undefined],
                [
                  "V018",
                  "PUT",
                  "/workload/capacity",
                  {
                    employeeId: staff.employee.id,
                    week,
                    scheduledHours: 40,
                    timeOffHours: 8,
                  },
                ],
                [
                  "V025",
                  "PUT",
                  "/workload/assignment",
                  {
                    employeeId: staff.employee.id,
                    projectId: project.id,
                    week,
                    weeklyHours: 8,
                    endDate: week,
                  },
                ],
                [
                  "V032",
                  "DELETE",
                  `/workload/assignment/${allocation.id}`,
                  undefined,
                ],
              ] as const
              const before = await state()
              for (const [id, method, path, body] of routes) {
                await sessionLane.test(`${id} A004 A005 A006`, async () => {
                  const response = await send(method, path, body, expired.token)
                  assert.equal(response.status, 401)
                  assert.deepEqual(await response.json(), {
                    ...expiredSession,
                    code: "ACCESS_TOKEN_EXPIRED",
                  })
                  assert.deepEqual(await state(), before)
                })
              }
              await sessionLane.test(
                "V011 A004 A005 A006 revoked session",
                async () => {
                  const response = await send(
                    "GET",
                    `/workload?week=${week}`,
                    undefined,
                    revoked.token,
                  )
                  assert.equal(response.status, 401)
                  assert.deepEqual(await response.json(), expiredSession)
                  assert.deepEqual(await state(), before)
                },
              )
            },
          )
        } finally {
          await prisma.department.update({
            where: { id: current.id },
            data: { headId: null },
          })
        }
        async function send(
          method: string,
          path: string,
          body: unknown,
          token: string,
        ) {
          return fetch(`${base}${path}`, {
            method,
            headers: {
              ...(token ? { authorization: `Bearer ${token}` } : {}),
              ...(body === undefined
                ? {}
                : { "content-type": "application/json" }),
            },
            body: body === undefined ? undefined : JSON.stringify(body),
          })
        }
        const routes = [
          [[9, 12, 13, 14, 15, 16], "GET", `/workload?week=${week}`, undefined],
          [
            [17, 19, 20, 21, 22, 23],
            "PUT",
            "/workload/capacity",
            {
              employeeId: staff.employee.id,
              week,
              scheduledHours: 40,
              timeOffHours: 8,
            },
          ],
          [
            [24, 26, 27, 28, 29, 30],
            "PUT",
            "/workload/assignment",
            {
              employeeId: staff.employee.id,
              projectId: project.id,
              week,
              weeklyHours: 8,
              endDate: week,
            },
          ],
          [
            [31, 33, 34, 35, 36, 37],
            "DELETE",
            `/workload/assignment/${allocation.id}`,
            undefined,
          ],
        ] as const
        const before = await state()
        for (const [ids, method, path, payload] of routes) {
          for (const [index, access] of unauthorized.entries()) {
            const id = `V${String(ids[index]).padStart(3, "0")}`
            await lane.test(
              `${id} ${method} ${access.name} A004 A005 A006`,
              async () => {
                const response = await send(method, path, payload, access.token)
                assert.equal(response.status, access.status)
                assert.deepEqual(await response.json(), access.body)
                assert.deepEqual(await state(), before)
              },
            )
          }
        }
      },
    )
  },
)
