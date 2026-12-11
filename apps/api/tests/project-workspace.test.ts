import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { issueSession } from "../src/features/auth/auth.service.js"
import type { ProjectWorkPlan } from "../src/features/project-workspace/templates.js"
import { auditCode } from "../src/features/service-operation-logs/audit-context.js"
import { startPgliteApp } from "./support/pglite-app.js"

type Booking = {
  request: { id: string }
  project: { id: string }
}

type Workspace = {
  id: string
  name: string
  status: string
  structure: string
  workstreams: {
    id: string
    requestId: string | null
    status: string
    templateKey: string | null
    plan: ProjectWorkPlan | null
  }[]
}

test(
  "[NEX-003] workspace lifecycle API validates bookings, manager access, and persisted transitions",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base: apiBase } = await startPgliteApp(t)
    const base = `${apiBase}/project-workspace`

    const head = await prisma.user.create({
      data: {
        id: "nex003-head",
        email: "nex003-head@example.com",
        fullName: "NEX-003 Department Head",
        passwordHash: "test-only-hash",
        role: "STAFF",
      },
    })
    const client = await prisma.user.create({
      data: {
        id: "nex003-client",
        email: "nex003-client@example.com",
        fullName: "NEX-003 Client",
        passwordHash: "test-only-hash",
        role: "USER",
      },
    })
    const department = await prisma.department.create({
      data: {
        id: "nex003-department",
        name: "NEX-003 Department",
        code: "NX3",
        headId: head.id,
      },
    })
    await prisma.user.update({
      where: { id: head.id },
      data: { departmentId: department.id },
    })
    const staff = await prisma.user.create({
      data: {
        id: "nex003-staff",
        email: "nex003-staff@example.com",
        fullName: "NEX-003 Staff",
        passwordHash: "test-only-hash",
        role: "STAFF",
        departmentId: department.id,
      },
    })
    await prisma.employee.create({
      data: {
        employeeId: "NEX003-HEAD",
        fullName: head.fullName!,
        userId: head.id,
        departmentId: department.id,
      },
    })
    await prisma.employee.create({
      data: {
        employeeId: "NEX003-STAFF",
        fullName: staff.fullName!,
        userId: staff.id,
        departmentId: department.id,
      },
    })
    const service = await prisma.service.create({
      data: {
        name: "NEX-003 Test Service",
        description: "Isolated workspace lifecycle fixture.",
        departments: { connect: { id: department.id } },
      },
    })

    async function createBooking(
      key: string,
      approved: boolean,
    ): Promise<Booking> {
      const title = `NEX-003 Booking ${key}`
      const request = await prisma.serviceRequest.create({
        data: {
          id: `nex003-request-${key}`,
          clientId: client.id,
          serviceId: service.id,
          title,
          referenceNumber: `NEX003-${key}`,
          acceptedDepartmentId: department.id,
          workflow: { create: { state: "READY_FOR_ACTIVATION" } },
        },
      })
      if (approved) {
        const quotation = await prisma.workflowQuotation.create({
          data: {
            requestId: request.id,
            version: 1,
            scope: "Approved NEX-003 fixture scope",
            deliverables: [],
            lineItems: [],
            total: 100,
            currency: "PHP",
            timeline: "One week",
            paymentTerms: "Due on receipt",
            paymentDue: 100,
            validUntil: new Date("2027-01-01T00:00:00.000Z"),
            createdById: head.id,
          },
        })
        await prisma.workflowApproval.create({
          data: {
            requestId: request.id,
            quotationId: quotation.id,
            amount: 100,
            currency: "PHP",
            approvedById: head.id,
          },
        })
      }
      const project = await prisma.project.create({
        data: {
          id: `nex003-project-${key}`,
          clientId: client.id,
          name: title,
          requestId: request.id,
          status: "PLANNED",
        },
      })
      return { request, project }
    }

    const first = await createBooking("first", true)
    const second = await createBooking("second", true)
    const third = await createBooking("third", true)
    const unapproved = await createBooking("unapproved", false)

    const sessions = new Map<string, string>()
    sessions.set(head.id, (await issueSession(head)).token)
    sessions.set(staff.id, (await issueSession(staff)).token)
    async function request(
      path: string,
      actorId: string,
      method = "GET",
      body?: unknown,
    ) {
      return fetch(`${base}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${sessions.get(actorId)}`,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    }

    function createPayload(
      requestIds: string[],
      structure: "SEPARATE" | "MULTI_WORKSTREAM",
      name: string,
    ) {
      return {
        requestIds,
        structure,
        name,
        templateKeys: Object.fromEntries(
          requestIds.map((requestId) => [requestId, "blank-custom"]),
        ),
        customPlans: Object.fromEntries(
          requestIds.map((requestId, index) => [
            requestId,
            {
              phases: [
                {
                  id: `nex003-phase-${index}`,
                  title: "NEX-003 Plan",
                  tasks: [],
                },
              ],
            },
          ]),
        ),
      }
    }

    async function workspace(id: string): Promise<Workspace> {
      const response = await request(`/${id}`, head.id)
      assert.equal(response.status, 200, await response.clone().text())
      return (await response.json()) as Workspace
    }

    const approvedResponse = await request("/approved-bookings", head.id)
    assert.equal(approvedResponse.status, 200)
    const approvedBookings = (await approvedResponse.json()) as {
      requestId: string
      projectId: string
    }[]
    assert.deepEqual(
      approvedBookings.map(({ requestId }) => requestId).sort(),
      [first.request.id, second.request.id, third.request.id].sort(),
    )

    const groupsBefore = await prisma.projectWorkspaceGroup.count()
    const staffCreate = await request(
      "/",
      staff.id,
      "POST",
      createPayload([third.request.id], "SEPARATE", "Ignored name"),
    )
    assert.equal(staffCreate.status, 403)
    assert.equal(await prisma.projectWorkspaceGroup.count(), groupsBefore)
    assert.equal(
      (
        await prisma.project.findUniqueOrThrow({
          where: { id: third.project.id },
        })
      ).workspaceGroupId,
      null,
    )

    const invalidCreate = await request(
      "/",
      head.id,
      "POST",
      createPayload(
        [third.request.id, unapproved.request.id],
        "MULTI_WORKSTREAM",
        "Invalid mixed workspace",
      ),
    )
    assert.equal(invalidCreate.status, 409)
    assert.equal(await prisma.projectWorkspaceGroup.count(), groupsBefore)
    assert.equal(
      (
        await prisma.project.findUniqueOrThrow({
          where: { id: third.project.id },
        })
      ).workspaceGroupId,
      null,
    )
    assert.equal(
      await prisma.workflowEvent.count({
        where: {
          requestId: { in: [third.request.id, unapproved.request.id] },
          type: "WORKSPACE_CREATED",
        },
      }),
      0,
    )

    const createResponse = await request(
      "/",
      head.id,
      "POST",
      createPayload(
        [first.request.id, second.request.id],
        "MULTI_WORKSTREAM",
        "Initial NEX-003 Workspace",
      ),
    )
    assert.equal(
      createResponse.status,
      201,
      await createResponse.clone().text(),
    )
    const created = (await createResponse.json()) as {
      workspaces: { id: string; name: string }[]
    }
    assert.equal(created.workspaces.length, 1)
    const workspaceId = created.workspaces[0]!.id
    assert.equal(created.workspaces[0]!.name, "Initial NEX-003 Workspace")
    assert.equal(await prisma.projectWorkspaceGroup.count(), groupsBefore + 1)
    for (const project of [first.project, second.project]) {
      const persisted = await prisma.project.findUniqueOrThrow({
        where: { id: project.id },
      })
      assert.equal(persisted.workspaceGroupId, workspaceId)
      assert.equal(persisted.templateKey, "blank-custom")
      assert.ok(persisted.workPlan)
    }
    const createdView = await workspace(workspaceId)
    assert.equal(createdView.name, "Initial NEX-003 Workspace")
    assert.equal(createdView.structure, "MULTI_WORKSTREAM")
    assert.deepEqual(
      createdView.workstreams.map(({ requestId }) => requestId).sort(),
      [first.request.id, second.request.id].sort(),
    )

    const staleCreate = await request(
      "/",
      head.id,
      "POST",
      createPayload(
        [first.request.id, third.request.id],
        "MULTI_WORKSTREAM",
        "Stale NEX-003 Workspace",
      ),
    )
    assert.equal(staleCreate.status, 409)
    assert.equal(await prisma.projectWorkspaceGroup.count(), groupsBefore + 1)
    assert.equal(
      (
        await prisma.project.findUniqueOrThrow({
          where: { id: third.project.id },
        })
      ).workspaceGroupId,
      null,
    )

    const deniedRename = await request(`/${workspaceId}`, staff.id, "PATCH", {
      name: "Unauthorized rename",
    })
    assert.equal(deniedRename.status, 404)
    const deniedCancel = await request(
      `/${workspaceId}/cancel`,
      staff.id,
      "POST",
    )
    assert.equal(deniedCancel.status, 404)
    assert.equal(
      (await workspace(workspaceId)).name,
      "Initial NEX-003 Workspace",
    )
    assert.deepEqual(
      (
        await prisma.project.findMany({
          where: { id: { in: [first.project.id, second.project.id] } },
          select: { status: true },
        })
      )
        .map(({ status }) => status)
        .sort(),
      ["PLANNED", "PLANNED"],
    )

    const renamed = await request(`/${workspaceId}`, head.id, "PATCH", {
      name: "  Renamed NEX-003 Workspace  ",
    })
    assert.equal(renamed.status, 200)
    assert.deepEqual(await renamed.json(), { saved: true })
    assert.equal(
      (await workspace(workspaceId)).name,
      "Renamed NEX-003 Workspace",
    )

    const invalidHold = await request(
      `/${workspaceId}/status`,
      head.id,
      "POST",
      { action: "ON_HOLD" },
    )
    assert.equal(invalidHold.status, 409)
    assert.deepEqual(
      (
        await prisma.project.findMany({
          where: { id: { in: [first.project.id, second.project.id] } },
          select: { status: true },
        })
      )
        .map(({ status }) => status)
        .sort(),
      ["PLANNED", "PLANNED"],
    )

    await prisma.project.updateMany({
      where: { id: { in: [first.project.id, second.project.id] } },
      data: { status: "IN_PROGRESS" },
    })
    const heldResponse = await request(
      `/${workspaceId}/status`,
      head.id,
      "POST",
      { action: "ON_HOLD" },
    )
    assert.equal(heldResponse.status, 200, await heldResponse.clone().text())
    const held = (await heldResponse.json()) as Workspace
    assert.equal(held.status, "ON_HOLD")
    assert.ok(held.workstreams.every(({ status }) => status === "ON_HOLD"))

    const resumedResponse = await request(
      `/${workspaceId}/status`,
      head.id,
      "POST",
      { action: "RESUME" },
    )
    assert.equal(
      resumedResponse.status,
      200,
      await resumedResponse.clone().text(),
    )
    const resumed = (await resumedResponse.json()) as Workspace
    assert.equal(resumed.status, "IN_PROGRESS")
    assert.ok(
      resumed.workstreams.every(({ status }) => status === "IN_PROGRESS"),
    )
    assert.ok(
      (
        await prisma.project.findMany({
          where: { id: { in: [first.project.id, second.project.id] } },
          select: { status: true },
        })
      ).every(({ status }) => status === "IN_PROGRESS"),
    )

    const invalidResume = await request(
      `/${workspaceId}/status`,
      head.id,
      "POST",
      { action: "RESUME" },
    )
    assert.equal(invalidResume.status, 409)
    assert.equal((await workspace(workspaceId)).status, "IN_PROGRESS")

    await prisma.workflowPayment.createMany({
      data: [
        {
          requestId: first.request.id,
          amount: 100,
          currency: "PHP",
          status: "VERIFIED",
        },
        {
          requestId: second.request.id,
          amount: 40,
          currency: "PHP",
          status: "VERIFIED",
        },
      ],
    })
    const unpaidCompletion = await request(
      `/${workspaceId}/status`,
      head.id,
      "POST",
      { action: "COMPLETE" },
    )
    assert.equal(unpaidCompletion.status, 409)
    assert.match(await unpaidCompletion.text(), /Booking second.*paid in full/)
    assert.equal((await workspace(workspaceId)).status, "IN_PROGRESS")
    await prisma.invoice.create({
      data: {
        invoiceNumber: "NEX003-REMAINING-BALANCE",
        requestId: second.request.id,
        clientId: client.id,
        createdById: head.id,
        status: "ISSUED",
        description: "Remaining service balance",
        total: 60,
        issueDate: new Date(),
        dueDate: new Date(),
        payments: {
          create: {
            amount: 60,
            paidAt: new Date(),
            createdById: head.id,
            idempotencyKey: "nex003-remaining-balance",
          },
        },
      },
    })
    const firstPayment = { requestId: first.request.id }
    for (const incomplete of [{ refundedAmount: 10 }, { isTest: true }]) {
      await prisma.workflowPayment.update({
        where: firstPayment,
        data: incomplete,
      })
      const blocked = await request(`/${workspaceId}/status`, head.id, "POST", {
        action: "COMPLETE",
      })
      assert.equal(blocked.status, 409)
      assert.match(await blocked.text(), /Booking first.*paid in full/)
      await prisma.workflowPayment.update({
        where: firstPayment,
        data: { refundedAmount: 0, isTest: false },
      })
    }

    const oldInvoice = await prisma.invoice.create({
      data: {
        invoiceNumber: "NEX003-UNALLOCATED",
        requestId: first.request.id,
        clientId: client.id,
        createdById: head.id,
        status: "ISSUED",
        description: "An issued invoice awaiting commencement allocation",
        total: 50,
        issueDate: new Date(),
        dueDate: new Date(),
      },
    })
    const requestBefore = await prisma.serviceRequest.findUniqueOrThrow({
      where: { id: first.request.id },
      include: { service: true },
    })
    const completedResponse = await request(
      `/${workspaceId}/status`,
      head.id,
      "POST",
      { action: "COMPLETE" },
    )
    assert.equal(
      completedResponse.status,
      200,
      await completedResponse.clone().text(),
    )
    const completed = (await completedResponse.json()) as Workspace
    assert.equal(completed.status, "COMPLETED")
    assert.equal(
      (await prisma.invoice.findUniqueOrThrow({ where: { id: oldInvoice.id } }))
        .status,
      "ISSUED",
    )
    const completionTrace = completedResponse.headers.get("X-Correlation-ID")!
    const completionLogs = await prisma.projectManagementLog.findMany({
      where: { correlationId: completionTrace, event: "WORKSPACE_COMPLETED" },
    })
    assert.deepEqual(
      completionLogs.map(({ projectId }) => projectId).sort(),
      [first.project.id, second.project.id].sort(),
    )
    assert.ok(
      completionLogs.every(
        ({ workspaceId: id, actorId }) =>
          id === workspaceId && actorId === head.id,
      ),
    )
    assert.equal(
      await prisma.serviceOperationLog.count({
        where: { correlationId: completionTrace, event: "REQUEST_CONCLUDED" },
      }),
      2,
    )
    const concluded = await prisma.serviceOperationLog.findFirstOrThrow({
      where: {
        correlationId: completionTrace,
        event: "REQUEST_CONCLUDED",
        requestId: first.request.id,
      },
    })
    assert.equal(
      concluded.targetLabel,
      `${requestBefore.service.name} (${requestBefore.referenceNumber ?? requestBefore.id})`,
    )
    assert.deepEqual(concluded.changes, [
      {
        field: "Status",
        before: auditCode(requestBefore.status),
        after: "Concluded",
      },
    ])
    assert.ok(
      completed.workstreams.every(({ status }) => status === "COMPLETED"),
    )
    assert.ok(
      (
        await prisma.project.findMany({
          where: { id: { in: [first.project.id, second.project.id] } },
          select: { status: true },
        })
      ).every(({ status }) => status === "COMPLETED"),
    )

    const archivedRename = await request(`/${workspaceId}`, head.id, "PATCH", {
      name: "Cannot rename completed workspace",
    })
    assert.equal(archivedRename.status, 409)
    assert.equal(
      (await workspace(workspaceId)).name,
      "Renamed NEX-003 Workspace",
    )

    const separateCreate = await request(
      "/",
      head.id,
      "POST",
      createPayload([third.request.id], "SEPARATE", "Ignored separate name"),
    )
    assert.equal(
      separateCreate.status,
      201,
      await separateCreate.clone().text(),
    )
    const separate = (await separateCreate.json()) as {
      workspaces: { id: string; name: string }[]
    }
    assert.equal(separate.workspaces.length, 1)
    const cancellableId = separate.workspaces[0]!.id
    const thirdBefore = await prisma.serviceRequest.findUniqueOrThrow({
      where: { id: third.request.id },
    })
    const deniedSeparateCancel = await request(
      `/${cancellableId}/cancel`,
      staff.id,
      "POST",
    )
    assert.equal(deniedSeparateCancel.status, 404)
    assert.equal(
      (
        await prisma.project.findUniqueOrThrow({
          where: { id: third.project.id },
        })
      ).status,
      "PLANNED",
    )

    const cancelledResponse = await request(
      `/${cancellableId}/cancel`,
      head.id,
      "POST",
    )
    assert.equal(cancelledResponse.status, 200)
    assert.deepEqual(await cancelledResponse.json(), { saved: true })
    assert.deepEqual(
      await prisma.serviceOperationLog.findMany({
        where: { event: "REQUEST_CANCELLED", requestId: third.request.id },
        select: { actorId: true, changes: true },
      }),
      [
        {
          actorId: head.id,
          changes: [
            {
              field: "Status",
              before: auditCode(thirdBefore.status),
              after: "Cancelled",
            },
          ],
        },
      ],
    )
    assert.equal((await workspace(cancellableId)).status, "CANCELLED")
    assert.equal(
      (
        await prisma.project.findUniqueOrThrow({
          where: { id: third.project.id },
        })
      ).status,
      "CANCELLED",
    )
    const repeatedCancel = await request(
      `/${cancellableId}/cancel`,
      head.id,
      "POST",
    )
    assert.equal(repeatedCancel.status, 409)
    assert.equal((await workspace(cancellableId)).status, "CANCELLED")

    await t.test(
      "[NEX-004] plan and task API updates persist and enforce project scope",
      async () => {
        const booking = await createBooking("plan-tasks", true)
        const createWorkspace = await request(
          "/",
          head.id,
          "POST",
          createPayload([booking.request.id], "SEPARATE", ""),
        )
        assert.equal(createWorkspace.status, 201)
        const createdWorkspace = (await createWorkspace.json()) as {
          workspaces: { id: string }[]
        }
        const workspaceId = createdWorkspace.workspaces[0]!.id
        const originalProject = await prisma.project.findUniqueOrThrow({
          where: { id: booking.project.id },
          select: { updatedAt: true },
        })
        const plan: ProjectWorkPlan = {
          phases: [
            {
              id: "nex004-planning",
              title: "Planning",
              tasks: [
                {
                  id: "nex004-scope-task",
                  title: "Confirm scope",
                  role: "Project lead",
                  status: "NOT_STARTED",
                },
              ],
            },
          ],
        }
        const projectPath = `/${workspaceId}/projects/${booking.project.id}`
        const savePlan = await request(`${projectPath}/plan`, head.id, "PUT", {
          plan,
          expectedUpdatedAt: originalProject.updatedAt.toISOString(),
        })
        assert.equal(savePlan.status, 200, await savePlan.clone().text())

        type WorkspacePlanResponse = {
          workstreams: { id: string; plan: ProjectWorkPlan | null }[]
        }
        function planFromResponse(response: WorkspacePlanResponse) {
          const workstream = response.workstreams.find(
            ({ id }) => id === booking.project.id,
          )
          assert.ok(workstream?.plan)
          return workstream.plan
        }
        async function readProjectPlan(actorId: string) {
          const response = await request(`/${workspaceId}`, actorId)
          assert.equal(response.status, 200, await response.clone().text())
          return planFromResponse(
            (await response.json()) as WorkspacePlanResponse,
          )
        }
        async function persistedProjectPlan(projectId: string) {
          return (
            await prisma.project.findUniqueOrThrow({
              where: { id: projectId },
              select: { workPlan: true },
            })
          ).workPlan
        }

        assert.deepEqual(
          planFromResponse((await savePlan.json()) as WorkspacePlanResponse),
          plan,
        )
        assert.deepEqual(await readProjectPlan(head.id), plan)
        assert.deepEqual(await persistedProjectPlan(booking.project.id), plan)

        const staffEmployee = await prisma.employee.findUniqueOrThrow({
          where: { userId: staff.id },
        })
        await prisma.projectStaff.create({
          data: {
            projectId: booking.project.id,
            employeeId: staffEmployee.id,
            approvedById: head.id,
          },
        })

        const addTask = await request(
          `${projectPath}/tasks`,
          staff.id,
          "POST",
          {
            phaseId: "nex004-planning",
            title: "  Prepare assets  ",
            role: "Designer",
          },
        )
        assert.equal(addTask.status, 200, await addTask.clone().text())
        const addedPlan = planFromResponse(
          (await addTask.json()) as WorkspacePlanResponse,
        )
        const addedTask = addedPlan.phases[0]!.tasks.find(
          ({ title }) => title === "Prepare assets",
        )
        assert.ok(addedTask)
        assert.equal(addedTask.role, "Designer")
        assert.equal(addedTask.status, "NOT_STARTED")
        assert.deepEqual(await readProjectPlan(staff.id), addedPlan)
        assert.deepEqual(
          await persistedProjectPlan(booking.project.id),
          addedPlan,
        )

        const updateTask = await request(
          `${projectPath}/tasks/${addedTask.id}`,
          staff.id,
          "PATCH",
          { status: "IN_PROGRESS" },
        )
        assert.equal(updateTask.status, 200, await updateTask.clone().text())
        const updatedPlan = planFromResponse(
          (await updateTask.json()) as WorkspacePlanResponse,
        )
        const expectedUpdatedPlan: ProjectWorkPlan = {
          phases: addedPlan.phases.map((phase) => ({
            ...phase,
            tasks: phase.tasks.map((task) =>
              task.id === addedTask.id
                ? { ...task, status: "IN_PROGRESS" }
                : task,
            ),
          })),
        }
        assert.deepEqual(updatedPlan, expectedUpdatedPlan)
        assert.deepEqual(await readProjectPlan(staff.id), expectedUpdatedPlan)
        assert.deepEqual(
          await persistedProjectPlan(booking.project.id),
          expectedUpdatedPlan,
        )
        const deniedColumn = await request(
          `/${workspaceId}/columns`,
          staff.id,
          "POST",
          { name: "Review" },
        )
        assert.equal(deniedColumn.status, 403)
        const createColumn = await request(
          `/${workspaceId}/columns`,
          head.id,
          "POST",
          { name: "Review" },
        )
        assert.equal(
          createColumn.status,
          200,
          await createColumn.clone().text(),
        )
        const createdBoard = (await createColumn.json()) as {
          kanbanColumns: { id: string; name: string }[]
        }
        const column = createdBoard.kanbanColumns[0]!
        assert.equal(column.name, "Review")
        const firstColumn = await request(
          `/${workspaceId}/columns`,
          head.id,
          "POST",
          { name: "First", afterColumnId: "IN_PROGRESS" },
        )
        assert.equal(firstColumn.status, 200)
        const firstBoard = (await firstColumn.json()) as {
          kanbanColumns: { id: string; name: string }[]
        }
        assert.deepEqual(
          firstBoard.kanbanColumns.map((item) => item.name),
          ["First", "Review"],
        )
        const duplicateColumn = await request(
          `/${workspaceId}/columns`,
          head.id,
          "POST",
          { name: " review " },
        )
        assert.equal(duplicateColumn.status, 409)
        const removedFirst = await request(
          `/${workspaceId}/columns/${firstBoard.kanbanColumns[0]!.id}`,
          head.id,
          "DELETE",
        )
        assert.equal(removedFirst.status, 200)
        const foreignColumn = await prisma.workspaceKanbanColumn.create({
          data: { workspaceKey: "group:foreign", name: "Other", position: 0 },
        })
        const foreignMove = await request(
          `${projectPath}/tasks/${addedTask.id}`,
          staff.id,
          "PATCH",
          { status: "IN_PROGRESS", columnId: foreignColumn.id },
        )
        assert.equal(foreignMove.status, 404)
        const foreignRename = await request(
          `/${workspaceId}/columns/${foreignColumn.id}`,
          head.id,
          "PATCH",
          { name: "Wrong" },
        )
        assert.equal(foreignRename.status, 404)
        const moved = await request(
          `${projectPath}/tasks/${addedTask.id}`,
          staff.id,
          "PATCH",
          { status: "IN_PROGRESS", columnId: column.id },
        )
        assert.equal(moved.status, 200, await moved.clone().text())
        const reloadedBoard = (await (
          await request(`/${workspaceId}`, head.id)
        ).json()) as {
          kanbanAssignments: { taskId: string; columnId: string }[]
          workstreams: { id: string; plan: ProjectWorkPlan | null }[]
        }
        assert.ok(
          reloadedBoard.kanbanAssignments.some(
            (item) =>
              item.taskId === addedTask.id && item.columnId === column.id,
          ),
        )
        assert.equal(
          planFromResponse(reloadedBoard).phases[0]!.tasks.find(
            (task) => task.id === addedTask.id,
          )!.status,
          "IN_PROGRESS",
        )
        const latestProject = await prisma.project.findUniqueOrThrow({
          where: { id: booking.project.id },
        })
        const retained = await request(`${projectPath}/plan`, head.id, "PUT", {
          plan: expectedUpdatedPlan,
          expectedUpdatedAt: latestProject.updatedAt.toISOString(),
        })
        assert.equal(retained.status, 200, await retained.clone().text())
        assert.equal(
          await prisma.workspaceKanbanAssignment.count({
            where: { taskId: addedTask.id },
          }),
          1,
        )
        const renamedColumn = await request(
          `/${workspaceId}/columns/${column.id}`,
          head.id,
          "PATCH",
          { name: "Reviewing" },
        )
        assert.equal(renamedColumn.status, 200)
        const deletedColumn = await request(
          `/${workspaceId}/columns/${column.id}`,
          head.id,
          "DELETE",
        )
        assert.equal(deletedColumn.status, 200)
        assert.equal(
          await prisma.workspaceKanbanAssignment.count({
            where: { taskId: addedTask.id },
          }),
          0,
        )
        assert.deepEqual(await readProjectPlan(head.id), expectedUpdatedPlan)

        const staleSave = await request(`${projectPath}/plan`, head.id, "PUT", {
          plan: addedPlan,
          expectedUpdatedAt: originalProject.updatedAt.toISOString(),
        })
        assert.equal(staleSave.status, 409)
        assert.deepEqual(
          await persistedProjectPlan(booking.project.id),
          expectedUpdatedPlan,
        )
        for (const status of ["COMPLETED", "CANCELLED"] as const) {
          await prisma.project.update({
            where: { id: booking.project.id },
            data: { status },
          })
          const terminalUpdate = await request(
            `${projectPath}/tasks/${addedTask.id}`,
            staff.id,
            "PATCH",
            { status: "DONE" },
          )
          assert.equal(terminalUpdate.status, 409)
          assert.deepEqual(
            await persistedProjectPlan(booking.project.id),
            expectedUpdatedPlan,
          )
        }
        await prisma.project.update({
          where: { id: booking.project.id },
          data: { status: "PLANNED" },
        })

        const planningLogs = await prisma.projectManagementLog.findMany({
          where: { projectId: booking.project.id, source: "planning" },
        })
        assert.deepEqual(planningLogs.map(({ event }) => event).sort(), [
          "PLAN_UPDATED",
          "TASK_ADDED",
          "TASK_STATUS_CHANGED",
        ])
        assert.deepEqual(
          planningLogs.find(({ event }) => event === "TASK_STATUS_CHANGED")
            ?.changes,
          [{ field: "Status", before: "Not started", after: "In progress" }],
        )

        const unchangedPlan = await persistedProjectPlan(booking.project.id)
        const invalidTask = await request(
          `${projectPath}/tasks`,
          staff.id,
          "POST",
          { phaseId: "nex004-planning", title: "x" },
        )
        assert.equal(invalidTask.status, 400)
        assert.deepEqual(
          await persistedProjectPlan(booking.project.id),
          unchangedPlan,
        )
        assert.deepEqual(await readProjectPlan(staff.id), expectedUpdatedPlan)

        const invalidStatus = await request(
          `${projectPath}/tasks/${addedTask.id}`,
          staff.id,
          "PATCH",
          { status: "BLOCKED" },
        )
        assert.equal(invalidStatus.status, 400)
        assert.deepEqual(
          await persistedProjectPlan(booking.project.id),
          unchangedPlan,
        )
        assert.deepEqual(await readProjectPlan(staff.id), expectedUpdatedPlan)

        const secondPlanBeforeOutOfScopeRequest = await persistedProjectPlan(
          second.project.id,
        )
        const outOfScope = await request(
          `/${workspaceId}/projects/${second.project.id}/tasks`,
          staff.id,
          "POST",
          { phaseId: "nex003-phase-1", title: "Unassigned project task" },
        )
        assert.equal(outOfScope.status, 404)
        assert.deepEqual(
          await persistedProjectPlan(second.project.id),
          secondPlanBeforeOutOfScopeRequest,
        )

        const concurrent = await Promise.all([
          request(`${projectPath}/tasks/nex004-scope-task`, staff.id, "PATCH", {
            status: "DONE",
          }),
          request(`${projectPath}/tasks/${addedTask.id}`, staff.id, "PATCH", {
            status: "DONE",
          }),
        ])
        assert.deepEqual(
          concurrent.map((response) => response.status),
          [200, 200],
        )
        const finalPlan = await readProjectPlan(staff.id)
        assert.ok(
          finalPlan.phases[0]!.tasks.every((task) => task.status === "DONE"),
        )
      },
    )

    await t.test(
      "[NEX-005] deliverable uploads, review, rejection, and sharing enforce access and persist transitions",
      async () => {
        const booking = await createBooking("deliverable", true)
        const createWorkspace = await request(
          "/",
          head.id,
          "POST",
          createPayload(
            [booking.request.id],
            "SEPARATE",
            "NEX-005 Deliverable Workspace",
          ),
        )
        assert.equal(createWorkspace.status, 201)
        const createdWorkspace = (await createWorkspace.json()) as {
          workspaces: { id: string }[]
        }
        const workspaceId = createdWorkspace.workspaces[0]!.id
        const staffEmployee = await prisma.employee.findUniqueOrThrow({
          where: { userId: staff.id },
        })
        const outsider = await prisma.user.create({
          data: {
            id: "nex003-outsider",
            email: "nex003-outsider@example.com",
            fullName: "NEX-005 Unassigned Staff",
            passwordHash: "test-only-hash",
            role: "STAFF",
            departmentId: department.id,
          },
        })
        await prisma.employee.create({
          data: {
            employeeId: "NEX005-OUTSIDER",
            fullName: outsider.fullName!,
            userId: outsider.id,
            departmentId: department.id,
          },
        })
        sessions.set(outsider.id, (await issueSession(outsider)).token)
        await prisma.projectStaff.create({
          data: {
            projectId: booking.project.id,
            employeeId: staffEmployee.id,
            approvedById: head.id,
          },
        })
        await prisma.requestWorkflow.update({
          where: { requestId: booking.request.id },
          data: { state: "ACTIVE_PROJECT" },
        })
        await prisma.project.update({
          where: { id: booking.project.id },
          data: { status: "IN_PROGRESS" },
        })
        const deliverable = await prisma.projectMilestone.create({
          data: { projectId: booking.project.id, title: "Brand guide" },
        })
        const path = `/${workspaceId}/projects/${booking.project.id}/deliverables/${deliverable.id}`
        const upload = (fileName: string, content: string) => ({
          uploadId: randomUUID(),
          name: fileName,
          mimeType: "text/plain",
          content: Buffer.from(content).toString("base64"),
        })
        const milestone = () =>
          prisma.projectMilestone.findUniqueOrThrow({
            where: { id: deliverable.id },
            include: { workflowFile: true },
          })

        const headUpload = await request(
          `${path}/attachment`,
          head.id,
          "POST",
          upload("head.txt", "head cannot submit"),
        )
        assert.equal(headUpload.status, 403)
        assert.equal((await milestone()).deliveryStatus, "NOT_SUBMITTED")
        assert.equal(await prisma.workflowFile.count(), 0)
        assert.equal(
          (
            await request(path, head.id, "PATCH", {
              description: "PRIVATE-DELIVERABLE-DESCRIPTION",
            })
          ).status,
          200,
        )

        const outsiderUpload = await request(
          `${path}/attachment`,
          outsider.id,
          "POST",
          upload("outsider.txt", "Unassigned staff cannot submit"),
        )
        assert.equal(outsiderUpload.status, 404)
        assert.equal((await milestone()).deliveryStatus, "NOT_SUBMITTED")
        assert.equal(await prisma.workflowFile.count(), 0)

        const firstPayload = upload("draft.txt", "Draft one")
        const firstUpload = await request(
          `${path}/attachment`,
          staff.id,
          "POST",
          firstPayload,
        )
        assert.equal(firstUpload.status, 201, await firstUpload.clone().text())
        const firstSaved = await milestone()
        assert.equal(
          (await request(`${path}/attachment`, staff.id, "POST", firstPayload))
            .status,
          201,
        )
        assert.equal(firstSaved.deliveryStatus, "IN_REVIEW")
        assert.equal(firstSaved.workflowFile?.clientVisible, false)
        assert.equal(
          Buffer.from(firstSaved.workflowFile!.data).toString(),
          "Draft one",
        )

        const headRemove = await request(
          `${path}/attachment`,
          head.id,
          "DELETE",
        )
        assert.equal(headRemove.status, 403)
        assert.equal(
          (await milestone()).workflowFileId,
          firstSaved.workflowFileId,
        )

        const outsiderRemove = await request(
          `${path}/attachment`,
          outsider.id,
          "DELETE",
        )
        assert.equal(outsiderRemove.status, 404)
        assert.equal(
          (await milestone()).workflowFileId,
          firstSaved.workflowFileId,
        )

        const removed = await request(`${path}/attachment`, staff.id, "DELETE")
        assert.equal(removed.status, 200, await removed.clone().text())
        const afterRemove = await milestone()
        assert.equal(afterRemove.deliveryStatus, "NOT_SUBMITTED")
        assert.equal(afterRemove.workflowFileId, null)
        const withdrawn = await prisma.projectDeliverableSubmission.findUnique({
          where: { workflowFileId: firstSaved.workflowFileId! },
          select: {
            status: true,
            workflowFile: { select: { clientVisible: true } },
          },
        })
        assert.deepEqual(withdrawn, {
          status: "WITHDRAWN",
          workflowFile: { clientVisible: false },
        })

        const repeatedRemove = await request(
          `${path}/attachment`,
          staff.id,
          "DELETE",
        )
        assert.equal(repeatedRemove.status, 409)
        assert.equal((await milestone()).deliveryStatus, "NOT_SUBMITTED")

        const secondUpload = await request(
          `${path}/attachment`,
          staff.id,
          "POST",
          upload("draft.txt", "Draft two"),
        )
        assert.equal(
          secondUpload.status,
          201,
          await secondUpload.clone().text(),
        )
        const inReview = await milestone()
        assert.equal(inReview.deliveryStatus, "IN_REVIEW")
        assert.equal(inReview.workflowFile?.clientVisible, false)

        for (const reason of ["", "ok", "x".repeat(2001)]) {
          const invalidReject = await request(
            `${path}/reject`,
            head.id,
            "POST",
            {
              reason,
            },
          )
          assert.equal(invalidReject.status, 400)
          const unchanged = await milestone()
          assert.equal(unchanged.deliveryStatus, "IN_REVIEW")
          assert.equal(unchanged.rejectionReason, null)
        }
        const staffReject = await request(`${path}/reject`, staff.id, "POST", {
          reason: "Please revise the layout",
        })
        assert.equal(staffReject.status, 403)
        assert.equal((await milestone()).deliveryStatus, "IN_REVIEW")

        const prematureSend = await request(`${path}/send`, head.id, "POST")
        assert.equal(prematureSend.status, 403)
        assert.equal((await milestone()).deliveryStatus, "IN_REVIEW")
        assert.equal((await milestone()).workflowFile?.clientVisible, false)

        const rejected = await request(`${path}/reject`, head.id, "POST", {
          reason: "  Please revise the layout.  ",
        })
        assert.equal(rejected.status, 200, await rejected.clone().text())
        const rejectedMilestone = await milestone()
        assert.equal(rejectedMilestone.deliveryStatus, "REJECTED")
        assert.equal(
          rejectedMilestone.rejectionReason,
          "Please revise the layout.",
        )
        assert.equal(rejectedMilestone.reviewedById, head.id)
        assert.equal(rejectedMilestone.workflowFile?.clientVisible, false)

        const retry = await request(
          `${path}/attachment`,
          staff.id,
          "POST",
          upload("draft-v2.txt", "Revised draft"),
        )
        assert.equal(retry.status, 201, await retry.clone().text())
        const resubmitted = await milestone()
        assert.equal(resubmitted.deliveryStatus, "IN_REVIEW")
        assert.equal(resubmitted.rejectionReason, null)
        assert.equal(resubmitted.workflowFile?.name, "draft-v2.txt")
        assert.equal(resubmitted.workflowFile?.clientVisible, false)

        const staffApprove = await request(`${path}/approve`, staff.id, "POST")
        assert.equal(staffApprove.status, 403)
        assert.equal((await milestone()).deliveryStatus, "IN_REVIEW")

        const approved = await request(`${path}/approve`, head.id, "POST")
        assert.equal(approved.status, 200, await approved.clone().text())
        const approvedMilestone = await milestone()
        assert.equal(approvedMilestone.deliveryStatus, "APPROVED")
        assert.equal(approvedMilestone.workflowFile?.clientVisible, false)

        const headSend = await request(`${path}/send`, head.id, "POST")
        assert.equal(headSend.status, 403)
        assert.equal((await milestone()).deliveryStatus, "APPROVED")

        const lockedRemove = await request(
          `${path}/attachment`,
          staff.id,
          "DELETE",
        )
        assert.equal(lockedRemove.status, 409)
        assert.equal((await milestone()).deliveryStatus, "APPROVED")

        const sent = await request(`${path}/send`, staff.id, "POST")
        assert.equal(sent.status, 200, await sent.clone().text())
        const sentMilestone = await milestone()
        assert.equal(sentMilestone.deliveryStatus, "SENT_TO_CLIENT")
        assert.equal(sentMilestone.workflowFile?.clientVisible, true)
        assert.ok(sentMilestone.sentToClientAt)
        assert.equal(sentMilestone.sentToClientById, staff.id)

        const editSent = await request(path, head.id, "PATCH", {
          title: "Changed after sharing",
        })
        assert.equal(editSent.status, 409)
        assert.equal((await milestone()).title, "Brand guide")
        assert.equal((await milestone()).deliveryStatus, "SENT_TO_CLIENT")
        const audit = await prisma.projectManagementLog.findMany({
          where: { targetId: deliverable.id },
        })
        assert.deepEqual(
          audit.map(({ event }) => event).sort(),
          [
            "ATTACHMENT_ADDED",
            "ATTACHMENT_ADDED",
            "ATTACHMENT_REMOVED",
            "ATTACHMENT_REPLACED",
            "DELIVERABLE_APPROVED",
            "DELIVERABLE_REJECTED",
            "DELIVERABLE_SHARED",
            "DELIVERABLE_UPDATED",
          ].sort(),
        )
        assert.doesNotMatch(
          JSON.stringify(audit),
          /draft\.txt|Draft one|PRIVATE-DELIVERABLE-DESCRIPTION|sha256/i,
        )
      },
    )

    // Phase 6 client APIs reuse this disposable PGlite database and loopback server.
    const apiOrigin = base.replace(/\/api\/project-workspace$/, "/api")
    async function api(
      path: string,
      actorId?: string,
      method = "GET",
      body?: unknown,
    ) {
      return fetch(`${apiOrigin}${path}`, {
        method,
        headers: {
          ...(actorId
            ? { authorization: `Bearer ${sessions.get(actorId)}` }
            : {}),
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    }
    async function actor(
      key: string,
      role: "USER" | "STAFF" | "ADMIN" | "SUPERADMIN",
    ) {
      const user = await prisma.user.create({
        data: {
          id: `nex-final-${key}`,
          email: `nex-final-${key}@example.com`,
          fullName: `NEX ${key}`,
          passwordHash: "test-only-hash",
          role,
        },
      })
      sessions.set(user.id, (await issueSession(user)).token)
      return user
    }
    sessions.set(client.id, (await issueSession(client)).token)
    const otherClient = await actor("other-client", "USER")
    const admin = await actor("admin", "ADMIN")
    const superadmin = await actor("superadmin", "SUPERADMIN")
    async function activeBooking(key: string) {
      const booking = await createBooking(key, true)
      await prisma.project.update({
        where: { id: booking.project.id },
        data: {
          status: "IN_PROGRESS",
          startDate: new Date("2026-11-10T08:00:00Z"),
        },
      })
      await prisma.requestWorkflow.update({
        where: { requestId: booking.request.id },
        data: { state: "ACTIVE_PROJECT" },
      })
      return booking
    }

    await t.test(
      "[NEX-013] client project ownership, brief and head-reviewed requests persist without unauthorized writes",
      async () => {
        const booking = await activeBooking("nex013")
        const id = booking.project.id
        const path = `/projects/${id}`
        const foreign = await prisma.project.create({
          data: {
            clientId: otherClient.id,
            name: "Other client's project",
            status: "IN_PROGRESS",
          },
        })
        assert.equal((await api("/projects")).status, 401)
        for (const user of [head, staff, admin, superadmin])
          assert.equal((await api("/projects", user.id)).status, 403)
        const list = await api("/projects", client.id)
        assert.equal(list.status, 200)
        const summaries = (await list.json()) as { id: string }[]
        assert.ok(summaries.some((item) => item.id === id))
        assert.ok(!summaries.some((item) => item.id === foreign.id))
        assert.equal((await api(path, otherClient.id)).status, 404)
        assert.equal((await api(path, staff.id)).status, 404)
        assert.equal((await api(path, head.id)).status, 200)
        const before = await prisma.project.findUniqueOrThrow({ where: { id } })
        assert.equal(
          (
            await api(`${path}/brief`, otherClient.id, "PATCH", {
              name: "Unauthorized",
              description: "Changed",
            })
          ).status,
          404,
        )
        for (const name of ["x", "x".repeat(161)])
          assert.equal(
            (
              await api(`${path}/brief`, client.id, "PATCH", {
                name,
                description: "",
              })
            ).status,
            400,
          )
        assert.equal(
          (
            await api(`${path}/brief`, client.id, "PATCH", {
              name: "Valid name",
              description: "x".repeat(6001),
            })
          ).status,
          400,
        )
        assert.equal(
          (await prisma.project.findUniqueOrThrow({ where: { id } })).name,
          before.name,
        )
        // The longest allowed brief in a script that takes 3 bytes a letter.
        assert.equal(
          (
            await api(`${path}/brief`, client.id, "PATCH", {
              name: "Valid name",
              description: "ก".repeat(6000),
            })
          ).status,
          200,
        )
        assert.equal(
          (
            await api(`${path}/brief`, client.id, "PATCH", {
              name: "  Client brief  ",
              description: "  Agreed goals  ",
            })
          ).status,
          200,
        )
        const reread = await api(path, client.id)
        assert.equal(reread.status, 200)
        const view = (await reread.json()) as {
          name: string
          description: string
          milestones: unknown[]
        }
        assert.equal(view.name, "Client brief")
        assert.equal(view.description, "Agreed goals")
        assert.deepEqual(view.milestones, [])
        assert.equal(
          (await prisma.project.findUniqueOrThrow({ where: { id } }))
            .description,
          "Agreed goals",
        )
        const changes = `${path}/change-requests`
        for (const details of ["short", "x".repeat(4001)])
          assert.equal(
            (await api(changes, client.id, "POST", { details })).status,
            400,
          )
        assert.equal(
          (
            await api(changes, otherClient.id, "POST", {
              details: "Change the layout please",
            })
          ).status,
          404,
        )
        assert.equal(
          await prisma.projectChangeRequest.count({ where: { projectId: id } }),
          0,
        )
        assert.equal(
          (
            await api(changes, client.id, "POST", {
              details: "  Change the layout please  ",
            })
          ).status,
          201,
        )
        const change = await prisma.projectChangeRequest.findFirstOrThrow({
          where: { projectId: id, kind: "CHANGE" },
        })
        assert.equal(change.details, "Change the layout please")
        assert.equal(
          (
            await api(changes, client.id, "POST", {
              details: "Another pending change",
            })
          ).status,
          409,
        )
        const review = `${changes}/${change.id}`
        for (const user of [client, staff, admin, superadmin])
          assert.equal(
            (await api(review, user.id, "PATCH", { decision: "ACCEPTED" }))
              .status,
            403,
          )
        assert.equal(
          (
            await api(review, head.id, "PATCH", {
              decision: "NOT_APPROVED",
              responseNote: "",
            })
          ).status,
          400,
        )
        assert.equal(
          (
            await prisma.projectChangeRequest.findUniqueOrThrow({
              where: { id: change.id },
            })
          ).status,
          "PENDING",
        )
        assert.equal(
          (await api(review, head.id, "PATCH", { decision: "ACCEPTED" }))
            .status,
          200,
        )
        assert.equal(
          (
            await prisma.projectChangeRequest.findUniqueOrThrow({
              where: { id: change.id },
            })
          ).reviewedById,
          head.id,
        )
        assert.equal(
          (await api(review, head.id, "PATCH", { decision: "ACCEPTED" }))
            .status,
          409,
        )
        const cancellations = `${path}/cancellation-requests`
        assert.equal(
          (
            await api(cancellations, otherClient.id, "POST", {
              details: "Another client cannot cancel this",
            })
          ).status,
          404,
        )
        for (const details of ["short", "x".repeat(2001)])
          assert.equal(
            (await api(cancellations, client.id, "POST", { details })).status,
            400,
          )
        assert.equal(
          (
            await api(cancellations, client.id, "POST", {
              details: "We need to cancel this project",
            })
          ).status,
          201,
        )
        let cancellation = await prisma.projectChangeRequest.findFirstOrThrow({
          where: { projectId: id, kind: "CANCELLATION" },
        })
        assert.equal(
          (
            await api(cancellations, client.id, "POST", {
              details: "Duplicate cancellation request",
            })
          ).status,
          409,
        )
        assert.equal(
          (
            await api(`${path}/brief`, client.id, "PATCH", {
              name: "Paused change",
              description: "",
            })
          ).status,
          409,
        )
        assert.equal(
          (
            await api(changes, client.id, "POST", {
              details: "Blocked while cancellation pending",
            })
          ).status,
          409,
        )
        const cancellationPath = `${cancellations}/${cancellation.id}`
        assert.equal(
          (
            await api(cancellationPath, staff.id, "PATCH", {
              decision: "ACCEPTED",
            })
          ).status,
          403,
        )
        assert.equal(
          (
            await api(cancellationPath, head.id, "PATCH", {
              decision: "NOT_APPROVED",
              responseNote: "ok",
            })
          ).status,
          400,
        )
        assert.equal(
          (await prisma.project.findUniqueOrThrow({ where: { id } })).status,
          "IN_PROGRESS",
        )
        assert.equal(
          (
            await api(cancellationPath, head.id, "PATCH", {
              decision: "NOT_APPROVED",
              responseNote: "Continue as agreed",
            })
          ).status,
          200,
        )
        assert.equal(
          (
            await prisma.projectChangeRequest.findUniqueOrThrow({
              where: { id: cancellation.id },
            })
          ).responseNote,
          "Continue as agreed",
        )
        assert.equal(
          (
            await api(changes, client.id, "POST", {
              details: "A new pending change request",
            })
          ).status,
          201,
        )
        assert.equal(
          (
            await api(cancellations, client.id, "POST", {
              details: "Cancel after the final decision",
            })
          ).status,
          201,
        )
        cancellation = await prisma.projectChangeRequest.findFirstOrThrow({
          where: { projectId: id, kind: "CANCELLATION", status: "PENDING" },
        })
        assert.equal(
          (
            await api(`${cancellations}/${cancellation.id}`, head.id, "PATCH", {
              decision: "ACCEPTED",
            })
          ).status,
          200,
        )
        assert.equal(
          (await prisma.project.findUniqueOrThrow({ where: { id } })).status,
          "CANCELLED",
        )
        assert.equal(
          (
            await prisma.serviceRequest.findUniqueOrThrow({
              where: { id: booking.request.id },
            })
          ).status,
          "CANCELLED",
        )
        assert.equal(
          (
            await prisma.requestWorkflow.findUniqueOrThrow({
              where: { requestId: booking.request.id },
            })
          ).state,
          "CANCELLED",
        )
        assert.deepEqual(
          (
            await prisma.serviceOperationLog.findMany({
              where: {
                event: "REQUEST_CANCELLED",
                requestId: booking.request.id,
              },
              select: { actorId: true },
            })
          ).map(({ actorId }) => actorId),
          [head.id],
        )
        assert.equal(
          await prisma.projectChangeRequest.count({
            where: { projectId: id, status: "PENDING" },
          }),
          0,
        )
        assert.equal(
          (
            await api(changes, client.id, "POST", {
              details: "Cannot change an ended project",
            })
          ).status,
          409,
        )
        const finalView = (await (await api(path, client.id)).json()) as {
          status: string
          changeRequests: { status: string }[]
        }
        assert.equal(finalView.status, "CANCELLED")
        const decisions = await prisma.projectManagementLog.findMany({
          where: { projectId: id, event: { contains: "_REQUEST_" } },
        })
        assert.deepEqual(
          new Set(decisions.map(({ event }) => event)),
          new Set([
            "CHANGE_REQUEST_SUBMITTED",
            "CHANGE_REQUEST_REVIEWED",
            "CANCELLATION_REQUEST_SUBMITTED",
            "CANCELLATION_REQUEST_REVIEWED",
          ]),
        )
        const cancellationReview = decisions.find(
          ({ targetId, event }) =>
            targetId === cancellation.id &&
            event === "CANCELLATION_REQUEST_REVIEWED",
        )
        assert.deepEqual(cancellationReview?.changes, [
          { field: "Status", before: "Pending", after: "Accepted" },
          {
            field: "Project status",
            before: "In progress",
            after: "Cancelled",
          },
          { field: "Pending changes declined", before: 0, after: 1 },
        ])
        assert.ok(
          finalView.changeRequests.every((item) => item.status !== "PENDING"),
        )
      },
    )

    await t.test(
      "[NEX-014] client review decisions and file bytes enforce ownership, sharing and version persistence",
      async () => {
        const booking = await activeBooking("nex014")
        const path = `/projects/${booking.project.id}`
        const staffEmployee = await prisma.employee.findFirstOrThrow({
          where: { userId: staff.id },
        })
        await prisma.projectStaff.create({
          data: {
            projectId: booking.project.id,
            employeeId: staffEmployee.id,
            approvedById: head.id,
          },
        })
        async function delivery(key: string, visible: boolean) {
          const file = await prisma.workflowFile.create({
            data: {
              requestId: booking.request.id,
              uploaderId: staff.id,
              uploadId: randomUUID(),
              name: `${key}.txt`,
              mimeType: "text/plain",
              size: 12,
              sha256: "a".repeat(64),
              clientVisible: visible,
              data: Buffer.from("private data"),
            },
          })
          return prisma.projectMilestone.create({
            data: {
              projectId: booking.project.id,
              title: key,
              workflowFileId: file.id,
              deliveryStatus: visible ? "SENT_TO_CLIENT" : "IN_REVIEW",
              sentToClientAt: visible ? new Date() : null,
            },
          })
        }
        const shared = await delivery("Approval delivery", true)
        const revision = await delivery("Revision delivery", true)
        const internal = await delivery("Internal delivery", false)
        const view = (await (await api(path, client.id)).json()) as {
          deliverables: { id: string }[]
        }
        assert.deepEqual(
          view.deliverables.map((item) => item.id).sort(),
          [shared.id, revision.id].sort(),
        )
        const filePath = `${path}/deliverables/${shared.id}/file`
        assert.equal((await api(filePath)).status, 401)
        for (const user of [otherClient, staff, admin, head])
          assert.equal((await api(filePath, user.id)).status, 404)
        assert.equal(
          (await api(`${path}/deliverables/${internal.id}/file`, client.id))
            .status,
          404,
        )
        const content = await api(filePath, client.id)
        assert.equal(content.status, 200)
        assert.equal(
          content.headers.get("content-type"),
          "text/plain; charset=utf-8",
        )
        assert.equal(content.headers.get("x-content-type-options"), "nosniff")
        assert.equal(await content.text(), "private data")
        const review = `${path}/deliverables/${shared.id}/review`
        for (const body of [
          { decision: "INVALID" },
          { decision: "REVISION_REQUESTED", note: "ok" },
          { decision: "APPROVED", note: "x".repeat(2001) },
        ])
          assert.equal((await api(review, client.id, "POST", body)).status, 400)
        for (const user of [otherClient, head, staff, admin])
          assert.equal(
            (await api(review, user.id, "POST", { decision: "APPROVED" }))
              .status,
            404,
          )
        assert.equal(
          (
            await api(
              `${path}/deliverables/${internal.id}/review`,
              client.id,
              "POST",
              { decision: "APPROVED" },
            )
          ).status,
          404,
        )
        assert.equal(
          await prisma.projectDeliverableClientReview.count({
            where: { milestone: { projectId: booking.project.id } },
          }),
          0,
        )
        assert.equal(
          (await api(review, client.id, "POST", { decision: "APPROVED" }))
            .status,
          200,
        )
        assert.equal(
          (
            await api(review, client.id, "POST", {
              decision: "REVISION_REQUESTED",
              note: "Duplicate decision",
            })
          ).status,
          409,
        )
        assert.equal(
          (
            await api(
              `${path}/deliverables/${revision.id}/review`,
              client.id,
              "POST",
              { decision: "REVISION_REQUESTED", note: "  Improve contrast  " },
            )
          ).status,
          200,
        )
        const saved = await prisma.projectDeliverableClientReview.findMany({
          where: { milestone: { projectId: booking.project.id } },
        })
        assert.equal(saved.length, 2)
        assert.equal(
          saved.find((item) => item.milestoneId === shared.id)?.status,
          "APPROVED",
        )
        assert.equal(
          saved.find((item) => item.milestoneId === revision.id)?.note,
          "Improve contrast",
        )
        assert.ok(
          saved.every(
            (item) => item.clientId === client.id && item.workflowFileId,
          ),
        )
        const reread = (await (await api(path, client.id)).json()) as {
          deliverables: { id: string; clientReviews: { status: string }[] }[]
        }
        assert.equal(
          reread.deliverables.find((item) => item.id === revision.id)
            ?.clientReviews[0]?.status,
          "REVISION_REQUESTED",
        )
        const staffWorkspace = await api(
          `/project-workspace/${booking.project.id}`,
          staff.id,
        )
        assert.equal(staffWorkspace.status, 200)
        const { workstreams } = (await staffWorkspace.json()) as {
          workstreams: {
            milestones: {
              id: string
              clientReview: { status: string; note: string | null } | null
            }[]
          }[]
        }
        const milestones = workstreams.flatMap((stream) => stream.milestones)
        const clientReview = (id: string) =>
          milestones.find((milestone) => milestone.id === id)?.clientReview
        assert.equal(clientReview(shared.id)?.status, "APPROVED")
        assert.equal(clientReview(revision.id)?.status, "REVISION_REQUESTED")
        assert.equal(clientReview(revision.id)?.note, "Improve contrast")
        assert.equal(clientReview(internal.id), null)
        await prisma.project.update({
          where: { id: booking.project.id },
          data: { status: "CANCELLED" },
        })
        assert.equal(
          (await api(review, client.id, "POST", { decision: "APPROVED" }))
            .status,
          409,
        )
        assert.equal(
          await prisma.projectDeliverableClientReview.count({
            where: { milestone: { projectId: booking.project.id } },
          }),
          2,
        )
        const clientReviews = await prisma.projectManagementLog.findMany({
          where: {
            projectId: booking.project.id,
            event: "DELIVERABLE_CLIENT_REVIEWED",
          },
        })
        assert.equal(clientReviews.length, 2)
        assert.ok(clientReviews.every(({ actorId }) => actorId === client.id))
        assert.doesNotMatch(JSON.stringify(clientReviews), /Improve contrast/)
      },
    )

    await t.test(
      "[NEX-015] head assigns and replaces project lead with persisted and immediate calendar scope changes",
      async () => {
        const booking = await createBooking("nex015", true)
        const createdResponse = await request(
          "/",
          head.id,
          "POST",
          createPayload([booking.request.id], "SEPARATE", "NEX-015 workspace"),
        )
        assert.equal(createdResponse.status, 201)
        const created = (await createdResponse.json()) as {
          workspaces: { id: string }[]
        }
        const workspaceId = created.workspaces[0]!.id
        const colleague = await actor("colleague", "STAFF")
        await prisma.user.update({
          where: { id: colleague.id },
          data: { departmentId: department.id },
        })
        const colleagueEmployee = await prisma.employee.create({
          data: {
            employeeId: "NEX015-COLLEAGUE",
            fullName: "Colleague",
            userId: colleague.id,
            departmentId: department.id,
          },
        })
        const staffEmployee = await prisma.employee.findUniqueOrThrow({
          where: { userId: staff.id },
        })
        await prisma.projectStaff.createMany({
          data: [staffEmployee, colleagueEmployee].map((employee) => ({
            projectId: booking.project.id,
            employeeId: employee.id,
            approvedById: head.id,
          })),
        })
        await prisma.project.update({
          where: { id: booking.project.id },
          data: {
            status: "IN_PROGRESS",
            startDate: new Date(),
            workPlan: {
              phases: [
                {
                  id: "phase",
                  title: "Delivery",
                  tasks: [
                    {
                      id: "team-deadline",
                      title: "Team deadline NEX015",
                      role: "Staff",
                      status: "NOT_STARTED",
                      employeeId: colleagueEmployee.id,
                      dueDate: "2030-02-03",
                    },
                  ],
                },
              ],
            },
          },
        })
        const leadPath = `/project-workspace/${workspaceId}/projects/${booking.project.id}/team-lead`
        const leadIds = async () =>
          (
            await prisma.projectStaff.findMany({
              where: { projectId: booking.project.id, isTeamLead: true },
            })
          ).map((item) => item.employeeId)
        assert.equal(
          (await api("/projects/calendar?scope=team", staff.id)).status,
          403,
        )
        assert.equal(
          (
            await api(leadPath, staff.id, "PUT", {
              employeeId: staffEmployee.id,
            })
          ).status,
          403,
        )
        for (const user of [client, admin, superadmin])
          assert.equal(
            (
              await api(leadPath, user.id, "PUT", {
                employeeId: staffEmployee.id,
              })
            ).status,
            403,
          )
        assert.deepEqual(await leadIds(), [])
        assert.equal(
          (
            await api(leadPath, head.id, "PUT", {
              employeeId: staffEmployee.id,
            })
          ).status,
          200,
        )
        assert.deepEqual(await leadIds(), [staffEmployee.id])
        const calendar = await api("/projects/calendar?scope=team", staff.id)
        assert.equal(calendar.status, 200)
        const events = (await calendar.json()) as {
          canViewTeam: boolean
          events: { title: string }[]
        }
        assert.equal(events.canViewTeam, true)
        assert.ok(
          events.events.some((item) => item.title === "Team deadline NEX015"),
        )
        for (const employeeId of ["unknown-employee", "", null]) {
          const failed = await api(leadPath, head.id, "PUT", { employeeId })
          assert.equal(failed.status, employeeId ? 409 : 400)
          assert.deepEqual(await leadIds(), [staffEmployee.id])
        }
        const foreignDepartment = await prisma.department.create({
          data: { name: "NEX015 other department" },
        })
        const foreignStaff = await actor("foreign-staff", "STAFF")
        const foreignEmployee = await prisma.employee.create({
          data: {
            employeeId: "NEX015-FOREIGN",
            fullName: "Other department",
            userId: foreignStaff.id,
            departmentId: foreignDepartment.id,
          },
        })
        await prisma.projectStaff.create({
          data: {
            projectId: booking.project.id,
            employeeId: foreignEmployee.id,
            approvedById: head.id,
          },
        })
        assert.equal(
          (
            await api(leadPath, head.id, "PUT", {
              employeeId: foreignEmployee.id,
            })
          ).status,
          409,
        )
        assert.deepEqual(await leadIds(), [staffEmployee.id])
        assert.equal(
          (
            await api(
              leadPath.replace(booking.project.id, "other-project"),
              head.id,
              "PUT",
              { employeeId: colleagueEmployee.id },
            )
          ).status,
          409,
        )
        assert.deepEqual(await leadIds(), [staffEmployee.id])
        assert.equal(
          (
            await api(leadPath, head.id, "PUT", {
              employeeId: colleagueEmployee.id,
            })
          ).status,
          200,
        )
        assert.deepEqual(await leadIds(), [colleagueEmployee.id])
        assert.equal(
          (await api("/projects/calendar?scope=team", staff.id)).status,
          403,
        )
        assert.equal(
          (await api("/projects/calendar?scope=team", colleague.id)).status,
          200,
        )
        const detail = await request(`/${workspaceId}`, head.id)
        assert.equal(detail.status, 200)
        assert.ok((await detail.text()).includes(colleagueEmployee.id))
      },
    )

    await t.test(
      "[NEX-016] billing and proof bytes remain client scoped and hide private proof metadata",
      async () => {
        const owned = await activeBooking("nex016-owned")
        const hidden = await activeBooking("nex016-hidden")
        const foreign = await activeBooking("nex016-foreign")
        await prisma.serviceRequest.update({
          where: { id: foreign.request.id },
          data: { clientId: otherClient.id },
        })
        async function payment(requestId: string, visible: boolean) {
          const file = await prisma.workflowFile.create({
            data: {
              requestId,
              uploaderId: client.id,
              uploadId: randomUUID(),
              name: "proof.txt",
              mimeType: "text/plain",
              size: 13,
              data: Buffer.from("payment proof"),
              sha256: "b".repeat(64),
              clientVisible: visible,
            },
          })
          const row = await prisma.workflowPayment.create({
            data: {
              requestId,
              amount: 150,
              currency: "PHP",
              status: "SUBMITTED",
              proofFileId: file.id,
              reference: "TEST-ONLY",
            },
          })
          return { file, row }
        }
        const ownedPayment = await payment(owned.request.id, true)
        const hiddenPayment = await payment(hidden.request.id, false)
        const foreignPayment = await payment(foreign.request.id, true)
        const before = await prisma.workflowPayment.findMany({
          where: {
            id: {
              in: [
                ownedPayment.row.id,
                hiddenPayment.row.id,
                foreignPayment.row.id,
              ],
            },
          },
        })
        assert.equal((await api("/request-workflows/billing")).status, 401)
        for (const user of [head, staff, admin, superadmin])
          assert.equal(
            (await api("/request-workflows/billing", user.id)).status,
            403,
          )
        const response = await api("/request-workflows/billing", client.id)
        assert.equal(response.status, 200)
        const records = (await response.json()) as {
          id: string
          amount: string
          proofFile: { id: string } | null
        }[]
        assert.ok(!records.some((item) => item.id === foreignPayment.row.id))
        assert.equal(
          records.find((item) => item.id === ownedPayment.row.id)?.amount,
          "150.00",
        )
        assert.equal(
          records.find((item) => item.id === ownedPayment.row.id)?.proofFile
            ?.id,
          ownedPayment.file.id,
        )
        assert.equal(
          records.find((item) => item.id === hiddenPayment.row.id)?.proofFile,
          null,
        )
        const proof = `/request-workflows/${owned.request.id}/files/${ownedPayment.file.id}`
        const bytes = await api(proof, client.id)
        assert.equal(bytes.status, 200)
        assert.equal(await bytes.text(), "payment proof")
        assert.equal((await api(proof, otherClient.id)).status, 404)
        assert.equal(
          (
            await api(
              `/request-workflows/${hidden.request.id}/files/${hiddenPayment.file.id}`,
              client.id,
            )
          ).status,
          404,
        )
        const otherResponse = await api(
          "/request-workflows/billing",
          otherClient.id,
        )
        assert.equal(otherResponse.status, 200)
        const otherRows = (await otherResponse.json()) as { id: string }[]
        assert.deepEqual(
          otherRows.map((item) => item.id),
          [foreignPayment.row.id],
        )
        assert.deepEqual(
          await prisma.workflowPayment.findMany({
            where: { id: { in: before.map((item) => item.id) } },
          }),
          before,
        )
      },
    )
  },
)
