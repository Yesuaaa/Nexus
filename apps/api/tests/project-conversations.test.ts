import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { checkMessageActions } from "./support/message-actions.js"
import { test } from "node:test"
import { issueSession } from "../src/features/auth/auth.service.js"
import type { Role } from "../src/generated/prisma/client.js"
import {
  applyMigrations,
  startPgliteApp,
  startPgliteDatabase,
} from "./support/pglite-app.js"
import { manilaCalendarDay } from "../src/shared/calendar-date.js"
import { reconcileProjectStaffChats } from "../src/features/internal-conversations/project-staff-chat-reconciliation.js"

test("staff chat reconciliation provisions active bookings after staff regain eligibility", async (t) => {
  const { prisma } = await startPgliteDatabase(t)
  const department = await prisma.department.create({
    data: { name: "Review Department" },
  })
  await prisma.user.createMany({
    data: [
      {
        id: "client",
        email: "client@example.com",
        role: "USER",
        passwordHash: "test-only",
      },
      {
        id: "active",
        email: "active@example.com",
        role: "STAFF",
        passwordHash: "test-only",
      },
      {
        id: "returning",
        email: "returning@example.com",
        role: "STAFF",
        passwordHash: "test-only",
        isActive: false,
      },
    ],
  })
  await prisma.employee.createMany({
    data: [
      {
        id: "staff-a",
        employeeId: "EXP-REVIEW-A",
        fullName: "Staff A",
        userId: "active",
        departmentId: department.id,
      },
      {
        id: "staff-b",
        employeeId: "EXP-REVIEW-B",
        fullName: "Staff B",
        userId: "returning",
        departmentId: department.id,
        status: "INACTIVE",
      },
    ],
  })
  const service = await prisma.service.create({
    data: { name: "Test service", description: "Test service" },
  })
  for (const [id, projectStatus, requestStatus] of [
    ["active-booking", "IN_PROGRESS", "ACTIVATED"],
    ["completed-booking", "COMPLETED", "CONCLUDED"],
  ] as const) {
    await prisma.serviceRequest.create({
      data: {
        title: id,
        clientId: "client",
        serviceId: service.id,
        acceptedDepartmentId: department.id,
        status: requestStatus,
        project: {
          create: {
            id,
            name: id,
            clientId: "client",
            status: projectStatus,
            startDate: new Date(),
            staff: {
              create: ["staff-a", "staff-b"].map((employeeId) => ({
                employeeId,
                approvedById: "active",
              })),
            },
          },
        },
      },
    })
  }

  await reconcileProjectStaffChats()
  assert.equal(await prisma.internalConversation.count(), 0)

  await prisma.$transaction(async (tx) => {
    await tx.employee.update({
      where: { id: "staff-b" },
      data: { status: "ACTIVE" },
    })
    await tx.user.update({
      where: { id: "returning" },
      data: { isActive: true },
    })
  })
  await reconcileProjectStaffChats()
  const chat = await prisma.internalConversation.findUniqueOrThrow({
    where: { projectId: "active-booking" },
  })
  assert.equal(chat.kind, "PROJECT_STAFF")

  await reconcileProjectStaffChats()
  assert.deepEqual(
    await prisma.internalConversation.findMany({
      select: { id: true, projectId: true },
    }),
    [{ id: chat.id, projectId: "active-booking" }],
  )
})

