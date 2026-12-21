import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { manilaCalendarDay } from "../src/shared/calendar-date.js"
import {
  createWorkflowContext,
  type Actor,
} from "./request-workflow/context.js"

test("SVC linked service operations", async (t) => {
  const {
    prisma,
    base,
    admin,
    client,
    otherClient,
    head,
    department,
    act,
    employee,
    user,
    anotherRequest,
  } = await createWorkflowContext(t)
  const protectedRow = await prisma.serviceRequest.findUniqueOrThrow({
    where: { id: anotherRequest.id },
  })
  const http = async (
    actor: Actor,
    path: string,
    status: number,
    body?: object,
    method = body ? "POST" : "GET",
  ) => {
    const res = await fetch(base + path, {
      method,
      headers: { ...actor.headers, "content-type": "application/json" },
      body: JSON.stringify(body),
    })
    const text = await res.text()
    t.diagnostic(method + " " + path + " " + res.status)
    assert.equal(res.status, status, text)
    return JSON.parse(text) as unknown
  }
  const input = {
    name: "SVC Design",
    description: "One accessible page",
    departmentIds: [department.id],
    isActive: true,
    requiresPayment: false,
    requiresAgreement: false,
    packages: [
      {
        name: "Launch",
        description: "One page",
        includedFeatures: ["Design"],
        pricingModel: "FIXED",
        currency: "PHP",
        amount: 1000,
        isRecommended: false,
        isPricingPublic: true,
        isActive: true,
        displayOrder: 0,
      },
    ],
  }
  const {
    service: { id: serviceId },
  } = (await http(admin, "/services", 201, input)) as {
    service: { id: string }
  }
  const pkg = await prisma.servicePackage.findFirstOrThrow({
    where: { serviceId },
  })
  const submit = "/client/service-requests"
  const booking = () => ({
    serviceId,
    packageId: pkg.id,
    preferredSpecialistId: null,
    goals: "Launch",
    requirements: "Accessible page",
    expectedTimeline: "Two weeks",
    submissionKey: randomUUID(),
  })
  const create = async () => {
    const payload = booking()
    const data = (await http(client, submit, 201, payload)) as {
      serviceRequest: { id: string }
    }
    assert.deepEqual(await http(client, submit, 201, payload), data)
    const id = data.serviceRequest.id
    const row = await prisma.serviceRequest.findUniqueOrThrow({ where: { id } })
    assert.deepEqual(
      [
        row.serviceId,
        row.clientId,
        row.packageId,
        row.status,
        Number(row.quotedPrice),
      ],
      [serviceId, client.id, pkg.id, "SUBMITTED", 1000],
    )
    assert.equal(
      await prisma.serviceOperationLog.count({
        where: {
          requestId: id,
          event: "REQUEST_SUBMITTED",
          actorId: client.id,
        },
      }),
      1,
    )
    t.diagnostic(
      JSON.stringify({ id, serviceId, clientId: client.id, packageId: pkg.id }),
    )
    return id
  }
  await t.test(
    "SVC-L01 withdrawal and republication retain request",
    async () => {
      const id = await create()
      for (const isActive of [false, true]) {
        await http(
          admin,
          "/services/" + serviceId + "/status",
          200,
          { isActive },
          "PATCH",
        )
        const catalog = (await http(client, "/client/services", 200)) as {
          services: { id: string }[]
        }
        assert.equal(
          catalog.services.some((s) => s.id === serviceId),
          isActive,
        )
        if (!isActive) await http(client, submit, 409, booking())
        assert.equal(
          await prisma.serviceRequest.count({
            where: { id, serviceId, status: "SUBMITTED" },
          }),
          1,
        )
      }
    },
  )
  for (const decline of [true, false])
    await t.test(
      decline ? "SVC-L02 head decline" : "SVC-L03 client cancellation",
      async () => {
        const id = await create()
        const cancel = submit + "/" + id + "/cancel"
        await http(otherClient, cancel, 409, {})
        await http(
          decline ? head : client,
          decline ? "/request-inbox/" + id + "/decline" : cancel,
          200,
          {},
        )
        await http(head, "/request-inbox/" + id + "/accept", 409, {})
        assert.equal(
          await prisma.serviceRequest.count({
            where: {
              id,
              serviceId,
              clientId: client.id,
              status: decline ? "CLOSED" : "CANCELLED",
              acceptedDepartmentId: null,
            },
          }),
          1,
        )
        assert.equal(
          await prisma.serviceOperationLog.count({
            where: {
              requestId: id,
              event: decline ? "REQUEST_DECLINED" : "REQUEST_CANCELLED",
              actorId: decline ? head.id : client.id,
            },
          }),
          1,
        )
        assert.equal(
          await prisma.project.count({ where: { requestId: id } }),
          0,
        )
      },
    )
  await t.test(
    "SVC-L04 fixed booking through reassignment, settlement and completion",
    async () => {
      const id = await create()
      await http(head, "/request-inbox/" + id + "/accept", 200, {})
      const link = {
        id,
        serviceId,
        clientId: client.id,
        acceptedDepartmentId: department.id,
        acceptedById: head.id,
      }
      assert.equal(await prisma.serviceRequest.count({ where: link }), 1)
      await http(client, submit + "/" + id + "/cancel", 409, {})
      const quote = await act(head, { type: "FIXED_QUOTATION" }, id)
      const quotationId = quote.quotations[0]!.id
      await act(
        client,
        {
          type: "RESPOND_QUOTATION",
          quotationId,
          decision: "ACCEPT",
          note: "",
        },
        id,
      )
      const project = await prisma.project.findUniqueOrThrow({
        where: { requestId: id },
        include: { milestones: true },
      })
      const pid = project.id
      assert.deepEqual(
        [
          project.clientId,
          project.quotationId,
          project.status,
          project.milestones.length,
        ],
        [client.id, quotationId, "PLANNED", 1],
      )
      const replacement = await user("SvcContributor", "STAFF")
      const next = await prisma.employee.create({
        data: {
          employeeId: "SVC-02",
          fullName: "Second Contributor",
          departmentId: department.id,
          userId: replacement.id,
        },
      })
      const workload = async () =>
        (
          (await http(head, "/workload?week=2026-12-21", 200)) as {
            projects: {
              id: string
              requestId: string
              staff: { id: string; employeeId: string }[]
            }[]
          }
        ).projects.filter((p) => p.id === pid)
      for (const e of [employee, next]) {
        await act(head, { type: "STAFF_PROJECT", employeeIds: [e.id] }, id)
        if (e === employee) await act(head, { type: "ACTIVATE_PROJECT" }, id)
        const rows = await prisma.projectStaff.findMany({
          where: { projectId: pid },
        })
        assert.deepEqual(
          rows.map((x) => x.employeeId),
          [e.id],
        )
        const current = await workload()
        assert.deepEqual(
          current.map((p) => p.requestId),
          [id],
        )
        assert.deepEqual(
          current[0]!.staff.map((x) => [x.id, x.employeeId]),
          [[rows[0]!.id, e.id]],
        )
        t.diagnostic(
          JSON.stringify({
            id,
            pid,
            department: department.id,
            employee: e.id,
            assignment: rows[0]!.id,
          }),
        )
      }
      const milestone = project.milestones[0]!.id
      const workspace = "/project-workspace/" + pid
      const stream = workspace + "/projects/" + pid
      const fresh = await prisma.project.findUniqueOrThrow({
        where: { id: pid },
      })
      const plan = {
        phases: [
          {
            id: "production",
            title: "Production",
            tasks: [
              {
                id: "design",
                title: "Design",
                role: "Designer",
                status: "NOT_STARTED",
                employeeId: next.id,
              },
            ],
          },
        ],
      }
      await http(
        head,
        stream + "/plan",
        200,
        { plan, expectedUpdatedAt: fresh.updatedAt.toISOString() },
        "PUT",
      )
      assert.deepEqual(
        await http(head, workspace + "/status", 409, { action: "COMPLETE" }),
        { error: "Finish every project task before completing the workspace" },
      )
      await http(
        replacement,
        stream + "/tasks/design",
        200,
        { status: "DONE" },
        "PATCH",
      )
      await http(
        replacement,
        workspace + "/projects/" + pid + "/deliverables/" + milestone + "/send",
        200,
        {},
      )
      const complete = (status: number) =>
        http(head, workspace + "/status", status, { action: "COMPLETE" })
      assert.deepEqual(await complete(409), {
        error:
          "The service must be paid in full before completing the workspace",
      })
      assert.equal(
        await prisma.serviceRequest.count({
          where: { ...link, status: "ACTIVATED" },
        }),
        1,
      )
      const date = manilaCalendarDay().toISOString().slice(0, 10)
      const { invoice } = (await http(admin, "/billing/invoices", 201, {
        requestId: id,
        projectId: pid,
        description: "Design",
        items: [{ description: "Design", quantity: 1, unitPrice: "1000.00" }],
        issueDate: date,
        dueDate: date,
      })) as { invoice: { id: string; version: number } }
      const path = "/billing/invoices/" + invoice.id
      await http(admin, path + "/issue", 200, { version: invoice.version })
      await http(admin, path + "/payments", 201, {
        amount: "1000.00",
        paidAt: date,
        idempotencyKey: randomUUID(),
      })
      assert.equal(
        (
          await prisma.invoice.findUniqueOrThrow({
            where: { id: invoice.id },
            include: { payments: true },
          })
        ).payments.length,
        1,
      )
      assert.deepEqual(await complete(409), {
        error:
          "The client must accept every deliverable before completing the workspace",
      })
      await http(
        client,
        "/projects/" + pid + "/deliverables/" + milestone + "/review",
        200,
        { decision: "APPROVED" },
      )
      await complete(200)
      assert.equal(
        await prisma.workflowEvent.count({
          where: { requestId: id, type: "STAFFING_APPROVED" },
        }),
        2,
      )
      assert.equal(
        await prisma.serviceOperationLog.count({
          where: { requestId: id, event: "REQUEST_ACCEPTED", actorId: head.id },
        }),
        1,
      )
      assert.deepEqual(await workload(), [])
      assert.equal(
        await prisma.serviceRequest.count({
          where: { ...link, status: "CONCLUDED" },
        }),
        1,
      )
      assert.equal(
        await prisma.project.count({
          where: { id: pid, requestId: id, status: "COMPLETED" },
        }),
        1,
      )
      const report = (await http(
        head,
        "/request-inbox?view=concluded",
        200,
      )) as { serviceRequests: { id: string }[] }
      assert.deepEqual(
        report.serviceRequests.map((row) => row.id),
        [id],
      )
    },
  )
  await t.test(
    "SVC-L05 duplicate prevention and configuration rerouting",
    async () => {
      const before = await prisma.serviceOperationLog.count({
        where: { event: "SERVICE_CREATED" },
      })
      assert.deepEqual(await http(admin, "/services", 409, input), {
        error:
          "A service, pricing template, or package with this name already exists",
      })
      assert.equal(
        await prisma.serviceOperationLog.count({
          where: { event: "SERVICE_CREATED" },
        }),
        before,
      )
      assert.equal(
        await prisma.service.count({ where: { name: input.name } }),
        1,
      )
      const id = await create()
      const transfer = await user("SvcTransfer", "STAFF")
      const destination = await prisma.department.create({
        data: { name: "Second design team", headId: transfer.id },
      })
      const path = "/request-inbox/" + id
      await http(head, path, 200)
      await http(transfer, path, 404)
      const move = async (departmentId: string) =>
        http(
          admin,
          "/services/" + serviceId,
          200,
          {
            name: input.name,
            description: input.description,
            departmentIds: [departmentId],
            isActive: true,
            requiresAgreement: false,
            requiresPayment: false,
          },
          "PUT",
        )
      await move(destination.id)
      await http(head, path, 404)
      await http(transfer, path, 200)
      await http(transfer, path + "/accept", 200, {})
      await move(department.id)
      await http(transfer, path, 200)
      await http(head, path, 404)
      assert.equal(
        await prisma.serviceRequest.count({
          where: {
            id,
            clientId: client.id,
            serviceId,
            packageId: pkg.id,
            acceptedDepartmentId: destination.id,
            acceptedById: transfer.id,
            status: "UNDER_REVIEW",
          },
        }),
        1,
      )
      assert.equal(
        await prisma.serviceOperationLog.count({
          where: {
            requestId: id,
            event: "REQUEST_ACCEPTED",
            actorId: transfer.id,
          },
        }),
        1,
      )
    },
  )
  assert.deepEqual(
    await prisma.serviceRequest.findUniqueOrThrow({
      where: { id: anotherRequest.id },
    }),
    protectedRow,
  )
})
