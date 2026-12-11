import assert from "node:assert/strict"
import { test } from "node:test"
import { seedPg019 } from "./support/pg019-client-fixture.js"
import { startPgliteApp } from "./support/pglite-app.js"

type Inbox = {
  notifications: { id: string; type: string; subject: string | null }[]
  unreadCount: number
  total?: number
}

test("staff see a staffing allocation only while they are on the project", async (t) => {
  const { prisma, base } = await startPgliteApp(t)
  const { staff, head, records } = await seedPg019(prisma)
  const { request, project } = records[0]!
  const department = await prisma.department.findFirstOrThrow()
  await prisma.serviceRequest.update({
    where: { id: request.id },
    data: { acceptedDepartmentId: department.id },
  })
  await prisma.requestWorkflow.create({ data: { requestId: request.id } })
  const employee = await prisma.employee.create({
    data: {
      employeeId: "SYN-STAFFING-1",
      fullName: "Synthetic Staff",
      departmentId: department.id,
      userId: staff.user.id,
    },
  })
  const assignment = { projectId: project.id, employeeId: employee.id }
  await prisma.projectStaff.create({
    data: { ...assignment, approvedById: head.user.id, weeklyHours: 10 },
  })
  const event = await prisma.workflowEvent.create({
    data: {
      requestId: request.id,
      actorId: head.user.id,
      type: "STAFFING_ALLOCATED",
      summary: "Department head allocated 10 hours/week to Project A",
      entityId: project.id,
    },
  })
  const notice = await prisma.workflowNotification.create({
    data: { userId: staff.user.id, requestId: request.id, eventId: event.id },
  })
  // Anything else about the request stays with the head and the client.
  const otherEvent = await prisma.workflowEvent.create({
    data: {
      requestId: request.id,
      type: "QUOTATION_SUBMITTED",
      summary: "Synthetic quotation notice",
      internal: true,
    },
  })
  await prisma.workflowNotification.create({
    data: {
      userId: staff.user.id,
      requestId: request.id,
      eventId: otherEvent.id,
    },
  })

  const headers = { authorization: `Bearer ${staff.token}` }
  const endpoint = `${base}/request-workflows/notifications`
  const inbox = async () => {
    const response = await fetch(endpoint, { headers })
    assert.equal(response.status, 200)
    return (await response.json()) as Inbox
  }
  const markRead = async () =>
    (
      await fetch(`${endpoint}/${notice.id}/read`, {
        method: "PATCH",
        headers,
      })
    ).status

  const assigned = await inbox()
  assert.deepEqual(
    assigned.notifications.map(({ id, subject }) => ({ id, subject })),
    [{ id: notice.id, subject: "Project A" }],
  )
  assert.equal(assigned.unreadCount, 1)

  // Someone replaced on the project can no longer open it.
  await prisma.projectStaff.delete({
    where: { projectId_employeeId: assignment },
  })
  assert.deepEqual((await inbox()).notifications, [])
  assert.equal(await markRead(), 404)

  await prisma.projectStaff.create({
    data: { ...assignment, approvedById: head.user.id, weeklyHours: 10 },
  })
  assert.equal(await markRead(), 200)
  assert.equal((await inbox()).unreadCount, 0)
})

test("the larger notification page returns a total and leaves the default page alone", async (t) => {
  const { prisma, base } = await startPgliteApp(t)
  const { a, records } = await seedPg019(prisma)
  const requestId = records[0]!.request.id
  await prisma.requestWorkflow.create({ data: { requestId } })
  for (let index = 0; index < 45; index++) {
    const event = await prisma.workflowEvent.create({
      data: {
        requestId,
        type: "REQUEST_ACCEPTED",
        summary: `Synthetic public notice ${index}`,
      },
    })
    await prisma.workflowNotification.create({
      data: { userId: a.user.id, requestId, eventId: event.id },
    })
  }
  const load = async (query: string) => {
    const response = await fetch(
      `${base}/request-workflows/notifications${query}`,
      { headers: { authorization: `Bearer ${a.token}` } },
    )
    return { status: response.status, body: (await response.json()) as Inbox }
  }

  const standard = await load("")
  assert.equal(standard.body.notifications.length, 6)
  assert.equal("total" in standard.body, false)

  const large = await load("?size=40")
  assert.equal(large.body.notifications.length, 40)
  assert.equal(large.body.total, 45)
  assert.equal(large.body.unreadCount, 45)

  for (const size of ["41", "0", "all", "40&size=40"])
    assert.equal((await load(`?size=${size}`)).status, 400, size)
})
