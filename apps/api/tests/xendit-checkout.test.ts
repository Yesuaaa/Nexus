import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"
import { randomUUID } from "node:crypto"
import { manilaCalendarDay } from "../src/shared/calendar-date.js"
import { billingOverview } from "../src/features/billing/billing-overview.js"
import { billingDashboard } from "../src/features/billing/billing-dashboard.js"
import { billingCashPlanning } from "../src/features/billing/billing-cash-planning.js"
import { billingProjectFinancial } from "../src/features/billing/billing-project-financial.js"
import {
  listClientInvoices,
  readIssuedInvoice,
} from "../src/features/billing/client-invoices.js"
import { listCollections } from "../src/features/billing/billing-collections.js"
import { listClientBillingPayments } from "../src/features/request-workflow/workflow.billing.js"
import {
  allocateCommencement,
  eligibleCommencement,
} from "../src/features/billing/billing-writes.js"
import { createWorkflowContext } from "./request-workflow/context.js"

test("live checkout gates acceptance, records a real capture and rejects sandbox URLs", async (t) => {
  const {
    prisma,
    service,
    request,
    head,
    client,
    admin,
    base,
    quote,
    accept,
    act,
    send,
    read,
    path,
    origin,
  } = await createWorkflowContext(t)
  const liveConfig = {
    NODE_ENV: "production",
    WORKFLOW_LOCAL_PAYMENT_SIMULATOR: "true",
    WORKFLOW_SHOWCASE_PAYMENT_SIMULATOR: "false",
    WORKFLOW_XENDIT_LIVE_ENABLED: "false",
    XENDIT_LIVE_SECRET_KEY: "xnd_production_fixture",
    XENDIT_LIVE_WEBHOOK_TOKEN: "live-fixture-token",
    XENDIT_LIVE_PUBLIC_API_ORIGIN: "https://billing-api.example",
    WEB_ORIGIN: "https://portal.example",
  }
  const prior = Object.keys(liveConfig).map(
    (name) => [name, process.env[name]] as const,
  )
  Object.assign(process.env, liveConfig)
  t.after(() => {
    for (const [name, value] of prior) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  })

  await prisma.service.update({
    where: { id: service.id },
    data: {
      requiresPayment: true,
      requiresConsultation: false,
      requiresQuotationApproval: false,
      clientRequirements: [],
    },
  })
  assert.equal((await accept()).status, 200)
  const invalidQuote = await send(
    head,
    { ...quote(), currency: "USD" },
    (await read(head)).version,
  )
  assert.equal(invalidQuote.status, 400)
  for (const paymentDue of ["19.99", "700000.01"]) {
    const result = await send(
      head,
      {
        ...quote(),
        lineItems: [
          { description: "Service", unitPrice: "800000.00", quantity: 1 },
        ],
        paymentDue,
      },
      (await read(head)).version,
    )
    assert.equal(result.status, 400)
    assert.match(await result.text(), /PHP 20.00 and PHP 700,000.00/)
  }
  const proposal = await act(head, quote())
  const decision = {
    type: "RESPOND_QUOTATION",
    quotationId: proposal.quotations[0]!.id,
    decision: "ACCEPT",
  }
  assert.equal((await send(client, decision, proposal.version)).status, 409)
  assert.equal((await read()).state, "CLIENT_APPROVAL")
  assert.equal(
    await prisma.workflowPayment.count({ where: { requestId: request.id } }),
    0,
  )
  process.env.WORKFLOW_XENDIT_LIVE_ENABLED = "true"
  const accepted = await act(client, decision)
  assert.equal(accepted.state, "AGREEMENT_PAYMENT_PENDING")
  assert.equal(accepted.checkoutMode, "xendit-live")
  assert.equal(
    (await send(client, { type: "COMPLETE_SANDBOX_PAYMENT" }, accepted.version))
      .status,
    410,
  )

  let sandboxUrl = true
  let completed = false
  let reference: string | undefined
  let refundAmount = 5000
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
      assert.equal(
        new Headers(init?.headers).get("Authorization"),
        `Basic ${Buffer.from(`${liveConfig.XENDIT_LIVE_SECRET_KEY}:`).toString("base64")}`,
      )
      if (input.includes("/v3/refunds/"))
        return Response.json({
          refund_id: input.split("/").at(-1),
          payment_id: "py-live-fixture",
          currency: "PHP",
          amount: refundAmount,
          status: "SUCCEEDED",
          updated: new Date().toISOString(),
        })
      if (input.endsWith("/v3/payments/py-live-fixture"))
        return Response.json({
          payment_id: "py-live-fixture",
          country: "PH",
          currency: "PHP",
          status: "SUCCEEDED",
          capture_method: "AUTOMATIC",
          request_amount: 15000,
          captures: [{ capture_amount: 15000 }],
        })
      if (init?.method === "POST") {
        const body = JSON.parse(String(init.body))
        reference = body.reference_id
        assert.equal(
          body.success_return_url,
          `https://billing-api.example/api/webhooks/xendit/return/${request.id}/success`,
        )
      }
      return Response.json({
        payment_session_id: "ps-live-fixture",
        reference_id: reference,
        payment_link_url: sandboxUrl
          ? "https://checkout-staging.xendit.co/sessions/live"
          : "https://checkout.xendit.co/sessions/live",
        country: "PH",
        currency: "PHP",
        amount: 15000,
        session_type: "PAY",
        mode: "PAYMENT_LINK",
        status: completed ? "COMPLETED" : "ACTIVE",
        payment_id: completed ? "py-live-fixture" : null,
      })
    },
  )

  const checkout = () =>
    fetch(`${path()}/xendit/checkout`, {
      method: "POST",
      headers: client.headers,
    })
  const date = manilaCalendarDay().toISOString().slice(0, 10)
  const billing = (route: string, payload: object) =>
    fetch(`${base}/billing${route}`, {
      method: "POST",
      headers: { ...admin.headers, "content-type": "application/json" },
      body: JSON.stringify(payload),
    })
  const draft = await billing("/invoices", {
    requestId: request.id,
    projectId: (
      await prisma.project.findUniqueOrThrow({
        where: { requestId: request.id },
      })
    ).id,
    description: "Full contract amount",
    items: [
      {
        description: "Full contract amount",
        quantity: 1,
        unitPrice: "30000.00",
      },
    ],
    issueDate: date,
    dueDate: date,
  })
  assert.equal(draft.status, 201, await draft.clone().text())
  const { invoice } = (await draft.json()) as {
    invoice: { id: string; version: number }
  }
  const invoiceRoute = `/invoices/${invoice.id}`
  assert.equal(
    (await billing(`${invoiceRoute}/issue`, { version: invoice.version }))
      .status,
    200,
  )
  const collect = (amount: string) =>
    billing(`${invoiceRoute}/payments`, {
      amount,
      paidAt: date,
      idempotencyKey: randomUUID(),
    })
  assert.equal((await collect("30000.00")).status, 409)
  const legacy = await prisma.invoicePayment.create({
    data: {
      invoiceId: invoice.id,
      amount: "30000.00",
      paidAt: new Date(date),
      createdById: admin.id,
      idempotencyKey: randomUUID(),
    },
  })
  assert.equal((await checkout()).status, 409)
  await prisma.invoicePayment.delete({ where: { id: legacy.id } })
  assert.equal((await checkout()).status, 502)
  sandboxUrl = false
  const opened = await checkout()
  assert.equal(opened.status, 200, await opened.clone().text())
  assert.deepEqual(await opened.json(), {
    status: "checkout",
    checkoutUrl: "https://checkout.xendit.co/sessions/live",
  })
  const draftProject = await prisma.project.findUniqueOrThrow({
    where: { requestId: request.id },
  })
  const cancelDraft = () =>
    fetch(`${base}/project-workspace/${draftProject.id}/cancel`, {
      method: "POST",
      headers: head.headers,
    })
  const blocked = await cancelDraft()
  assert.equal(blocked.status, 409)
  assert.deepEqual(await blocked.json(), {
    error:
      "This booking has a checkout in progress or a completed payment and cannot be cancelled.",
  })
  assert.equal((await read()).state, "AGREEMENT_PAYMENT_PENDING")
  assert.equal((await collect("30000.00")).status, 409)
  completed = true
  assert.equal((await cancelDraft()).status, 409)
  const event = (token: string) =>
    fetch(`${origin}/api/webhooks/xendit`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-callback-token": token,
      },
      body: JSON.stringify({
        event: "payment_session.completed",
        data: { payment_session_id: "ps-live-fixture" },
      }),
    })
  assert.equal((await event("fixture-webhook-token")).status, 401)
  const confirmed = await event(liveConfig.XENDIT_LIVE_WEBHOOK_TOKEN)
  assert.equal(confirmed.status, 200, await confirmed.clone().text())
  assert.equal((await read()).state, "READY_FOR_ACTIVATION")
  const payment = await prisma.workflowPayment.findUniqueOrThrow({
    where: { requestId: request.id },
  })
  assert.equal(payment.isTest, false)
  assert.equal(payment.reference, "py-live-fixture")
  const unallocatedOverview = await billingOverview()
  assert.equal(unallocatedOverview.totals.collected, "15000.00")
  assert.equal(unallocatedOverview.totals.outstanding, "15000.00")
  const unallocatedAcknowledgment = await fetch(
    `${base}/billing/payments/${payment.id}/evidence/acknowledgment`,
    { headers: admin.headers },
  )
  assert.equal(unallocatedAcknowledgment.status, 200)
  assert.match(await unallocatedAcknowledgment.text(), /PAYMENT ACKNOWLEDGMENT/)
  assert.equal((await cancelDraft()).status, 409)
  assert.equal(
    (await prisma.project.findUniqueOrThrow({ where: { id: draftProject.id } }))
      .status,
    "PLANNED",
  )
  assert.equal((await collect("30000.00")).status, 409)
  assert.equal((await eligibleCommencement(invoice.id))?.amount, "15000.00")
  await allocateCommencement(invoice.id, admin.id, payment.id)
  await assert.rejects(allocateCommencement(invoice.id, admin.id, payment.id))
  assert.equal((await billingOverview()).totals.collected, "15000.00")
  assert.equal((await billingOverview()).totals.outstanding, "15000.00")
  const clientAck = await fetch(
    `${base}/request-workflows/billing/invoices/${invoice.id}/payment-acknowledgment`,
    { headers: client.headers },
  )
  assert.equal(clientAck.status, 200)
  assert.match(await clientAck.text(), /15,000\.00/)

  const refund = (id: string, token = liveConfig.XENDIT_LIVE_WEBHOOK_TOKEN) =>
    fetch(`${origin}/api/webhooks/xendit`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-callback-token": token,
      },
      body: JSON.stringify({
        event: "refund.succeeded",
        data: { refund_id: id, payment_id: "py-live-fixture" },
      }),
    })
  assert.equal((await refund("rfd-partial", "wrong-token")).status, 401)
  assert.equal((await refund("rfd-partial")).status, 200)
  assert.equal((await refund("rfd-partial")).status, 200)
  assert.equal((await read()).state, "AGREEMENT_PAYMENT_PENDING")
  assert.equal((await billingOverview()).totals.collected, "10000.00")
  assert.equal((await billingOverview()).totals.outstanding, "20000.00")
  const revenueReport = await billingDashboard("revenue", date, date, {})
  assert.deepEqual(
    revenueReport.metrics.slice(0, 2).map((metric) => metric.value),
    ["30000.00", "10000.00"],
  )
  const collectionsReport = await billingDashboard(
    "collections",
    date,
    date,
    {},
  )
  assert.equal(collectionsReport.metrics[0]?.value, "10000.00")
  const receivablesReport = await billingDashboard(
    "receivables",
    date,
    date,
    {},
  )
  assert.equal(receivablesReport.metrics[0]?.value, "20000.00")
  const financialProject = await billingProjectFinancial({
    from: date,
    to: date,
    clientId: "",
    search: "",
    sortBy: "project",
    sortOrder: "asc",
  })
  assert.equal(financialProject.coverage.attributedRevenue, "30000.00")
  const planning = await billingCashPlanning({
    from: date,
    to: date,
    search: "",
    type: "",
    direction: "",
    status: "",
    sortBy: "expectedDate",
    sortOrder: "asc",
  })
  assert.equal(
    planning.rows.find((row) => row.id === invoice.id)?.cells[5],
    "20000.00",
  )
  const repeatPlanning = await billingCashPlanning({
    from: date,
    to: date,
    search: "",
    type: "",
    direction: "",
    status: "",
    sortBy: "expectedDate",
    sortOrder: "asc",
  })
  assert.deepEqual(repeatPlanning.metrics, planning.metrics)
  const clientInvoices = await listClientInvoices(client.id)
  assert.equal(
    clientInvoices.find((row) => row.id === invoice.id)?.outstanding,
    "20000.00",
  )
  const clientDetail = await readIssuedInvoice(invoice.id, client.id)
  assert.equal(clientDetail.outstanding, "20000.00")
  const clientPayments = await listClientBillingPayments(client.id)
  assert.equal(
    clientPayments.find((row) => row.id === payment.id)?.refundedAmount,
    "5000.00",
  )
  const collectionList = await listCollections(
    1,
    "",
    "COMMENCEMENT",
    "",
    "",
    payment.id,
  )
  assert.equal(collectionList.rows[0]?.amount, "15000.00")
  assert.equal(collectionList.rows[0]?.refundedAmount, "5000.00")
  const invoiceList = await fetch(`${base}/billing/invoices?id=${invoice.id}`, {
    headers: admin.headers,
  })
  assert.equal(
    ((await invoiceList.json()) as { rows: { outstanding: string }[] }).rows[0]
      ?.outstanding,
    "20000.00",
  )
  const refundedAck = await fetch(
    `${base}/billing/invoices/${invoice.id}/payment-evidence/acknowledgment`,
    { headers: admin.headers },
  )
  assert.equal(refundedAck.status, 200)
  const refundedPdf = await refundedAck.text()
  assert.match(refundedPdf, /Original received amount: PHP 15,000\.00/)
  assert.match(refundedPdf, /Total refunded: PHP 5,000\.00/)
  const cancel = { type: "CANCEL", note: "Service no longer needed" }
  assert.equal((await send(client, cancel, (await read()).version)).status, 409)
  refundAmount = 10000
  assert.equal((await refund("rfd-remainder")).status, 200)
  assert.equal((await billingOverview()).totals.collected, "0.00")
  assert.equal((await checkout()).status, 409)
  assert.equal((await act(client, cancel)).state, "CANCELLED")
  const currentInvoice = await prisma.invoice.findUniqueOrThrow({
    where: { id: invoice.id },
  })
  assert.equal(
    (
      await billing(`${invoiceRoute}/cancel`, {
        version: currentInvoice.version,
      })
    ).status,
    200,
  )
  const overview = await billingOverview()
  assert.equal(overview.totals.collected, "0.00")
  assert.equal(
    overview.activity.filter((entry) => entry.type === "Refund").length,
    2,
  )
})