test(
  "project chats enforce current membership, group delivery, unread state and completion archives",
  { timeout: 120_000 },
  async (t) => {
    const staffNotifications: ((() => void) | undefined)[] = []
    const accessNotifications = new Map<string, () => void>()
    const { prisma, origin, db } = await startPgliteApp(t, {
      async migrate(database) {
        await applyMigrations(database)
        await database.exec(`
          CREATE SCHEMA realtime;
          CREATE TABLE realtime.test_broadcasts (payload jsonb, event text, topic text, private boolean);
          CREATE FUNCTION realtime.send(jsonb, text, text, boolean) RETURNS void LANGUAGE sql AS $$
            INSERT INTO realtime.test_broadcasts VALUES ($1, $2, $3, $4);
          $$;
        `)
      },
      app: {
        conversationRealtime: {
          async subscribeAccess(userId, onChange) {
            accessNotifications.set(userId, onChange)
            return async () => {
              accessNotifications.delete(userId)
            }
          },
          async subscribe(
            _id,
            _onChange,
            onStatus,
            topic,
            _onTyping,
            onStaffChange,
          ) {
            assert.equal(topic, "project-conversation")
            staffNotifications.push(onStaffChange)
            onStatus(true)
            return async () => {}
          },
        },
      },
    })
    const base = `${origin}/api`
    async function user(name: string, role: Role) {
      const record = await prisma!.user.create({
        data: {
          email: `${name}@example.com`,
          fullName: name,
          role,
          passwordHash: "test-only",
        },
      })
      return { ...record, token: (await issueSession(record)).token }
    }
    const client = await user("Client", "USER")
    const otherClient = await user("OtherClient", "USER")
    const staff = await user("Staff", "STAFF")
    const teammate = await user("Teammate", "STAFF")
    const outsider = await user("Outsider", "STAFF")
    const head = await user("Head", "STAFF")
    const admin = await user("Admin", "ADMIN")
    const superadmin = await user("Superadmin", "SUPERADMIN")
    const department = await prisma.department.create({
      data: { name: "Design", headId: head.id },
    })
    const team = await prisma.team.create({
      data: { name: "Design team", departmentId: department.id },
    })
    const employee = await prisma.employee.create({
      data: {
        employeeId: "CHAT-1",
        fullName: "Staff",
        userId: staff.id,
        departmentId: department.id,
        teamId: team.id,
      },
    })
    const teammateEmployee = await prisma.employee.create({
      data: {
        employeeId: "CHAT-2",
        fullName: "Teammate",
        userId: teammate.id,
        departmentId: department.id,
        teamId: team.id,
      },
    })
    const service = await prisma.service.create({
      data: { name: "Design", description: "Design service" },
    })
    const request = await prisma.serviceRequest.create({
      data: {
        clientId: client.id,
        serviceId: service.id,
        title: "Brand project",
        acceptedDepartmentId: department.id,
        agreedPrice: 0,
        currency: "PHP",
        workflow: { create: { state: "ACTIVE_PROJECT" } },
      },
    })
    const project = await prisma.project.create({
      data: {
        name: "Brand project",
        clientId: client.id,
        requestId: request.id,
        description: "Create a brand identity.",
        status: "IN_PROGRESS",
        startDate: new Date(),
        workPlan: {
          phases: [
            {
              id: "phase",
              title: "Delivery",
              tasks: [
                {
                  id: "task",
                  title: "Finish",
                  role: "Designer",
                  status: "DONE",
                },
              ],
            },
          ],
        },
        staff: { create: { employeeId: employee.id, approvedById: head.id } },
      },
    })
    await prisma.projectWorkspaceGroup.create({
      data: {
        id: project.id,
        name: "Colliding empty workspace",
        structure: "SEPARATE",
        clientId: client.id,
        createdById: head.id,
      },
    })
    const planned = await prisma.project.create({
      data: {
        name: "Not started",
        clientId: client.id,
        status: "PLANNED",
        staff: { create: { employeeId: employee.id, approvedById: head.id } },
      },
    })
    async function call(
      who: { token: string },
      path: string,
      method = "GET",
      body?: unknown,
    ) {
      return fetch(`${base}/project-conversations${path}`, {
        method,
        headers: {
          authorization: `Bearer ${who.token}`,
          "content-type": "application/json",
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      })
    }
    type ChatList = {
      conversations: {
        id: string
        isGroup: boolean
        participants: { id: string }[]
        unreadCount: number
      }[]
      unreadCount: number
      nextCursor: string | null
    }
    const list = (await (await call(client, "")).json()) as ChatList
    assert.equal(
      (await call(staff, `/${project.id}/typing`, "POST")).status,
      204,
    )
    assert.deepEqual(
      list.conversations.map((chat) => chat.id),
      [project.id],
    )
    assert.equal(list.conversations[0].isGroup, false)
    for (const who of [client, staff]) {
      const history = (await (await call(who, `/${project.id}`)).json()) as {
        project: unknown
      }
      assert.deepEqual(history.project, {
        id: project.id,
        name: project.name,
        description: "Create a brand identity.",
        status: "IN_PROGRESS",
        startDate: project.startDate!.toISOString(),
        workspaceId: `ungrouped-project:${project.id}`,
        serviceName: service.name,
        referenceNumber: request.referenceNumber,
      })
    }
    const typedWorkspace = await fetch(
      `${base}/project-workspace/${encodeURIComponent(`ungrouped-project:${project.id}`)}`,
      { headers: { authorization: `Bearer ${staff.token}` } },
    )
    assert.equal(typedWorkspace.status, 200)
    assert.deepEqual(
      (
        (await typedWorkspace.json()) as { workstreams: { id: string }[] }
      ).workstreams.map(({ id }) => id),
      [project.id],
    )
    assert.equal((await call(client, `/${planned.id}`)).status, 404)
    assert.equal((await fetch(`${base}/project-conversations`)).status, 401)
    for (const who of [outsider, otherClient, head]) {
      assert.equal(
        (await call(who, `/${project.id}/typing`, "POST")).status,
        404,
      )
      assert.equal((await call(who, `/${project.id}`)).status, 404)
      assert.equal(
        (await call(who, `/${project.id}/read`, "PATCH")).status,
        404,
      )
      assert.equal(
        (
          await call(who, `/${project.id}/messages`, "POST", {
            body: "Unauthorized",
            clientMessageId: randomUUID(),
          })
        ).status,
        404,
      )
    }
    assert.equal((await call(admin, "")).status, 403)
    for (const who of [admin, superadmin]) {
      assert.equal((await call(who, "")).status, 403)
      assert.equal((await call(who, `/${project.id}`)).status, 403)
      assert.equal(
        (
          await call(who, `/${project.id}/messages`, "POST", {
            body: "Unauthorized privileged access",
            clientMessageId: randomUUID(),
          })
        ).status,
        403,
      )
    }
    assert.equal(
      (await call(client, `/${project.id}?before=missing`)).status,
      400,
    )
    assert.equal(
      (
        await call(client, `/${project.id}/messages`, "POST", {
          body: " ",
          clientMessageId: randomUUID(),
        })
      ).status,
      400,
    )
    const message = { body: "Hello designer", clientMessageId: randomUUID() }
    const first = await call(client, `/${project.id}/messages`, "POST", message)
    assert.equal(first.status, 201)
    const firstBody = (await first.json()) as { message: { id: string } }
    const retry = (await (
      await call(client, `/${project.id}/messages`, "POST", message)
    ).json()) as { message: { id: string } }
    assert.equal(firstBody.message.id, retry.message.id)
    assert.equal(
      (
        await call(client, `/${project.id}/messages`, "POST", {
          ...message,
          body: "Changed",
        })
      ).status,
      409,
    )
    const staffList = (await (await call(staff, "")).json()) as ChatList
    assert.equal(staffList.unreadCount, 1)
    const displayed = await prisma.projectMessage.findUniqueOrThrow({
      where: { id: firstBody.message.id },
    })
    const arriving = await prisma.projectMessage.create({
      data: {
        id: `${displayed.id}-next`,
        projectId: project.id,
        senderId: client.id,
        createdAt: displayed.createdAt,
        body: "Arrived after the browser loaded the thread",
        clientMessageId: randomUUID(),
      },
    })
    const bounded = await call(staff, `/${project.id}/read`, "PATCH", {
      messageId: displayed.id,
    })
    assert.equal(bounded.status, 200)
    assert.equal(
      ((await bounded.json()) as { conversationUnreadCount: number })
        .conversationUnreadCount,
      1,
    )
    const read = (await (
      await call(staff, `/${project.id}/read`, "PATCH")
    ).json()) as { unreadCount: number }
    assert.equal(read.unreadCount, 0)
    await prisma.projectMessage.delete({ where: { id: arriving.id } })
    assert.equal(
      (
        await call(staff, `/${project.id}/messages`, "POST", {
          body: "Hello client",
          clientMessageId: randomUUID(),
        })
      ).status,
      201,
    )
    assert.equal(
      await prisma.internalConversation.count({
        where: { projectId: project.id },
      }),
      0,
    )
    // The workload write inserts the incoming employee before removing the
    // outgoing employee. No chat should be created for a one-for-one swap.
    for (const [incoming, outgoing] of [
      [teammateEmployee.id, employee.id],
      [employee.id, teammateEmployee.id],
    ]) {
      await prisma.$transaction(async (tx) => {
        await tx.projectStaff.create({
          data: {
            projectId: project.id,
            employeeId: incoming,
            approvedById: head.id,
          },
        })
        await tx.projectStaff.delete({
          where: {
            projectId_employeeId: {
              projectId: project.id,
              employeeId: outgoing,
            },
          },
        })
      })
      assert.equal(
        await prisma.internalConversation.count({
          where: { projectId: project.id },
        }),
        0,
      )
    }
    const weekStart = manilaCalendarDay()
    weekStart.setUTCDate(
      weekStart.getUTCDate() - ((weekStart.getUTCDay() + 6) % 7),
    )
    const week = weekStart.toISOString().slice(0, 10)
    const allocation = await fetch(`${base}/workload/assignment`, {
      method: "PUT",
      headers: {
        authorization: `Bearer ${head.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        projectId: project.id,
        employeeId: teammateEmployee.id,
        weeklyHours: 5,
        week,
        endDate: week,
      }),
    })
    assert.equal(allocation.status, 200, await allocation.text())
    const staffChat = await prisma.internalConversation.findUniqueOrThrow({
      where: { projectId: project.id },
    })
    const staffChatUrl = `${base}/internal-conversations/${staffChat.id}`
    const staffHeaders = { authorization: `Bearer ${staff.token}` }
    assert.equal(
      (await fetch(staffChatUrl, { headers: staffHeaders })).status,
      200,
    )
    const group = (await (await call(teammate, "")).json()) as ChatList
    assert.equal(group.conversations[0].isGroup, true)
    assert.deepEqual(
      new Set(group.conversations[0].participants.map((person) => person.id)),
      new Set([client.id, staff.id, teammate.id]),
    )
    assert.equal(
      (
        await call(teammate, `/${project.id}/messages`, "POST", {
          body: "Team update",
          clientMessageId: randomUUID(),
        })
      ).status,
      201,
    )
    const history = (await (await call(client, `/${project.id}`)).json()) as {
      messages: { body: string }[]
      canSend: boolean
    }
    assert.deepEqual(
      history.messages.map((item) => item.body),
      ["Hello designer", "Hello client", "Team update"],
    )
    const actionIds = await checkMessageActions(
      (path, method, body) =>
        call(client, `/${project.id}${path}`, method, body),
      (path, method, body) =>
        call(staff, `/${project.id}${path}`, method, body),
      (id, ageMs) =>
        prisma.projectMessage.update({
          where: { id },
          data: { createdAt: new Date(Date.now() - ageMs) },
        }),
    )
    const privateMessage = await prisma.projectMessage.create({
      data: {
        projectId: project.id,
        senderId: staff.id,
        clientVisible: false,
        body: "Private test message",
        clientMessageId: randomUUID(),
      },
    })
    for (const actor of [client, staff]) {
      assert.equal(
        (
          await call(actor, `/${project.id}/messages`, "POST", {
            body: "Wrong visibility",
            clientMessageId: randomUUID(),
            replyToId: privateMessage.id,
          })
        ).status,
        400,
      )
    }
    await prisma.projectMessage.deleteMany({
      where: { id: { in: [...actionIds, privateMessage.id] } },
    })
    await prisma.projectStaff.delete({
      where: {
        projectId_employeeId: {
          projectId: project.id,
          employeeId: teammateEmployee.id,
        },
      },
    })
    assert.equal((await call(teammate, `/${project.id}`)).status, 404)
    assert.equal(
      (
        await call(teammate, `/${project.id}/messages`, "POST", {
          body: "Removed",
          clientMessageId: randomUUID(),
        })
      ).status,
      404,
    )
    await prisma.employee.update({
      where: { id: employee.id },
      data: { status: "ON_LEAVE" },
    })
    assert.equal((await call(staff, `/${project.id}`)).status, 404)
    await prisma.employee.update({
      where: { id: employee.id },
      data: { status: "ACTIVE" },
    })
    await prisma.projectStaff.create({
      data: {
        projectId: project.id,
        employeeId: teammateEmployee.id,
        approvedById: head.id,
      },
    })
    // Complete through the production workspace endpoint, without a separate archive call.
    const complete = await fetch(
      `${base}/project-workspace/${project.id}/status`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${head.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ action: "COMPLETE" }),
      },
    )
    assert.equal(complete.status, 200, await complete.text())
    const staffArchive = await fetch(staffChatUrl, { headers: staffHeaders })
    assert.equal(staffArchive.status, 200)
    const staffHistory = (await staffArchive.json()) as {
      archived: boolean
      canSend: boolean
    }
    assert.equal(staffHistory.archived, true)
    assert.equal(staffHistory.canSend, false)
    const active = (await (await call(client, "")).json()) as ChatList
    assert.equal(active.conversations.length, 0)
    assert.equal(active.unreadCount, 0)
    const archived = (await (
      await call(client, "?view=archived")
    ).json()) as ChatList
    assert.deepEqual(
      archived.conversations.map((chat) => chat.id),
      [project.id],
    )
    for (const who of [client, staff, teammate]) {
      const closed = (await (await call(who, `/${project.id}`)).json()) as {
        archived: boolean
        canSend: boolean
        messages: unknown[]
      }
      assert.equal(closed.archived, true)
      assert.equal(closed.canSend, false)
      assert.equal(closed.messages.length, 3)
      assert.equal(
        (
          await call(who, `/${project.id}/messages`, "POST", {
            body: "After completion",
            clientMessageId: randomUUID(),
          })
        ).status,
        409,
      )
    }
    assert.equal(
      await prisma.projectMessage.count({ where: { projectId: project.id } }),
      3,
    )
    await t.test(
      "project staff attach privately and only the sole assignee or Team Lead can deliver",
      async () => {
        const booking = await prisma.serviceRequest.create({
          data: {
            clientId: client.id,
            serviceId: service.id,
            title: "Chat deliverables",
            acceptedDepartmentId: department.id,
            workflow: { create: { state: "ACTIVE_PROJECT" } },
          },
        })
        const work = await prisma.project.create({
          data: {
            name: "Chat deliverables",
            clientId: client.id,
            requestId: booking.id,
            status: "IN_PROGRESS",
            startDate: new Date(),
            staff: {
              create: { employeeId: employee.id, approvedById: head.id },
            },
            milestones: {
              create: [{ title: "Brand guide" }, { title: "Final artwork" }],
            },
          },
          include: { milestones: true },
        })
        const milestone = work.milestones[0]
        const target = `${base}/project-workspace/${work.id}/projects/${work.id}/deliverables/`
        const upload = {
          uploadId: randomUUID(),
          name: "guide.txt",
          mimeType: "text/plain",
          content: Buffer.from("Brand guide").toString("base64"),
          note: "Please review this draft.",
        }
        async function act(
          who: { token: string },
          suffix: string,
          body?: unknown,
        ) {
          return fetch(`${target}${suffix}`, {
            method: "POST",
            headers: {
              authorization: `Bearer ${who.token}`,
              "content-type": "application/json",
            },
            ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          })
        }
        type DeliverableHistory = {
          messages: {
            id: string
            body: string
            deliverable: { id: string; kind: string; fileName: string } | null
          }[]
          canSubmitDeliverables: boolean
          canShareDeliverables: boolean
          deliverables: { id: string; canSendToClient: boolean }[]
          archived: boolean
        }
        const historyFor = async (who: { token: string }) =>
          (await (await call(who, `/${work.id}`)).json()) as DeliverableHistory
        assert.equal((await historyFor(client)).canSubmitDeliverables, false)
        assert.equal((await historyFor(client)).canShareDeliverables, false)
        assert.equal((await historyFor(staff)).canSubmitDeliverables, false)
        assert.equal((await historyFor(staff)).canShareDeliverables, true)
        for (const who of [client, outsider, head])
          assert.ok(
            [403, 404].includes(
              (await act(who, `${milestone.id}/attachment`, upload)).status,
            ),
          )
        const foreign = await prisma.projectMilestone.create({
          data: { projectId: planned.id, title: "Other project" },
        })
        assert.equal(
          (await act(staff, `${foreign.id}/attachment`, upload)).status,
          404,
        )
        assert.equal(
          (
            await act(staff, `${milestone.id}/attachment`, {
              ...upload,
              note: "x".repeat(2001),
            })
          ).status,
          400,
        )
        assert.equal(
          (await act(staff, `${milestone.id}/attachment`, upload)).status,
          201,
        )
        assert.equal(
          (await act(staff, `${milestone.id}/attachment`, upload)).status,
          201,
        )
        assert.equal(
          (
            await act(staff, `${milestone.id}/attachment`, {
              ...upload,
              note: "Different note",
            })
          ).status,
          409,
        )
        assert.equal(
          (
            await act(staff, `${milestone.id}/attachment`, {
              ...upload,
              uploadId: randomUUID(),
            })
          ).status,
          409,
        )
        const saved = await prisma.projectMilestone.findUniqueOrThrow({
          where: { id: milestone.id },
          include: { workflowFile: true },
        })
        assert.equal(saved.deliveryStatus, "IN_REVIEW")
        assert.equal(saved.workflowFile?.clientVisible, false)
        assert.equal(
          Buffer.from(saved.workflowFile!.data).toString(),
          "Brand guide",
        )
        assert.equal(
          await prisma.workflowFile.count({ where: { requestId: booking.id } }),
          1,
        )
        const staffHistory = await historyFor(staff)
        assert.equal(
          staffHistory.deliverables.find(({ id }) => id === milestone.id)
            ?.canSendToClient,
          true,
        )
        assert.equal(staffHistory.messages.length, 1)
        assert.equal(staffHistory.messages[0].deliverable?.id, milestone.id)
        assert.equal(staffHistory.messages[0].deliverable?.kind, "submission")
        assert.equal((await historyFor(client)).messages.length, 0)
        const broadcasts = () =>
          db.query(
            "SELECT event, payload, private FROM realtime.test_broadcasts WHERE topic = $1",
            [`project-conversation:${work.id}`],
          )
        assert.deepEqual((await broadcasts()).rows, [
          { event: "staff-messages-changed", payload: {}, private: true },
        ])
        const stream = new AbortController()
        const streamSignal = AbortSignal.any([
          stream.signal,
          AbortSignal.timeout(5000),
        ])
        try {
          const openEvents = (who: { token: string }) =>
            fetch(`${base}/project-conversations/${work.id}/events`, {
              headers: { authorization: `Bearer ${who.token}` },
              signal: streamSignal,
            })
          assert.equal((await openEvents(client)).status, 200)
          const staffStream = await openEvents(staff)
          assert.equal(staffStream.status, 200)
          assert.equal(staffNotifications.length, 2)
          assert.equal(staffNotifications[0], undefined)
          const notifyStaff = staffNotifications[1]
          assert.ok(notifyStaff)
          const reader = staffStream.body!.getReader()
          const decoder = new TextDecoder()
          let events = ""
          const readNext = async () => {
            const chunk = await reader.read()
            assert.equal(chunk.done, false)
            events += decoder.decode(chunk.value, { stream: true })
          }
          while (!events.includes("event: messages-changed\ndata: {}\n\n"))
            await readNext()
          events = ""
          notifyStaff()
          while (!events.includes("event: messages-changed\ndata: {}\n\n"))
            await readNext()
          const accessBroadcasts = () =>
            db.query(
              "SELECT event, payload, private FROM realtime.test_broadcasts WHERE topic = $1",
              [`conversation-access:${staff.id}`],
            )
          const priorBroadcasts = (await accessBroadcasts()).rows.length
          await prisma.user.update({
            where: { id: staff.id },
            data: { isActive: false },
          })
          try {
            assert.deepEqual(
              (await accessBroadcasts()).rows.slice(priorBroadcasts),
              [{ event: "messages-changed", payload: {}, private: true }],
            )
            const notifyAccess = accessNotifications.get(staff.id)
            assert.ok(notifyAccess)
            notifyAccess()
            while (!events.includes("event: access-revoked")) await readNext()
          } finally {
            await prisma.user.update({
              where: { id: staff.id },
              data: { isActive: true },
            })
          }
        } finally {
          stream.abort()
        }
        assert.equal(
          (
            await call(
              client,
              `/${work.id}?before=${staffHistory.messages[0].id}`,
            )
          ).status,
          400,
        )
        const clientList = (await (await call(client, "")).json()) as {
          conversations: {
            id: string
            unreadCount: number
            lastMessage: unknown
          }[]
        }
        assert.equal(
          clientList.conversations.find((item) => item.id === work.id)
            ?.lastMessage,
          null,
        )
        assert.equal(
          clientList.conversations.find((item) => item.id === work.id)
            ?.unreadCount,
          0,
        )
        const clientFileUrl = `${base}/projects/${work.id}/deliverables/${milestone.id}/file`
        const download = () =>
          fetch(clientFileUrl, {
            headers: { authorization: `Bearer ${client.token}` },
          })
        assert.equal((await download()).status, 404)
        assert.equal((await act(staff, `${milestone.id}/approve`)).status, 403)
        assert.equal((await act(head, `${milestone.id}/send`)).status, 403)
        assert.equal((await historyFor(client)).messages.length, 0)
        assert.equal((await act(staff, `${milestone.id}/send`)).status, 200)
        const delivered = await historyFor(client)
        assert.equal(delivered.messages.length, 1)
        assert.equal(delivered.messages[0].deliverable?.kind, "delivery")
        assert.equal(delivered.messages[0].deliverable?.fileName, "guide.txt")
        assert.ok(
          (await broadcasts()).rows.some(
            (row) =>
              typeof row === "object" &&
              row !== null &&
              "event" in row &&
              row.event === "messages-changed",
          ),
        )
        assert.equal((await download()).status, 200)
        assert.equal(await (await download()).text(), "Brand guide")
        const teamMilestone = work.milestones[1]
        const teamAssignment = await prisma.projectStaff.create({
          data: {
            projectId: work.id,
            employeeId: teammateEmployee.id,
            approvedById: head.id,
          },
        })
        const teamChat = await prisma.internalConversation.findUniqueOrThrow({
          where: { projectId: work.id },
        })
        const internalCall = (
          who: { token: string },
          suffix = "",
          body?: unknown,
        ) =>
          fetch(`${base}/internal-conversations/${teamChat.id}${suffix}`, {
            headers: {
              authorization: `Bearer ${who.token}`,
              "content-type": "application/json",
            },
            ...(body === undefined
              ? {}
              : { method: "POST", body: JSON.stringify(body) }),
          })
        const teamHistoryFor = async (who: { token: string }) => {
          const response = await internalCall(who)
          assert.equal(response.status, 200, await response.clone().text())
          return (await response.json()) as DeliverableHistory
        }
        assert.equal((await historyFor(staff)).canShareDeliverables, false)
        assert.equal((await teamHistoryFor(staff)).canSubmitDeliverables, true)
        assert.equal(
          (await teamHistoryFor(teammate)).canSubmitDeliverables,
          true,
        )
        assert.equal(
          (await teamHistoryFor(teammate)).canShareDeliverables,
          false,
        )
        assert.equal((await internalCall(client)).status, 403)
        assert.equal((await internalCall(outsider)).status, 404)
        const teamUpload = {
          ...upload,
          uploadId: randomUUID(),
          internalConversationId: teamChat.id,
        }
        assert.equal(
          (
            await act(staff, `${teamMilestone.id}/attachment`, {
              ...teamUpload,
              internalConversationId: staffChat.id,
            })
          ).status,
          404,
        )
        assert.equal(
          (await act(staff, `${teamMilestone.id}/attachment`, teamUpload))
            .status,
          201,
        )
        assert.equal(
          (await act(staff, `${teamMilestone.id}/attachment`, teamUpload))
            .status,
          201,
        )
        const teamHistory = await teamHistoryFor(teammate)
        assert.equal(teamHistory.messages.length, 1)
        assert.equal(teamHistory.messages[0].deliverable?.kind, "submission")
        assert.equal(
          teamHistory.messages[0].deliverable?.fileName,
          teamUpload.name,
        )
        assert.equal((await historyFor(teammate)).messages.length, 2)
        assert.equal(
          (
            await internalCall(teammate, "/messages", {
              body: "Reply to attachment",
              clientMessageId: randomUUID(),
              replyToId: teamHistory.messages[0].id,
            })
          ).status,
          400,
        )
        assert.equal((await historyFor(client)).messages.length, 1)
        assert.equal((await act(staff, `${teamMilestone.id}/send`)).status, 403)
        assert.equal((await act(head, `${teamMilestone.id}/send`)).status, 403)
        await prisma.projectStaff.update({
          where: { id: teamAssignment.id },
          data: { isTeamLead: true },
        })
        assert.equal(
          (await teamHistoryFor(teammate)).canShareDeliverables,
          true,
        )
        assert.equal(
          (await teamHistoryFor(teammate)).deliverables.find(
            ({ id }) => id === teamMilestone.id,
          )?.canSendToClient,
          true,
        )
        assert.equal(
          (
            await act(teammate, `${teamMilestone.id}/send`, {
              workflowFileId: saved.workflowFileId,
              internalConversationId: teamChat.id,
            })
          ).status,
          409,
        )
        assert.equal((await historyFor(client)).messages.length, 1)
        assert.deepEqual(
          (
            await Promise.all([
              act(teammate, `${teamMilestone.id}/send`, {
                internalConversationId: teamChat.id,
              }),
              act(teammate, `${teamMilestone.id}/send`, {
                internalConversationId: teamChat.id,
              }),
            ])
          )
            .map(({ status }) => status)
            .sort(),
          [200, 409],
        )
        const sent = await prisma.projectMilestone.findUniqueOrThrow({
          where: { id: teamMilestone.id },
          include: {
            workflowFile: { include: { deliverableSubmission: true } },
          },
        })
        assert.equal(sent.sentToClientById, teammate.id)
        assert.equal(sent.reviewedById, null)
        assert.equal(sent.workflowFile?.uploaderId, staff.id)
        assert.equal(
          sent.workflowFile?.deliverableSubmission?.status,
          "SENT_TO_CLIENT",
        )
        await prisma.project.update({
          where: { id: work.id },
          data: { status: "COMPLETED" },
        })
        assert.equal(
          (
            await act(staff, `${work.milestones[1].id}/attachment`, {
              ...upload,
              uploadId: randomUUID(),
            })
          ).status,
          409,
        )
        assert.equal((await historyFor(staff)).canSubmitDeliverables, false)
        assert.equal((await teamHistoryFor(staff)).canShareDeliverables, false)
        assert.equal((await teamHistoryFor(staff)).messages.length, 1)
        assert.equal((await historyFor(client)).messages.length, 2)
        assert.equal((await historyFor(client)).archived, true)
        assert.equal(
          await prisma.projectMessage.count({ where: { projectId: work.id } }),
          3,
        )
        assert.equal(
          await prisma.workflowFile.count({ where: { requestId: booking.id } }),
          2,
        )
      },
    )
    await t.test(
      "one-to-one project attachments are ordinary files visible to both chat participants",
      async () => {
        const booking = await prisma.serviceRequest.create({
          data: {
            clientId: client.id,
            serviceId: service.id,
            title: "Shared files",
            acceptedDepartmentId: department.id,
          },
        })
        const work = await prisma.project.create({
          data: {
            name: "Shared files",
            requestId: booking.id,
            clientId: client.id,
            startDate: new Date(),
            status: "IN_PROGRESS",
            staff: {
              create: { employeeId: employee.id, approvedById: head.id },
            },
            milestones: { create: { title: "Independent deliverable" } },
          },
        })
        const path = `/${work.id}`
        const history = (await (await call(staff, path)).json()) as {
          canAttachFiles: boolean
        }
        assert.equal(history.canAttachFiles, true)
        const data = {
          uploadId: randomUUID(),
          name: "reference.txt",
          mimeType: "text/plain",
          content: Buffer.from("Reference only").toString("base64"),
        }
        for (const sender of [staff, client]) {
          const payload = { ...data, uploadId: randomUUID() }
          const upload = () =>
            call(sender, path + "/attachments", "POST", payload)
          const response = await upload()
          assert.equal(response.status, 201, await response.clone().text())
          const { message } = (await response.json()) as {
            message: { id: string; deliverable: null; attachment: unknown }
          }
          assert.equal(message.deliverable, null)
          assert.deepEqual(message.attachment, {
            name: data.name,
            mimeType: data.mimeType,
            size: 14,
          })
          assert.deepEqual(await (await upload()).json(), { message })
          const receiver = sender === staff ? client : staff
          const recipientHistory = (await (
            await call(receiver, path)
          ).json()) as { messages: { id: string; attachment: unknown }[] }
          assert.deepEqual(
            recipientHistory.messages.find(({ id }) => id === message.id)
              ?.attachment,
            message.attachment,
          )
          const file = await call(
            receiver,
            path + `/messages/${message.id}/attachment`,
          )
          assert.equal(file.status, 200)
          assert.equal(await file.text(), "Reference only")
          assert.equal(
            (await call(outsider, path + `/messages/${message.id}/attachment`))
              .status,
            404,
          )
        }
        assert.equal(
          await prisma.projectMessageAttachment.count({
            where: { message: { projectId: work.id } },
          }),
          2,
        )
        const milestone = await prisma.projectMilestone.findFirstOrThrow({
          where: { projectId: work.id },
        })
        assert.equal(milestone.deliveryStatus, "NOT_SUBMITTED")
        assert.equal(milestone.workflowFileId, null)
        await prisma.projectStaff.create({
          data: {
            projectId: work.id,
            employeeId: teammateEmployee.id,
            approvedById: head.id,
          },
        })
        assert.equal(
          (await call(staff, path + "/attachments", "POST", data)).status,
          409,
        )
      },
    )
    await t.test(
      "project consultations stay in their chat and share appointment conflicts with service meetings",
      async () => {
        const headEmployee = await prisma.employee.create({
          data: {
            employeeId: "CHAT-HEAD",
            fullName: "Head",
            userId: head.id,
            departmentId: department.id,
          },
        })
        const serviceChat = await prisma.requestConversation.upsert({
          where: {
            clientId_departmentId: {
              clientId: client.id,
              departmentId: department.id,
            },
          },
          create: { clientId: client.id, departmentId: department.id },
          update: {},
        })
        const booking = await prisma.serviceRequest.create({
          data: {
            title: "Consultation booking",
            clientId: client.id,
            serviceId: service.id,
            status: "ACTIVATED",
            acceptedDepartmentId: department.id,
            conversationId: serviceChat.id,
            workflow: { create: { state: "ACTIVE_PROJECT" } },
          },
        })
        const work = await prisma.project.create({
          data: {
            name: "Project consultation",
            clientId: client.id,
            requestId: booking.id,
            status: "IN_PROGRESS",
            startDate: new Date(),
            staff: {
              create: [headEmployee.id, employee.id].map((employeeId) => ({
                employeeId,
                approvedById: head.id,
              })),
            },
          },
        })
        const path = `/${work.id}/meetings`
        const startsAt = new Date(Date.now() + 86_400_000)
        const input = {
          clientActionId: randomUUID(),
          startsAt: startsAt.toISOString(),
          endsAt: new Date(startsAt.getTime() + 30 * 60_000).toISOString(),
          location: "https://example.com/consultation",
          notes: "Review the handoff",
        }
        for (const who of [client, staff, outsider, superadmin]) {
          const reply = await call(who, path, "POST", input)
          assert.equal(reply.status, who === outsider ? 404 : 403)
        }
        const scheduled = await call(head, path, "POST", input)
        assert.equal(scheduled.status, 201, await scheduled.clone().text())
        const { meeting } = (await scheduled.json()) as {
          meeting: { id: string; version: number }
        }
        assert.equal((await call(head, path, "POST", input)).status, 201)
        assert.equal(
          (
            await call(head, path, "POST", {
              ...input,
              notes: "Different topic",
            })
          ).status,
          409,
        )
        assert.equal(
          (
            await call(head, path, "POST", {
              ...input,
              clientActionId: randomUUID(),
            })
          ).status,
          409,
        )

        const servicePath = `${base}/request-conversations/${serviceChat.id}`
        const headHeaders = {
          authorization: `Bearer ${head.token}`,
          "content-type": "application/json",
        }
        assert.equal(
          (
            await fetch(`${servicePath}/meetings`, {
              method: "POST",
              headers: headHeaders,
              body: JSON.stringify({
                ...input,
                bookingIds: [],
                clientActionId: randomUUID(),
              }),
            })
          ).status,
          409,
        )
        const serviceHistory = await fetch(servicePath, {
          headers: headHeaders,
        })
        assert.equal(serviceHistory.status, 200)
        assert.doesNotMatch(await serviceHistory.text(), /Review the handoff/)

        const history = (await (await call(client, `/${work.id}`)).json()) as {
          messages: {
            id: string
            meeting?: { id: string; notes: string; invitationHash?: string }
          }[]
        }
        assert.equal(history.messages.length, 1)
        assert.equal(history.messages[0].meeting?.id, meeting.id)
        assert.equal(history.messages[0].meeting?.notes, input.notes)
        assert.equal(history.messages[0].meeting?.invitationHash, undefined)
        assert.equal(
          (
            await call(
              head,
              `/${work.id}/messages/${history.messages[0].id}`,
              "DELETE",
            )
          ).status,
          404,
        )
        for (const who of [client, head]) {
          const calendar = await fetch(
            `${base}/projects/calendar?month=${input.startsAt.slice(0, 7)}`,
            {
              headers: { authorization: `Bearer ${who.token}` },
            },
          )
          assert.equal(calendar.status, 200)
          type Event = { id: string; href: string }
          const result = (await calendar.json()) as
            Event[] | { events: Event[] }
          const events = Array.isArray(result) ? result : result.events
          assert.equal(
            events.find((item) => item.id === `meeting-${meeting.id}`)?.href,
            `/messages?project=${work.id}`,
          )
        }

        const meetingPath = `${path}/${meeting.id}`
        const reschedule = {
          type: "REQUEST_RESCHEDULE",
          expectedVersion: meeting.version,
          startsAt: new Date(startsAt.getTime() + 3_600_000).toISOString(),
          note: "Please move the meeting",
        }
        assert.equal(
          (await call(staff, meetingPath, "PATCH", reschedule)).status,
          403,
        )
        assert.equal(
          (await call(client, meetingPath, "PATCH", reschedule)).status,
          200,
        )
        const cancel = { type: "CANCEL", expectedVersion: meeting.version + 1 }
        assert.equal(
          (await call(client, meetingPath, "PATCH", cancel)).status,
          403,
        )
        assert.equal(
          (await call(head, meetingPath, "PATCH", cancel)).status,
          200,
        )
        assert.equal(
          (
            await db.query(
              "SELECT event FROM realtime.test_broadcasts WHERE topic = $1 AND event = $2",
              [`project-conversation:${work.id}`, "messages-changed"],
            )
          ).rows.length,
          3,
        )
        const scheduledAgain = await call(head, path, "POST", {
          ...input,
          clientActionId: randomUUID(),
        })
        assert.equal(
          scheduledAgain.status,
          201,
          await scheduledAgain.clone().text(),
        )
        const next = (await scheduledAgain.json()) as {
          meeting: { id: string }
        }
        const replaceHead = (headId: string) =>
          fetch(`${base}/departments/${department.id}`, {
            method: "PUT",
            headers: {
              authorization: `Bearer ${superadmin.token}`,
              "content-type": "application/json",
            },
            body: JSON.stringify({ headId }),
          })
        const handoff = await replaceHead(teammate.id)
        assert.equal(handoff.status, 200, await handoff.text())
        assert.equal((await call(teammate, `/${work.id}`)).status, 404)
        const cancelledByHandoff =
          await prisma.projectConsultation.findUniqueOrThrow({
            where: { id: next.meeting.id },
          })
        assert.equal(cancelledByHandoff.status, "CANCELLED")
        assert.equal(cancelledByHandoff.version, 1)
        const otherServiceChat = await prisma.requestConversation.upsert({
          where: {
            clientId_departmentId: {
              clientId: otherClient.id,
              departmentId: department.id,
            },
          },
          create: { clientId: otherClient.id, departmentId: department.id },
          update: {},
        })
        await prisma.serviceRequest.create({
          data: {
            title: "Replacement head booking",
            clientId: otherClient.id,
            serviceId: service.id,
            status: "UNDER_REVIEW",
            acceptedDepartmentId: department.id,
            conversationId: otherServiceChat.id,
          },
        })
        const successorBooking = await fetch(
          `${base}/request-conversations/${otherServiceChat.id}/meetings`,
          {
            method: "POST",
            headers: {
              ...headHeaders,
              authorization: `Bearer ${teammate.token}`,
            },
            body: JSON.stringify({
              ...input,
              bookingIds: [],
              clientActionId: randomUUID(),
            }),
          },
        )
        assert.equal(
          successorBooking.status,
          201,
          await successorBooking.text(),
        )
        const restored = await replaceHead(head.id)
        assert.equal(restored.status, 200, await restored.text())

        const archiveStart = new Date(startsAt.getTime() + 86_400_000)
        const archiveSlot = {
          ...input,
          startsAt: archiveStart.toISOString(),
          endsAt: new Date(archiveStart.getTime() + 30 * 60_000).toISOString(),
        }
        const inviteBeforeClose = await call(head, path, "POST", {
          ...archiveSlot,
          clientActionId: randomUUID(),
        })
        assert.equal(
          inviteBeforeClose.status,
          201,
          await inviteBeforeClose.clone().text(),
        )
        const closing = (await inviteBeforeClose.json()) as {
          meeting: { id: string }
        }
        await prisma.serviceRequest.create({
          data: {
            title: "Another booking",
            clientId: client.id,
            serviceId: service.id,
            status: "UNDER_REVIEW",
            acceptedDepartmentId: department.id,
            conversationId: serviceChat.id,
          },
        })
        const archived = await fetch(
          `${base}/project-workspace/${work.id}/cancel`,
          {
            method: "POST",
            headers: headHeaders,
          },
        )
        assert.equal(archived.status, 200, await archived.text())
        const released = await prisma.projectConsultation.findUniqueOrThrow({
          where: { id: closing.meeting.id },
        })
        assert.equal(released.status, "CANCELLED")
        assert.equal(released.version, 1)
        const replacement = await fetch(`${servicePath}/meetings`, {
          method: "POST",
          headers: headHeaders,
          body: JSON.stringify({
            ...archiveSlot,
            bookingIds: [],
            clientActionId: randomUUID(),
          }),
        })
        assert.equal(replacement.status, 201, await replacement.text())
        assert.equal(
          (
            await call(head, path, "POST", {
              ...input,
              clientActionId: randomUUID(),
            })
          ).status,
          409,
        )
      },
    )
    await t.test(
      "clients can pay before delivery and settlement unlocks both file routes",
      async () => {
        const booking = await prisma.serviceRequest.create({
          data: {
            clientId: client.id,
            serviceId: service.id,
            title: "Deliverable balance",
            status: "ACTIVATED",
            agreedPrice: "1000",
            acceptedDepartmentId: department.id,
            workflow: { create: { state: "ACTIVE_PROJECT" } },
          },
        })
        const work = await prisma.project.create({
          data: {
            name: booking.title,
            clientId: client.id,
            requestId: booking.id,
            status: "IN_PROGRESS",
            startDate: new Date(),
            staff: {
              create: [
                {
                  employeeId: employee.id,
                  approvedById: head.id,
                  isTeamLead: true,
                },
                { employeeId: teammateEmployee.id, approvedById: head.id },
              ],
            },
          },
        })
        const date = manilaCalendarDay()
        const deposit = await prisma.invoice.create({
          data: {
            invoiceNumber: "PROJECT-BALANCE-DEPOSIT",
            requestId: booking.id,
            clientId: client.id,
            projectId: work.id,
            createdById: head.id,
            status: "ISSUED",
            total: "250",
            description: "Deposit",
            issueDate: date,
            dueDate: date,
            payments: {
              create: {
                paidAt: date,
                amount: "250",
                createdById: head.id,
                idempotencyKey: randomUUID(),
              },
            },
          },
        })
        const attachment = {
          name: "report.txt",
          mimeType: "text/plain",
          content: Buffer.from("Final report").toString("base64"),
        }
        const staffCall = (suffix: string, body: unknown) =>
          fetch(
            `${base}/project-workspace/${work.id}/projects/${work.id}/deliverables${suffix}`,
            {
              method: "POST",
              headers: {
                authorization: `Bearer ${staff.token}`,
                "content-type": "application/json",
              },
              body: JSON.stringify(body),
            },
          )
        const balance = (actor: { token: string }) =>
          call(actor, `/${work.id}/balance-payment`, "POST")
        const reminderId = randomUUID()
        const reminder = (actor: { token: string }) =>
          call(actor, `/${work.id}/balance-reminder`, "POST", {
            clientMessageId: reminderId,
          })
        const projectStatus = async () =>
          (await prisma.project.findUniqueOrThrow({ where: { id: work.id } }))
            .status
        const clientCall = (path: string, body?: unknown) =>
          fetch(`${base}${path}`, {
            headers: {
              authorization: `Bearer ${client.token}`,
              "content-type": "application/json",
            },
            ...(body === undefined
              ? {}
              : { method: "POST", body: JSON.stringify(body) }),
          })

        const initialChat = await call(client, `/${work.id}`)
        assert.equal(initialChat.status, 200)
        const { canPayBalance, messages } = (await initialChat.json()) as {
          canPayBalance: boolean
          messages: unknown[]
        }
        assert.equal(canPayBalance, true)
        assert.deepEqual(messages, [])
        assert.equal((await balance(staff)).status, 403)
        assert.equal((await reminder(teammate)).status, 403)
        assert.equal((await reminder(client)).status, 403)
        assert.equal((await balance(outsider)).status, 404)
        const response = await balance(client)
        assert.equal(response.status, 200, await response.clone().text())
        const { invoices } = (await response.json()) as {
          invoices: { id: string; amount: string }[]
        }
        assert.equal(invoices.length, 1)
        const [payment] = invoices
        assert.equal(payment.amount, "750.00")
        assert.notEqual(payment.id, deposit.id)
        const retry = await balance(client)
        assert.equal(retry.status, 200)
        assert.deepEqual(await retry.json(), { invoices })
        const posted = await reminder(staff)
        assert.equal(posted.status, 200, await posted.clone().text())
        const { message } = (await posted.json()) as {
          message: { id: string; paymentReminder: boolean }
        }
        assert.equal(message.paymentReminder, true)
        const repeated = await reminder(staff)
        assert.equal(repeated.status, 200)
        assert.deepEqual(await repeated.json(), { message })
        assert.equal(
          await prisma.invoice.count({ where: { requestId: booking.id } }),
          2,
        )

        const shared = await staffCall("", {
          title: "Draft report",
          description: "The requested report is ready for review.",
          uploadId: randomUUID(),
          attachment,
        })
        assert.equal(shared.status, 201, await shared.text())
        const first = await prisma.projectMilestone.findFirstOrThrow({
          where: { projectId: work.id },
        })
        const firstPath = `/projects/${work.id}/deliverables/${first.id}`
        assert.equal(await projectStatus(), "CLIENT_REVIEW")
        assert.equal((await clientCall(`${firstPath}/file`)).status, 403)
        const projectDetails = await clientCall(`/projects/${work.id}`)
        assert.equal(projectDetails.status, 200)
        assert.match(
          await projectDetails.text(),
          /The requested report is ready for review/,
        )
        const revision = await clientCall(`${firstPath}/review`, {
          decision: "REVISION_REQUESTED",
          note: "Please update the summary.",
        })
        assert.equal(revision.status, 200, await revision.text())
        assert.equal(await projectStatus(), "IN_PROGRESS")

        const uploaded = await staffCall(`/${first.id}/attachment`, {
          ...attachment,
          uploadId: randomUUID(),
        })
        assert.equal(uploaded.status, 201, await uploaded.text())
        const submitted = await staffCall(`/${first.id}/send`, {})
        assert.equal(submitted.status, 200, await submitted.text())
        const revised = await prisma.projectMilestone.findUniqueOrThrow({
          where: { id: first.id },
        })
        assert.notEqual(first.workflowFileId, revised.workflowFileId)
        assert.equal(await projectStatus(), "CLIENT_REVIEW")
        const revisedPath = `/projects/${work.id}/deliverables/${revised.id}`
        const genericFile = `/request-workflows/${booking.id}/files/${revised.workflowFileId}`
        assert.equal((await clientCall(genericFile)).status, 403)
        const approval = await clientCall(`${revisedPath}/review`, {
          decision: "APPROVED",
          expectedWorkflowFileId: revised.workflowFileId,
        })
        assert.equal(approval.status, 200, await approval.text())
        assert.equal(await projectStatus(), "IN_PROGRESS")
        const chat = await call(client, `/${work.id}`)
        assert.equal(chat.status, 200)
        assert.match(await chat.text(), /"paymentReminder":true/)
        assert.equal((await clientCall(`${revisedPath}/file`)).status, 403)

        await prisma.invoicePayment.create({
          data: {
            invoiceId: payment.id,
            amount: "750",
            paidAt: date,
            createdById: head.id,
            idempotencyKey: randomUUID(),
          },
        })
        assert.equal((await balance(client)).status, 409)
        assert.equal(
          await (await clientCall(`${revisedPath}/file`)).text(),
          "Final report",
        )
        assert.equal(
          await (await clientCall(genericFile)).text(),
          "Final report",
        )
      },
    )
    await t.test(
      "message pagination stays within the authorized project",
      async () => {
        const paged = await prisma.project.create({
          data: {
            name: "Long project history",
            clientId: client.id,
            status: "IN_PROGRESS",
            startDate: new Date(),
            staff: {
              create: { employeeId: employee.id, approvedById: head.id },
            },
          },
        })
        await prisma.projectMessage.createMany({
          data: Array.from({ length: 55 }, (_, index) => ({
            projectId: paged.id,
            senderId: client.id,
            clientMessageId: randomUUID(),
            body: `History ${index}`,
            createdAt: new Date(Date.UTC(2026, 10, 1, 0, 0, index)),
          })),
        })
        const recent = (await (await call(staff, `/${paged.id}`)).json()) as {
          messages: { id: string; body: string }[]
          nextCursor: string | null
        }
        assert.equal(recent.messages.length, 50)
        assert.equal(recent.messages[0].body, "History 5")
        assert.ok(recent.nextCursor)
        const older = (await (
          await call(staff, `/${paged.id}?before=${recent.nextCursor}`)
        ).json()) as typeof recent
        assert.equal(older.messages.length, 5)
        assert.equal(older.nextCursor, null)
        assert.equal(older.messages[0].body, "History 0")
        assert.equal(
          new Set(
            [...recent.messages, ...older.messages].map((item) => item.id),
          ).size,
          55,
        )
        assert.equal(
          (await call(client, `/${project.id}?before=${recent.nextCursor}`))
            .status,
          400,
        )
        await prisma.project.update({
          where: { id: paged.id },
          data: { status: "CANCELLED" },
        })
        const cancelled = (await (
          await call(staff, `/${paged.id}`)
        ).json()) as { canSend: boolean; archived: boolean }
        assert.equal(cancelled.canSend, false)
        assert.equal(cancelled.archived, true)
      },
    )
    await prisma.project.update({
      where: { id: project.id },
      data: { workspaceGroupId: project.id },
    })
    const groupedHistory = (await (
      await call(staff, `/${project.id}`)
    ).json()) as { project: { workspaceId: string } }
    assert.equal(groupedHistory.project.workspaceId, `group:${project.id}`)
  },
)
