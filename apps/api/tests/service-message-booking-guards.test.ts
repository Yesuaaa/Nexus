import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { manilaCalendarDay } from "../src/shared/calendar-date.js"
import {
  createWorkflowContext,
  type WorkflowContext,
} from "./request-workflow/context.js"

const invoicePaymentConflict = {
  error: "This booking has an invoice payment and cannot be cancelled.",
}

async function issueBookingInvoice(
  { admin, base }: WorkflowContext,
  request: { id: string; title: string },
) {
  const billing = (path: string, data: object) =>
    fetch(`${base}/billing${path}`, {
      method: "POST",
      headers: { ...admin.headers, "content-type": "application/json" },
      body: JSON.stringify(data),
    })
  const today = manilaCalendarDay().toISOString().slice(0, 10)
  const created = await billing("/invoices", {
    requestId: request.id,
    description: request.title,
    items: [{ description: request.title, quantity: 1, unitPrice: "100.00" }],
    issueDate: today,
    dueDate: today,
  })
  assert.equal(created.status, 201, await created.clone().text())
  const { invoice } = (await created.json()) as {
    invoice: { id: string; version: number }
  }
  const issued = await billing(`/invoices/${invoice.id}/issue`, {
    version: invoice.version,
  })
  assert.equal(issued.status, 200, await issued.clone().text())
  return {
    id: invoice.id,
    pay: () =>
      billing(`/invoices/${invoice.id}/payments`, {
        amount: "25.00",
        paidAt: today,
        idempotencyKey: randomUUID(),
      }),
  }
}

test("booking cancellation and invoice payments share an eligibility boundary", async (t) => {
  const context = await createWorkflowContext(t)
  const { prisma, service, client, head, accept, act, read, send, quote } =
    context
  await prisma.service.update({
    where: { id: service.id },
    data: {
      requiresConsultation: false,
      requiresQuotationApproval: false,
      clientRequirements: [],
    },
  })
  for (const paidFirst of [true, false]) {
    const request = await prisma.serviceRequest.create({
      data: {
        clientId: client.id,
        serviceId: service.id,
        title: paidFirst ? "Partially paid invoice" : "Unpaid invoice",
      },
    })
    assert.equal((await accept(request.id)).status, 200)
    const proposed = await act(head, quote(), request.id)
    const invoice = await issueBookingInvoice(context, request)
    const command = { type: "CANCEL", note: "Scope changed" }
    if (paidFirst) {
      assert.equal((await invoice.pay()).status, 201)
      const before = await read(client, request.id)
      const rejected = await send(
        client,
        command,
        before.version,
        undefined,
        request.id,
      )
      assert.equal(rejected.status, 409)
      assert.deepEqual(await rejected.json(), invoicePaymentConflict)
      assert.equal((await read(client, request.id)).state, before.state)
      const decision = await send(
        client,
        {
          type: "RESPOND_QUOTATION",
          quotationId: proposed.quotations[0]!.id,
          decision: "DECLINE",
        },
        before.version,
        undefined,
        request.id,
      )
      assert.equal(decision.status, 409)
      const saved = await read(client, request.id)
      assert.equal(saved.state, "CLIENT_APPROVAL")
      assert.equal(saved.quotations[0]!.status, "SENT")
      assert.equal(
        await prisma.invoicePayment.count({ where: { invoiceId: invoice.id } }),
        1,
      )
    } else {
      assert.equal((await act(client, command, request.id)).state, "CANCELLED")
      const rejected = await invoice.pay()
      assert.equal(rejected.status, 409)
      assert.deepEqual(await rejected.json(), {
        error: "Closed or cancelled service requests cannot be invoiced",
        code: "REQUEST_CLOSED",
      })
      assert.equal(
        await prisma.invoicePayment.count({ where: { invoiceId: invoice.id } }),
        0,
      )
    }
  }
})

test("client cancellation and head decline preserve paid intake bookings", async (t) => {
  const context = await createWorkflowContext(t)
  const { prisma, base, client, head, service } = context
  const actions = [
    {
      path: (id: string) => `/client/service-requests/${id}/cancel`,
      actor: client,
      terminalStatus: "CANCELLED",
      event: "REQUEST_CANCELLED",
    },
    {
      path: (id: string) => `/request-inbox/${id}/decline`,
      actor: head,
      terminalStatus: "CLOSED",
      event: "REQUEST_DECLINED",
    },
  ]
  for (const { path, actor, terminalStatus, event } of actions) {
    for (const paid of [true, false]) {
      const request = await prisma.serviceRequest.create({
        data: {
          clientId: client.id,
          serviceId: service.id,
          title: "Pending booking",
        },
      })
      const invoice = await issueBookingInvoice(context, request)
      if (paid) assert.equal((await invoice.pay()).status, 201)
      const response = await fetch(`${base}${path(request.id)}`, {
        method: "POST",
        headers: actor.headers,
      })
      assert.equal(
        response.status,
        paid ? 409 : 200,
        await response.clone().text(),
      )
      if (paid) assert.deepEqual(await response.json(), invoicePaymentConflict)
      else assert.equal((await invoice.pay()).status, 409)

      const saved = await prisma.serviceRequest.findUniqueOrThrow({
        where: { id: request.id },
      })
      assert.equal(saved.status, paid ? "SUBMITTED" : terminalStatus)
      assert.equal(
        (await prisma.invoice.findUniqueOrThrow({ where: { id: invoice.id } }))
          .status,
        "ISSUED",
      )
      assert.equal(
        await prisma.invoicePayment.count({ where: { invoiceId: invoice.id } }),
        paid ? 1 : 0,
      )
      assert.equal(
        await prisma.serviceOperationLog.count({
          where: { requestId: request.id, event, outcome: "SUCCESS" },
        }),
        paid ? 0 : 1,
      )
    }
  }
})