test("Xendit test checkout verifies the captured deposit once and keeps it out of invoice allocation", (t) =>
  verifyTestCheckout(t, false))

test("production demo bookings use Xendit test checkout alongside live checkout", (t) =>
  verifyTestCheckout(t, true))

async function verifyTestCheckout(t: TestContext, productionDemo: boolean) {
  const {
    prisma,
    client,
    otherClient,
    anotherRequest,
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
    NODE_ENV: productionDemo ? "production" : "test",
    WORKFLOW_LOCAL_PAYMENT_SIMULATOR: "true",
    WORKFLOW_SHOWCASE_PAYMENT_SIMULATOR: "false",
    WORKFLOW_XENDIT_TEST_ENABLED: "true",
    WORKFLOW_XENDIT_DEMO_CLIENT_IDS: productionDemo ? client.id : "",
    WORKFLOW_XENDIT_LIVE_ENABLED: productionDemo ? "true" : "false",
    XENDIT_LIVE_SECRET_KEY: "xnd_production_fixture",
    XENDIT_LIVE_WEBHOOK_TOKEN: "live-fixture-token",
    XENDIT_LIVE_PUBLIC_API_ORIGIN: "https://billing-api.example",
    XENDIT_TEST_SECRET_KEY: "xnd_development_fixture",
    XENDIT_TEST_WEBHOOK_TOKEN: "fixture-webhook-token",
    XENDIT_TEST_PUBLIC_API_ORIGIN: "https://api-tunnel.example",
    WEB_ORIGIN: productionDemo
      ? "https://portal.example"
      : "http://localhost:5173",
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
  const abandoned = await approvedBooking()
  const legacy = await approvedBooking()
  const cancel = (requestId: string, version: number, actor = client) =>
    send(
      actor,
      { type: "CANCEL", note: "The service is no longer needed." },
      version,
      undefined,
      requestId,
    )
  assert.equal(first.workflow.checkoutMode, "xendit-test")
  if (productionDemo) {
    assert.equal(
      (await read(otherClient, anotherRequest.id)).checkoutMode,
      "xendit-live",
    )
    assert.equal((await read(head, first.id)).checkoutMode, "xendit-test")
    process.env.WORKFLOW_XENDIT_DEMO_CLIENT_IDS = "*"
    assert.equal(
      (await read(otherClient, anotherRequest.id)).checkoutMode,
      "xendit-test",
    )
    process.env.WORKFLOW_XENDIT_TEST_ENABLED = "false"
    assert.equal(
      (await read(otherClient, anotherRequest.id)).checkoutMode,
      null,
    )
    process.env.WORKFLOW_XENDIT_DEMO_CLIENT_IDS = ""
    assert.equal(
      (await read(otherClient, anotherRequest.id)).checkoutMode,
      "xendit-live",
    )
    process.env.WORKFLOW_XENDIT_TEST_ENABLED = "true"
    process.env.WORKFLOW_XENDIT_DEMO_CLIENT_IDS = "*"
    process.env.WEB_ORIGIN = "http://localhost:5173"
    assert.equal((await read(client, first.id)).checkoutMode, null)
    process.env.WEB_ORIGIN = config.WEB_ORIGIN
  }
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
  assert.equal((await cancel(second.id, second.workflow.version)).status, 409)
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
        const bookingId = [
          first.id,
          second.id,
          second.id,
          abandoned.id,
          legacy.id,
        ][creations]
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
  const webhook = (
    data: Record<string, string>,
    token = config.XENDIT_TEST_WEBHOOK_TOKEN,
    route = productionDemo ? "/test" : "",
  ) =>
    fetch(`${origin}/api/webhooks/xendit${route}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-callback-token": token,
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
  assert.equal((await cancel(first.id, first.workflow.version)).status, 409)
  const returned = await fetch(
    `${origin}/api/webhooks/xendit/return/${first.id}/success`,
    { redirect: "manual" },
  )
  assert.equal(returned.status, 303)
  assert.equal(
    returned.headers.get("Location"),
    `${config.WEB_ORIGIN}/messages?scope=service&request=${first.id}&xendit=success`,
  )
  assert.deepEqual(await (await post(first.id, "check")).json(), {
    verified: false,
  })
  assert.equal((await read(client, first.id)).payment?.status, "PENDING")
  assert.equal(
    (await webhook({ payment_session_id: "ps-fixture1" }, "incorrect-token"))
      .status,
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
  if (productionDemo) {
    const capture = { payment_session_id: "ps-fixture1" }
    assert.equal((await webhook(capture, undefined, "")).status, 401)
    assert.equal(
      (await webhook(capture, config.XENDIT_LIVE_WEBHOOK_TOKEN)).status,
      401,
    )
    assert.equal(
      (await webhook(capture, config.XENDIT_LIVE_WEBHOOK_TOKEN, "")).status,
      200,
    )
    assert.equal((await read(client, first.id)).payment?.status, "PENDING")
  }
  assert.equal(
    (await cancel(first.id, first.workflow.version, head)).status,
    409,
  )
  for (const response of await Promise.all([
    webhook({ id: "ps-fixture1" }),
    webhook({ payment_session_id: "ps-fixture1" }),
  ]))
    assert.equal(response.status, 200, await response.clone().text())

  const verified = await read(client, first.id)
  assert.equal(verified.state, "READY_FOR_ACTIVATION")
  assert.equal((await cancel(first.id, verified.version)).status, 409)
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

  assert.equal((await post(abandoned.id, "checkout")).status, 200)
  purchases.get("ps-fixture4")!.status = "EXPIRED"
  const cancelled = await cancel(abandoned.id, abandoned.workflow.version)
  assert.equal(cancelled.status, 200, await cancelled.clone().text())
  assert.equal((await read(client, abandoned.id)).state, "CANCELLED")
  assert.equal((await read(client, second.id)).state, "READY_FOR_ACTIVATION")

  assert.equal((await post(legacy.id, "checkout")).status, 200)
  // Simulate a capture pending confirmation on a booking cancelled by the old code.
  await prisma.requestWorkflow.update({
    where: { requestId: legacy.id },
    data: { state: "CANCELLED" },
  })
  await prisma.serviceRequest.update({
    where: { id: legacy.id },
    data: { status: "CANCELLED" },
  })
  purchases.get("ps-fixture5")!.status = "COMPLETED"
  purchases.get("ps-fixture5")!.capturedAmount = 15000
  assert.equal((await webhook({ id: "ps-fixture5" })).status, 200)
  const reconciled = await read(client, legacy.id)
  assert.equal(reconciled.state, "CANCELLED")
  assert.equal(reconciled.payment?.status, "VERIFIED")
}
