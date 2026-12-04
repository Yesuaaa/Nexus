import assert from "node:assert/strict"
import { test } from "node:test"
import {
  allocateCommencement,
  eligibleCommencement,
} from "../src/features/billing/billing-writes.js"
import { createWorkflowContext } from "./request-workflow/context.js"

test("Xendit test checkout verifies the captured deposit once and keeps it out of invoice allocation", async (t) => {
  const {
    prisma,
    client,
    otherClient,
    head,
    department,
    accept,
    act,
    path,
    origin,
    quote,
    read,
    send,
  } = await createWorkflowContext(t)
  const config = {
    NODE_ENV: "test",
    WORKFLOW_LOCAL_PAYMENT_SIMULATOR: "true",
    WORKFLOW_XENDIT_TEST_ENABLED: "true",
    XENDIT_TEST_SECRET_KEY: "xnd_development_fixture",
    XENDIT_TEST_WEBHOOK_TOKEN: "fixture-webhook-token",
    XENDIT_TEST_PUBLIC_API_ORIGIN: "https://api-tunnel.example",
    WEB_ORIGIN: "http://localhost:5173",
  }
  for (const [name, value] of Object.entries(config)) {
    const prior = process.env[name]
    process.env[name] = value
    t.after(() => {
      if (prior === undefined) delete process.env[name]
      else process.env[name] = prior
    })
  }

  const service = await prisma.service.create({
    data: {
      name: "Xendit test service",
      description: "A booking with a deposit",
      requiresPayment: true,
      requiresConsultation: false,
      requiresQuotationApproval: false,
      departments: { connect: { id: department.id } },
    },
  })
  async function approvedBooking() {
    const { id } = await prisma.serviceRequest.create({
      data: {
        serviceId: service.id,
        clientId: client.id,
        title: "Xendit test booking",
      },
    })
    assert.equal((await accept(id)).status, 200)
    const proposed = await act(head, quote(), id)
    return act(
      client,
      {
        type: "RESPOND_QUOTATION",
        quotationId: proposed.quotations[0].id,
        decision: "ACCEPT",
        note: "",
      },
      id,
    ).then((workflow) => ({ id, workflow }))
  }
  const first = await approvedBooking()
  const second = await approvedBooking()
  assert.equal(first.workflow.checkoutMode, "xendit-test")
  for (const [actor, command] of [
    [
      client,
      { type: "SUBMIT_PAYMENT", fileId: "legacy-file", reference: "legacy" },
    ],
    [head, { type: "VERIFY_PAYMENT", approve: true, note: "" }],
    [client, { type: "COMPLETE_SANDBOX_PAYMENT" }],
  ] as const) {
    const response = await send(
      actor,
      command,
      first.workflow.version,
      undefined,
      first.id,
    )
    assert.equal(response.status, 410)
  }
  await prisma.workflowPayment.update({
    where: { requestId: second.id },
    data: { status: "SUBMITTED", reference: "historical-proof" },
  })
  const hostedUrl = (id: string) =>
    `https://checkout-staging.xendit.co/sessions/${id}`
  const purchases = new Map<
    string,
    { reference: string; capturedAmount?: number; status: string }
  >()
  let creations = 0
  const fetchHttp = globalThis.fetch
  t.mock.method(
    globalThis,
    "fetch",
    async (input: Parameters<typeof fetchHttp>[0], init?: RequestInit) => {
      if (
        typeof input !== "string" ||
        !input.startsWith("https://api.xendit.co/")
      )
        return fetchHttp(input, init)
      const url = new URL(input)
      const headers = new Headers(init?.headers)
      assert.equal(
        headers.get("Authorization"),
        `Basic ${Buffer.from(`${config.XENDIT_TEST_SECRET_KEY}:`).toString("base64")}`,
      )
      let sessionId = url.pathname.split("/").at(-1)!
      if (init?.method === "POST") {
        assert.equal(url.pathname, "/sessions")
        const request = JSON.parse(String(init.body))
        assert.equal(request.country, "PH")
        assert.equal(request.currency, "PHP")
        assert.equal(request.amount, 15000)
        assert.equal(request.session_type, "PAY")
        assert.equal(request.mode, "PAYMENT_LINK")
        assert.equal(request.capture_method, "AUTOMATIC")
        assert.deepEqual(request.allowed_payment_channels, ["CARDS"])
        const bookingId = creations === 0 ? first.id : second.id
        assert.equal(
          request.success_return_url,
          `https://api-tunnel.example/api/webhooks/xendit/return/${bookingId}/success`,
        )
        assert.equal(
          request.cancel_return_url,
          `https://api-tunnel.example/api/webhooks/xendit/return/${bookingId}/cancelled`,
        )
        sessionId = `ps-fixture${++creations}`
        purchases.set(sessionId, {
          status: "ACTIVE",
          reference: request.reference_id,
        })
      }
      if (url.pathname.startsWith("/v3/payments/")) {
        const paidSession = purchases.get(sessionId.slice("py-".length))
        assert.ok(paidSession)
        return Response.json({
          payment_id: sessionId,
          currency: "PHP",
          country: "PH",
          capture_method: "AUTOMATIC",
          request_amount: 15000,
          status:
            paidSession.capturedAmount === undefined
              ? "AUTHORIZED"
              : "SUCCEEDED",
          captures:
            paidSession.capturedAmount === undefined
              ? []
              : [{ capture_amount: paidSession.capturedAmount }],
        })
      }
      const purchase = purchases.get(sessionId)
      assert.ok(purchase)
      return Response.json({
        payment_session_id: sessionId,
        payment_link_url: hostedUrl(sessionId),
        session_type: "PAY",
        mode: "PAYMENT_LINK",
        reference_id: purchase.reference,
        status: purchase.status,
        amount: 15000,
        country: "PH",
        currency: "PHP",
        payment_id: purchase.status === "COMPLETED" ? `py-${sessionId}` : null,
      })
    },
  )
  const post = (
    requestId: string,
    action: "checkout" | "check",
    actor = client,
  ) =>
    fetch(`${path(requestId)}/xendit/${action}`, {
      method: "POST",
      headers: actor.headers,
    })
  const webhook = (data: Record<string, string>, valid = true) =>
    fetch(`${origin}/api/webhooks/xendit`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-callback-token": valid
          ? config.XENDIT_TEST_WEBHOOK_TOKEN
          : "incorrect-token",
      },
      body: JSON.stringify({
        event: "payment_session.completed",
        data,
      }),
    })
  process.env.XENDIT_TEST_SECRET_KEY = "xnd_production_fixture"
  assert.equal((await post(first.id, "checkout")).status, 403)
  process.env.XENDIT_TEST_SECRET_KEY = config.XENDIT_TEST_SECRET_KEY
  const dashboardTest = await webhook({
    id: "ps-dashboard-test-fixture",
    session_type: "SAVE",
    status: "COMPLETED",
  })
  assert.equal(dashboardTest.status, 200, await dashboardTest.clone().text())
  assert.equal((await webhook({ id: "invalid-session-id" })).status, 400)
  assert.equal((await post(first.id, "checkout", otherClient)).status, 404)
  assert.equal((await post(first.id, "checkout", head)).status, 403)
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await post(first.id, "checkout")
    assert.equal(response.status, 200, await response.clone().text())
    assert.deepEqual(await response.json(), {
      status: "checkout",
      checkoutUrl: hostedUrl("ps-fixture1"),
    })
  }
  assert.equal(creations, 1)
  const returned = await fetch(
    `${origin}/api/webhooks/xendit/return/${first.id}/success`,
    { redirect: "manual" },
  )
  assert.equal(returned.status, 303)
  assert.equal(
    returned.headers.get("Location"),
    `http://localhost:5173/messages?scope=service&request=${first.id}&xendit=success`,
  )
  assert.deepEqual(await (await post(first.id, "check")).json(), {
    verified: false,
  })
  assert.equal((await read(client, first.id)).payment?.status, "PENDING")
  assert.equal(
    (await webhook({ payment_session_id: "ps-fixture1" }, false)).status,
    401,
  )
  purchases.get("ps-fixture1")!.status = "COMPLETED"
  assert.equal(
    (await webhook({ payment_session_id: "ps-fixture1" })).status,
    503,
  )
  assert.deepEqual(await (await post(first.id, "checkout")).json(), {
    status: "confirming",
  })

  purchases.get("ps-fixture1")!.capturedAmount = 14999.99
  assert.equal(
    (await webhook({ payment_session_id: "ps-fixture1" })).status,
    409,
  )
  assert.equal(
    (await read(client, first.id)).state,
    "AGREEMENT_PAYMENT_PENDING",
  )
  purchases.get("ps-fixture1")!.capturedAmount = 15000
  for (const response of await Promise.all([
    webhook({ id: "ps-fixture1" }),
    webhook({ payment_session_id: "ps-fixture1" }),
  ]))
    assert.equal(response.status, 200, await response.clone().text())

  const verified = await read(client, first.id)
  assert.equal(verified.state, "READY_FOR_ACTIVATION")
  assert.equal(verified.version, first.workflow.version + 1)
  assert.equal(
    verified.events.filter(({ type }) => type === "PAYMENT_VERIFIED").length,
    1,
  )
  const payment = await prisma.workflowPayment.findUniqueOrThrow({
    where: { requestId: first.id },
  })
  assert.equal(payment.status, "VERIFIED")
  assert.equal(payment.isTest, true)
  assert.equal(payment.reference, "py-ps-fixture1")
  const billing = await fetch(`${origin}/api/request-workflows/billing`, {
    headers: client.headers,
  })
  assert.equal(billing.status, 200)
  const rows = (await billing.json()) as {
    requestId: string
    sandbox: boolean
  }[]
  assert.equal(
    rows.find(({ requestId }) => requestId === first.id)?.sandbox,
    true,
  )
  const invoice = await prisma.invoice.create({
    data: {
      invoiceNumber: "INV-XENDIT-TEST",
      requestId: first.id,
      clientId: client.id,
      status: "ISSUED",
      currency: "PHP",
      description: "Test invoice",
      total: "30000.00",
      issueDate: new Date(),
      dueDate: new Date(),
      createdById: head.id,
    },
  })
  assert.equal(await eligibleCommencement(invoice.id), null)
  await assert.rejects(
    allocateCommencement(invoice.id, head.id, payment.id),
    /not eligible/,
  )

  const checkout = await post(second.id, "checkout")
  assert.equal(checkout.status, 200, await checkout.clone().text())
  purchases.get("ps-fixture2")!.status = "EXPIRED"
  const replacement = await post(second.id, "checkout")
  assert.equal(replacement.status, 200, await replacement.clone().text())
  assert.deepEqual(await replacement.json(), {
    status: "checkout",
    checkoutUrl: hostedUrl("ps-fixture3"),
  })
  purchases.get("ps-fixture3")!.status = "COMPLETED"
  purchases.get("ps-fixture3")!.capturedAmount = 15000
  assert.deepEqual(await (await post(second.id, "check")).json(), {
    verified: true,
  })
  assert.equal((await read(client, second.id)).state, "READY_FOR_ACTIVATION")
})