test("workspace cancellation applies the payment guard to every planned workstream", async (t) => {
  const context = await createWorkflowContext(t)
  const { prisma, base, client, head, service, accept, act, quote } = context
  await prisma.service.update({
    where: { id: service.id },
    data: {
      requiresConsultation: false,
      requiresQuotationApproval: false,
      requiresPayment: false,
      clientRequirements: [],
    },
  })
  for (const paid of [true, false]) {
    const requestIds: string[] = []
    for (const title of ["First workstream", "Second workstream"]) {
      const request = await prisma.serviceRequest.create({
        data: { clientId: client.id, serviceId: service.id, title },
      })
      requestIds.push(request.id)
      assert.equal((await accept(request.id)).status, 200)
      const quoted = await act(head, quote(), request.id)
      const accepted = await act(
        client,
        {
          type: "RESPOND_QUOTATION",
          quotationId: quoted.quotations[0]!.id,
          decision: "ACCEPT",
        },
        request.id,
      )
      assert.equal(accepted.state, "READY_FOR_ACTIVATION")
      if (paid && requestIds.length === 2) {
        const invoice = await issueBookingInvoice(context, request)
        assert.equal((await invoice.pay()).status, 201)
      }
    }
    const created = await fetch(`${base}/project-workspace`, {
      method: "POST",
      headers: { ...head.headers, "content-type": "application/json" },
      body: JSON.stringify({
        name: "Grouped booking cancellation",
        structure: "MULTI_WORKSTREAM",
        requestIds,
        templateKeys: Object.fromEntries(
          requestIds.map((id) => [id, "website-development"]),
        ),
      }),
    })
    assert.equal(created.status, 201, await created.clone().text())
    const {
      workspaces: [workspace],
    } = (await created.json()) as {
      workspaces: { id: string }[]
    }
    const response = await fetch(
      `${base}/project-workspace/${workspace!.id}/cancel`,
      {
        method: "POST",
        headers: head.headers,
      },
    )
    assert.equal(
      response.status,
      paid ? 409 : 200,
      await response.clone().text(),
    )
    if (paid) assert.deepEqual(await response.json(), invoicePaymentConflict)

    const bookings = await prisma.serviceRequest.findMany({
      where: { id: { in: requestIds } },
      select: {
        status: true,
        workflow: { select: { state: true } },
        project: { select: { status: true } },
      },
    })
    assert.equal(bookings.length, requestIds.length)
    for (const booking of bookings) {
      assert.deepEqual(
        booking,
        paid
          ? {
              status: "UNDER_REVIEW",
              workflow: { state: "READY_FOR_ACTIVATION" },
              project: { status: "PLANNED" },
            }
          : {
              status: "CANCELLED",
              workflow: { state: "CANCELLED" },
              project: { status: "CANCELLED" },
            },
      )
    }
    assert.equal(
      await prisma.projectManagementLog.count({
        where: {
          requestId: { in: requestIds },
          event: "WORKSPACE_CANCELLED",
          outcome: "SUCCESS",
        },
      }),
      paid ? 0 : 2,
    )
    assert.equal(
      await prisma.serviceOperationLog.count({
        where: {
          requestId: { in: requestIds },
          event: "REQUEST_CANCELLED",
          outcome: "SUCCESS",
        },
      }),
      paid ? 0 : 2,
    )
  }
})

test("assigning a quotation approver preserves an inactive legacy payment verifier", async (t) => {
  const {
    prisma,
    request,
    head,
    admin,
    paymentAdmin,
    accept,
    act,
    read,
    send,
  } = await createWorkflowContext(t)
  assert.equal((await accept()).status, 200)
  await act(head, {
    type: "ASSIGN_APPROVERS",
    quotationApproverId: null,
    paymentVerifierId: paymentAdmin.id,
  })
  await prisma.user.update({
    where: { id: paymentAdmin.id },
    data: { isActive: false },
  })
  await act(head, { type: "ASSIGN_APPROVERS", quotationApproverId: admin.id })
  const workflow = await prisma.requestWorkflow.findUniqueOrThrow({
    where: { requestId: request.id },
  })
  assert.equal(workflow.quotationApproverId, admin.id)
  assert.equal(workflow.paymentVerifierId, paymentAdmin.id)
  const assigned = await prisma.workflowEvent.findFirstOrThrow({
    where: { requestId: request.id, type: "APPROVERS_ASSIGNED" },
    orderBy: { createdAt: "desc" },
  })
  assert.ok(!assigned.summary.includes(admin.id), assigned.summary)
  assert.ok(
    assigned.summary.includes(admin.fullName || admin.email),
    assigned.summary,
  )
  const refused = await send(
    head,
    {
      type: "ASSIGN_APPROVERS",
      quotationApproverId: admin.id,
      paymentVerifierId: paymentAdmin.id,
    },
    (await read(head)).version,
  )
  assert.equal(refused.status, 400)
})
