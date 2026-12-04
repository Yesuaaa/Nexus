import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { manilaCalendarDay } from "../src/shared/calendar-date.js"
import { createWorkflowContext } from "./request-workflow/context.js"

test("booking cancellation and invoice payments share an eligibility boundary", async (t) => {
  const {
    prisma,
    service,
    client,
    head,
    admin,
    base,
    accept,
    act,
    read,
    send,
    quote,
  } = await createWorkflowContext(t)
  await prisma.service.update({
    where: { id: service.id },
    data: {
      requiresConsultation: false,
      requiresQuotationApproval: false,
      clientRequirements: [],
    },
  })
  const billing = (path: string, data: unknown) =>
    fetch(`${base}/billing${path}`, {
      method: "POST",
      headers: { ...admin.headers, "content-type": "application/json" },
      body: JSON.stringify(data),
    })
  const today = manilaCalendarDay().toISOString().slice(0, 10)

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
    const created = await billing("/invoices", {
      idempotencyKey: randomUUID(),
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
    assert.equal(
      (
        await billing(`/invoices/${invoice.id}/issue`, {
          version: invoice.version,
        })
      ).status,
      200,
    )
    const pay = () =>
      billing(`/invoices/${invoice.id}/payments`, {
        amount: "25.00",
        paidAt: today,
        idempotencyKey: randomUUID(),
        reference: randomUUID(),
      })
    const command = { type: "CANCEL", note: "Scope changed" }
    if (paidFirst) {
      assert.equal((await pay()).status, 201)
      const before = await read(client, request.id)
      const rejected = await send(
        client,
        command,
        before.version,
        undefined,
        request.id,
      )
      assert.equal(rejected.status, 409)
      assert.deepEqual(await rejected.json(), {
        error: "This booking has an invoice payment and cannot be cancelled.",
      })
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
      const rejected = await pay()
      assert.equal(rejected.status, 409)
      assert.deepEqual(await rejected.json(), {
        error:
          "Payments cannot be recorded for closed or cancelled service requests",
      })
      assert.equal(
        await prisma.invoicePayment.count({ where: { invoiceId: invoice.id } }),
        0,
      )
    }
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
