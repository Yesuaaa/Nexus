import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import type { TestContext } from "node:test"
import type { WorkflowContext, Actor } from "./context.js"
import { manilaCalendarDay } from "../../src/shared/calendar-date.js"

/** Agreement, payment, project activation and staffing. */
export async function activationAndStaffing(
  t: TestContext,
  {
    read,
    head,
    send,
    inactiveEmployee,
    foreignEmployee,
    act,
    employee,
    client,
    state,
    admin,
    prisma,
    request,
    base,
    otherClient,
    staff,
    foreignDepartment,
    department,
    paymentAdmin,
    user,
  }: WorkflowContext,
) {
  const internal = (actor: Actor, path = "", method = "GET", body?: unknown) =>
    fetch(`${base}/internal-conversations${path}`, {
      method,
      headers: { ...actor.headers, "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
  const message = (body: string) => ({ body, clientMessageId: randomUUID() })
  let projectChatId: string
  await t.test(
    "quotation acceptance satisfies agreement while payment and staffing block premature activation",
    async () => {
      const current = await read(head)
      assert.equal(
        (await send(head, { type: "ACTIVATE_PROJECT" }, current.version))
          .status,
        409,
      )
      for (const invalid of [inactiveEmployee.id, foreignEmployee.id])
        assert.equal(
          (
            await send(
              head,
              { type: "STAFF_PROJECT", employeeIds: [invalid] },
              current.version,
            )
          ).status,
          409,
        )
      await act(head, { type: "STAFF_PROJECT", employeeIds: [employee.id] })
      assert.equal((await read(client)).agreement!.status, "APPROVED")
      const beforePayment = await read(head)
      assert.equal(
        (
          await send(
            client,
            {
              type: "SUBMIT_PAYMENT",
              fileId: state.submittedFileId,
              reference: "BANK",
            },
            beforePayment.version,
          )
        ).status,
        410,
      )
      assert.equal(
        (
          await send(
            head,
            { type: "VERIFY_PAYMENT", approve: true, note: "" },
            beforePayment.version,
          )
        ).status,
        410,
      )
      assert.equal(
        (await send(head, { type: "ACTIVATE_PROJECT" }, beforePayment.version))
          .status,
        409,
      )
      // The gateway is covered separately; seed its verified outcome to test activation.
      await prisma.workflowPayment.update({
        where: { requestId: request.id },
        data: { status: "VERIFIED", isTest: true, reference: "test-payment" },
      })
      const teammate = await user("WorkflowTeammate", "STAFF")
      const teammateEmployee = await prisma.employee.create({
        data: {
          employeeId: "WF-TEAM-STAFF",
          fullName: "Workflow Teammate",
          userId: teammate.id,
          departmentId: department.id,
        },
      })
      const departmentTeams = `${base}/departments/${department.id}/teams`
      const createdTeam = await fetch(departmentTeams, {
        method: "POST",
        headers: { ...admin.headers, "content-type": "application/json" },
        body: JSON.stringify({
          name: "Booking Team",
          memberIds: [employee.id],
        }),
      })
      assert.equal(createdTeam.status, 201, await createdTeam.clone().text())
      const { team } = (await createdTeam.json()) as { team: { id: string } }
      const teamChat = await prisma.internalConversation.findUniqueOrThrow({
        where: { teamId: team.id },
      })
      assert.equal((await internal(staff, `/${teamChat.id}`)).status, 200)
      assert.equal((await internal(teammate, `/${teamChat.id}`)).status, 404)
      assert.equal((await internal(admin, `/${teamChat.id}`)).status, 404)
      assert.equal(
        (
          await internal(
            staff,
            `/${teamChat.id}/messages`,
            "POST",
            message("Team history"),
          )
        ).status,
        201,
      )
      const monday = manilaCalendarDay()
      monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7))
      await prisma.workloadCapacity.create({
        data: {
          employeeId: employee.id,
          week: monday.toISOString().slice(0, 10),
          scheduledHours: 0,
          timeOffHours: 0,
          updatedById: head.id,
        },
      })
      const beforeTeamSelection = await read(head)
      const foreignTeam = await prisma.team.create({
        data: { name: "Other Team", departmentId: foreignDepartment.id },
      })
      for (const input of [
        { teamIds: [foreignTeam.id], employeeIds: [teammateEmployee.id] },
        { teamIds: [team.id], expectedEmployeeIds: [teammateEmployee.id] },
      ])
        assert.equal(
          (
            await send(
              head,
              { type: "STAFF_PROJECT", ...input },
              beforeTeamSelection.version,
            )
          ).status,
          409,
        )
      const ready = await act(head, {
        type: "STAFF_PROJECT",
        teamIds: [team.id],
        employeeIds: [employee.id, teammateEmployee.id],
        expectedEmployeeIds: [employee.id, teammateEmployee.id],
      })
      assert.equal(ready.payment!.status, "VERIFIED")
      assert.equal(ready.state, "READY_FOR_ACTIVATION")
      assert.equal(ready.project!.status, "PLANNED")
      assert.equal((await read(head)).project!.status, "PLANNED")
      assert.equal((await read()).project, null)
      assert.equal(
        await prisma.projectStaff.count({
          where: { projectId: ready.project!.id },
        }),
        2,
      )
      assert.equal(
        await prisma.internalConversation.count({
          where: { projectId: ready.project!.id },
        }),
        0,
      )
      const today = manilaCalendarDay()
      const policy = await prisma.attendancePolicy.create({
        data: {
          name: "Workflow attendance",
          timeZone: "Asia/Manila",
          days: {
            create: Array.from({ length: 7 }, (_, weekday) => ({
              weekday,
              isWorkingDay: true,
              requiredMinutes: 480,
            })),
          },
        },
      })
      const policyAssignment = await prisma.attendancePolicyAssignment.create({
        data: {
          policyId: policy.id,
          employeeId: teammateEmployee.id,
          effectiveFrom: today,
        },
      })
      const leave = await prisma.leaveRequest.create({
        data: {
          requestKey: randomUUID(),
          employeeId: teammateEmployee.id,
          requestedById: teammate.id,
          type: "ANNUAL",
          reason: "Private leave reason",
          startDate: today,
          endDate: today,
          status: "APPROVED",
          days: {
            create: {
              employeeId: teammateEmployee.id,
              assignmentId: policyAssignment.id,
              workDate: today,
              policyName: policy.name,
              timeZone: policy.timeZone,
              baseRequiredMinutes: 480,
              leaveMinutes: 480,
            },
          },
        },
      })
      const manager = await read(head)
      const unavailable = await send(
        head,
        { type: "ACTIVATE_PROJECT" },
        manager.version,
      )
      assert.equal(unavailable.status, 409, await unavailable.clone().text())
      const leaveError = await unavailable.text()
      assert.match(leaveError, /approved full-day leave/)
      assert.ok(!leaveError.includes("Private leave reason"))
      await prisma.leaveRequest.update({
        where: { id: leave.id },
        data: { status: "REVERSED", version: { increment: 1 } },
      })
      const response = await send(
        admin,
        { type: "ACTIVATE_PROJECT" },
        manager.version,
      )
      assert.equal(response.status, 403)
      const activationId = randomUUID()
      const activations = await Promise.all([
        send(head, { type: "ACTIVATE_PROJECT" }, manager.version, activationId),
        send(head, { type: "ACTIVATE_PROJECT" }, manager.version, activationId),
      ])
      for (const activation of activations)
        assert.equal(activation.status, 200, await activation.clone().text())
      const active = await read()
      assert.equal(active.state, "ACTIVE_PROJECT")
      assert.equal(active.project!.status, "IN_PROGRESS")
      state.projectId = active.project!.id
      const projectChat = await prisma.internalConversation.findUniqueOrThrow({
        where: { projectId: state.projectId },
      })
      projectChatId = projectChat.id
      assert.equal(projectChat.kind, "PROJECT_STAFF")
      assert.equal((await internal(teammate, `/${projectChatId}`)).status, 200)
      assert.equal((await internal(client, `/${projectChatId}`)).status, 403)
      assert.equal((await internal(head, `/${projectChatId}`)).status, 404)
      assert.equal(
        (
          await internal(
            staff,
            `/${projectChatId}/messages`,
            "POST",
            message("Staff only"),
          )
        ).status,
        201,
      )
      const inbox = (await (await internal(teammate)).json()) as {
        conversations: {
          id: string
          group?: { kind: string }
          unreadCount: number
        }[]
      }
      assert.deepEqual(
        inbox.conversations.map(({ id, group, unreadCount }) => [
          id,
          group?.kind,
          unreadCount,
        ]),
        [[projectChatId, "PROJECT_STAFF", 1]],
      )
      const clientChat = await fetch(
        `${base}/project-conversations/${state.projectId}`,
        {
          headers: client.headers,
        },
      )
      assert.equal(clientChat.status, 200)
      assert.ok(!(await clientChat.text()).includes("Staff only"))
      await prisma.employee.update({
        where: { id: employee.id },
        data: { teamId: null },
      })
      await prisma.employee.update({
        where: { id: teammateEmployee.id },
        data: { teamId: team.id },
      })
      assert.equal((await internal(staff, `/${teamChat.id}`)).status, 404)
      assert.equal((await internal(staff, `/${projectChatId}`)).status, 200)
      assert.equal((await internal(teammate, `/${teamChat.id}`)).status, 200)
      const disbanded = await fetch(`${departmentTeams}/${team.id}`, {
        method: "DELETE",
        headers: admin.headers,
      })
      assert.equal(disbanded.status, 200, await disbanded.clone().text())
      const archived = await internal(teammate, `/${teamChat.id}`)
      assert.equal(archived.status, 200)
      const history = (await archived.json()) as {
        archived: boolean
        canSend: boolean
        messages: { body: string }[]
      }
      assert.equal(history.archived, true)
      assert.equal(history.canSend, false)
      assert.deepEqual(
        history.messages.map(({ body }) => body),
        ["Team history"],
      )
      const activeChats = (await (await internal(teammate)).json()) as {
        conversations: { id: string }[]
      }
      const archivedChats = (await (
        await internal(teammate, "?view=archived")
      ).json()) as {
        conversations: { id: string }[]
      }
      assert.deepEqual(
        activeChats.conversations.map(({ id }) => id),
        [projectChatId],
      )
      assert.deepEqual(
        archivedChats.conversations.map(({ id }) => id),
        [teamChat.id],
      )
      assert.equal((await internal(staff, `/${teamChat.id}`)).status, 404)
      assert.equal(
        (
          await internal(
            teammate,
            `/${teamChat.id}/messages`,
            "POST",
            message("After archive"),
          )
        ).status,
        409,
      )
      assert.equal(
        await prisma.projectStaff.count({
          where: { projectId: state.projectId },
        }),
        2,
      )
      assert.equal(
        await prisma!.project.count({ where: { requestId: request.id } }),
        1,
      )
      assert.equal(
        await prisma!.projectMilestone.count({
          where: { projectId: state.projectId },
        }),
        2,
      )
      const persisted = await prisma!.project.findUniqueOrThrow({
        where: { id: state.projectId },
      })
      assert.equal(persisted.quotationId, state.acceptedQuotationId)
      assert.ok(
        active.events.some((event) => event.type === "PROJECT_ACTIVATED"),
      )
      assert.equal(active.internal, undefined)
      const workspace = await fetch(`${base}/projects/${state.projectId}`, {
        headers: client.headers,
      })
      assert.equal(workspace.status, 200)
      const workspaceJson = await workspace.text()
      assert.ok(!workspaceJson.includes("Private staffing cost estimate"))
      assert.ok(!workspaceJson.includes(employee.id))
      assert.equal(
        (
          await fetch(`${base}/projects/${state.projectId}`, {
            headers: otherClient.headers,
          })
        ).status,
        404,
      )
      const clientProject = JSON.parse(workspaceJson) as {
        milestones: unknown[]
        canManage: boolean
      }
      assert.deepEqual(clientProject.milestones, [])
      assert.equal(clientProject.canManage, false)
      const staffWorkspace = await fetch(
        `${base}/projects/${state.projectId}`,
        {
          headers: staff.headers,
        },
      )
      assert.equal(staffWorkspace.status, 200)
      const { milestones } = (await staffWorkspace.json()) as {
        milestones: { id: string; completedAt: string | null }[]
      }
      assert.equal(milestones.length, 2)
      const milestoneId = milestones[0]!.id
      const patchMilestone = (actor: Actor, completed: boolean) =>
        fetch(`${base}/projects/${state.projectId}/milestones/${milestoneId}`, {
          method: "PATCH",
          headers: { ...actor.headers, "content-type": "application/json" },
          body: JSON.stringify({ completed }),
        })
      assert.equal((await patchMilestone(client, true)).status, 404)
      const completed = await patchMilestone(staff, true)
      assert.equal(completed.status, 200, await completed.clone().text())
      assert.ok(
        (
          (await completed.json()) as {
            milestones: { completedAt: string | null }[]
          }
        ).milestones[0]!.completedAt,
      )
      const reopened = await patchMilestone(staff, false)
      assert.equal(reopened.status, 200)
      assert.equal(
        (
          (await reopened.json()) as {
            milestones: { completedAt: string | null }[]
          }
        ).milestones[0]!.completedAt,
        null,
      )
      await prisma!.employee.update({
        where: { id: employee.id },
        data: { departmentId: foreignDepartment.id },
      })
      assert.equal(
        (
          await fetch(`${base}/projects/${state.projectId}`, {
            headers: staff.headers,
          })
        ).status,
        404,
      )
      assert.equal((await patchMilestone(staff, true)).status, 404)
      assert.equal((await internal(staff, `/${projectChatId}`)).status, 404)
      assert.equal(
        (await internal(staff, `/${projectChatId}/typing`, "POST")).status,
        404,
      )
      const movedInbox = (await (await internal(staff)).json()) as {
        conversations: { id: string }[]
        unreadCount: number
      }
      assert.ok(
        !movedInbox.conversations.some(({ id }) => id === projectChatId),
      )
      assert.equal(movedInbox.unreadCount, 0)
      // The head still sees the person who left, marked as unavailable.
      const teamMember = async () =>
        (await read(head)).internal!.staff.find(({ id }) => id === employee.id)
      const departed = await teamMember()
      assert.equal(departed?.assigned, true)
      assert.equal(departed?.eligible, false)
      await prisma!.employee.update({
        where: { id: employee.id },
        data: { departmentId: department.id },
      })
      assert.equal((await internal(staff, `/${projectChatId}`)).status, 200)
      assert.equal((await teamMember())?.eligible, true)
    },
  )

  await t.test(
    "department heads can update active service staffing without creating another workspace",
    async () => {
      const current = await read(head)
      assert.equal(current.state, "ACTIVE_PROJECT")
      for (const actor of [client, paymentAdmin])
        assert.equal(
          (
            await send(
              actor,
              { type: "STAFF_PROJECT", employeeIds: [employee.id] },
              current.version,
            )
          ).status,
          403,
        )
      for (const id of [inactiveEmployee.id, foreignEmployee.id])
        assert.equal(
          (
            await send(
              head,
              { type: "STAFF_PROJECT", employeeIds: [id] },
              current.version,
            )
          ).status,
          409,
        )
      const newStaff = await user("WorkflowNewContributor", "STAFF")
      const newEmployee = await prisma!.employee.create({
        data: {
          employeeId: "WF-NEW-CONTRIBUTOR",
          fullName: "New Contributor",
          departmentId: department.id,
          userId: newStaff.id,
        },
      })
      const updated = await act(head, {
        type: "STAFF_PROJECT",
        employeeIds: [newEmployee.id],
      })
      assert.equal(updated.state, "ACTIVE_PROJECT")
      assert.equal(updated.project!.id, state.projectId)
      assert.equal((await internal(staff, `/${projectChatId}`)).status, 404)
      assert.equal((await internal(newStaff, `/${projectChatId}`)).status, 200)
      assert.equal(
        await prisma!.project.count({ where: { requestId: request.id } }),
        1,
      )
      assert.equal(
        await prisma!.projectStaff.count({
          where: { projectId: state.projectId },
        }),
        1,
      )
      assert.equal(
        await prisma!.projectMilestone.count({
          where: { projectId: state.projectId },
        }),
        2,
      )
      assert.equal(
        (
          await fetch(`${base}/projects/${state.projectId}`, {
            headers: staff.headers,
          })
        ).status,
        404,
      )
      assert.equal(
        (
          await fetch(`${base}/projects/${state.projectId}`, {
            headers: newStaff.headers,
          })
        ).status,
        200,
      )
      await act(head, { type: "STAFF_PROJECT", employeeIds: [employee.id] })
    },
  )
}
