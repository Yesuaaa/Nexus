import assert from "node:assert/strict"
import { createHash, randomUUID } from "node:crypto"
import { test, type TestContext } from "node:test"
import { billingOverview } from "../../../src/features/billing/billing-overview.js"
import { manilaCalendarDay } from "../../../src/shared/calendar-date.js"
import { createWorkflowContext } from "../../request-workflow/context.js"

async function booking(
  t: TestContext,
  currency: string,
  deposit: string | null,
  prepayment?: {
    invoiceTotal: string
    paid: string
    quoteTotal: string
    secondInvoiceTotal?: string
    secondInvoiceDueDate?: string
  },
) {
  const context = await createWorkflowContext(t)
  const {
    prisma,
    service,
    request,
    base,
    head,
    admin,
    client,
    employee,
    act,
    quote,
    accept,
  } = context
  if (deposit) {
    const config = {
      NODE_ENV: "production",
      WORKFLOW_XENDIT_LIVE_ENABLED: "true",
      WORKFLOW_XENDIT_TEST_ENABLED: "false",
      XENDIT_LIVE_SECRET_KEY: "xnd_production_fixture",
      XENDIT_LIVE_WEBHOOK_TOKEN: "credit-fixture-token",
      XENDIT_LIVE_PUBLIC_API_ORIGIN: "https://billing-api.example",
      WEB_ORIGIN: "https://portal.example",
    }
    const saved = Object.keys(config).map(
      (key) => [key, process.env[key]] as const,
    )
    Object.assign(process.env, config)
    t.after(() => {
      for (const [key, value] of saved)
        if (value === undefined) delete process.env[key]
        else process.env[key] = value
    })
  }
  await prisma.service.update({
    where: { id: service.id },
    data: {
      requiresPayment: deposit !== null,
      requiresConsultation: false,
      requiresQuotationApproval: false,
      clientRequirements: [],
    },
  })
  assert.equal((await accept()).status, 200)
  const post = (route: string, payload: object, headers = admin.headers) =>
    fetch(base + route, {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify(payload),
    })
  const date = manilaCalendarDay().toISOString().slice(0, 10)
  async function issueInvoice(
    unitPrice: string,
    projectId?: string,
    dueDate = date,
  ) {
    const draft = await post("/billing/invoices", {
      requestId: request.id,
      projectId,
      description: "Service work",
      items: [{ description: "Service work", quantity: 1, unitPrice }],
      issueDate: date,
      dueDate,
    })
    assert.equal(draft.status, 201, await draft.clone().text())
    const { invoice } = (await draft.json()) as {
      invoice: { id: string; version: number; currency: string }
    }
    assert.equal(invoice.currency, currency)
    const issued = await post(`/billing/invoices/${invoice.id}/issue`, {
      version: invoice.version,
    })
    assert.equal(issued.status, 200, await issued.clone().text())
    return invoice.id
  }
  const pay = (id: string, amount: string) =>
    post(`/billing/invoices/${id}/payments`, {
      amount,
      paidAt: date,
      idempotencyKey: randomUUID(),
    })
  const prepaidInvoice = prepayment
    ? await issueInvoice(prepayment.invoiceTotal)
    : null
  if (prepaidInvoice && prepayment) {
    const receipt = await pay(prepaidInvoice, prepayment.paid)
    assert.equal(receipt.status, 201, await receipt.clone().text())
  }
  const secondInvoice = prepayment?.secondInvoiceTotal
    ? await issueInvoice(
        prepayment.secondInvoiceTotal,
        undefined,
        prepayment.secondInvoiceDueDate,
      )
    : null
  const proposal = await act(head, {
    ...quote(),
    currency,
    paymentDue: deposit ?? "0.00",
    ...(prepayment && {
      lineItems: [
        { description: "Work", quantity: 1, unitPrice: prepayment.quoteTotal },
      ],
    }),
  })
  const accepted = await act(client, {
    type: "RESPOND_QUOTATION",
    quotationId: proposal.quotations[0]!.id,
    decision: "ACCEPT",
  })
  async function activate() {
    await act(head, { type: "STAFF_PROJECT", employeeIds: [employee.id] })
    const result = await act(head, { type: "ACTIVATE_PROJECT" })
    assert.equal(result.state, "ACTIVE_PROJECT")
    const project = await prisma.project.findUniqueOrThrow({
      where: { requestId: request.id },
    })
    // Leave a finished plan with no deliverables so the payment gate is isolated.
    await prisma.projectMilestone.deleteMany({
      where: { projectId: project.id },
    })
    await prisma.project.update({
      where: { id: project.id },
      data: {
        workPlan: {
          phases: [
            {
              id: "delivery",
              title: "Delivery",
              tasks: [
                {
                  id: "done",
                  title: "Service work",
                  role: "Staff",
                  status: "DONE",
                },
              ],
            },
          ],
        },
      },
    })
    return () =>
      post(
        `/project-workspace/${project.id}/status`,
        { action: "COMPLETE" },
        head.headers,
      )
  }
  return {
    ...context,
    post,
    issueInvoice,
    pay,
    activate,
    prepaidInvoice,
    secondInvoice,
    proposal,
    accepted,
  }
}

test("a settled lower quotation clears receivables with the original invoice and receipts intact", async (t) => {
  const { prepaidInvoice, pay, activate, base, client, admin, prisma } =
    await booking(t, "PHP", null, {
      invoiceTotal: "10000.00",
      paid: "2000.00",
      quoteTotal: "8000.00",
    })
  const invoiceId = prepaidInvoice!
  const viewInvoice = async () => {
    const response = await fetch(
      `${base}/request-workflows/billing/invoices/${invoiceId}`,
      { headers: client.headers },
    )
    assert.equal(response.status, 200)
    return (await response.json()) as {
      outstanding: string
      payableBalance: string
    }
  }
  assert.equal((await viewInvoice()).payableBalance, "6000.00")
  assert.equal((await pay(invoiceId, "6000.01")).status, 409)
  const complete = await activate()
  const unpaid = await complete()
  assert.equal(unpaid.status, 409)
  assert.match(await unpaid.text(), /paid in full/)
  const payment = await pay(invoiceId, "6000.00")
  assert.equal(payment.status, 201, await payment.clone().text())
  const current = await viewInvoice()
  assert.equal(current.outstanding, "2000.00")
  assert.equal(current.payableBalance, "0.00")
  assert.equal((await pay(invoiceId, "0.01")).status, 409)
  const completed = await complete()
  assert.equal(completed.status, 200, await completed.clone().text())
  const invoice = await prisma.invoice.findUniqueOrThrow({
    where: { id: invoiceId },
    include: { payments: true },
  })
  assert.equal(invoice.total.toFixed(2), "10000.00")
  assert.equal(invoice.payments.length, 2)
  const reported = await fetch(`${base}/billing/reports/receivables`, {
    headers: admin.headers,
  })
  assert.equal(reported.status, 200)
  assert.deepEqual(await reported.json(), { total: "0.00", rows: [] })
  const dashboard = await fetch(
    `${base}/billing/reports/receivables/dashboard`,
    { headers: admin.headers },
  )
  assert.equal(dashboard.status, 200)
  assert.equal(((await dashboard.json()) as { total: number }).total, 0)
  const exported = await fetch(`${base}/billing/reports/receivables/export`, {
    headers: admin.headers,
  })
  assert.equal(exported.status, 200)
  assert.doesNotMatch(await exported.text(), /2000\.00/)
  const overview = await billingOverview()
  assert.equal(overview.totals.invoiced, "10000.00")
  assert.equal(overview.totals.collected, "8000.00")
  assert.equal(overview.totals.outstanding, "0.00")
})

test("cancelling a booking clears the payable balance and keeps its invoice in history", async (t) => {
  const { base, request, prisma, client, admin, issueInvoice, pay, post, act } =
    await booking(t, "PHP", "5000.00")
  const invoiceId = await issueInvoice("30000.00")
  const path = `/request-workflows/billing/invoices/${invoiceId}`
  const get = (route: string, headers = client.headers) =>
    fetch(base + route, { headers })
  const prior = await get(path)
  assert.equal(prior.status, 200)
  assert.equal(
    ((await prior.json()) as { checkoutEnabled: boolean }).checkoutEnabled,
    true,
  )
  assert.equal(
    (
      await act(client, {
        type: "CANCEL",
        note: "Booking ended before service started.",
      })
    ).state,
    "CANCELLED",
  )
  assert.equal(
    (
      await prisma.serviceRequest.findUniqueOrThrow({
        where: { id: request.id },
      })
    ).status,
    "CANCELLED",
  )
  const detail = await get(path)
  assert.equal(detail.status, 200)
  const { bookingClosed, payableBalance, checkoutEnabled, total } =
    (await detail.json()) as {
      bookingClosed: boolean
      payableBalance: string
      checkoutEnabled: boolean
      total: string
    }
  assert.deepEqual(
    { bookingClosed, payableBalance, checkoutEnabled, total },
    {
      bookingClosed: true,
      payableBalance: "0.00",
      checkoutEnabled: false,
      total: "30000.00",
    },
  )
  const list = await get("/request-workflows/billing/invoices")
  assert.equal(list.status, 200)
  assert.equal(
    ((await list.json()) as { payableBalance: string }[])[0]?.payableBalance,
    "0.00",
  )
  assert.equal(
    (await post(path + "/checkout", { action: "start" }, client.headers))
      .status,
    409,
  )
  assert.equal((await pay(invoiceId, "30000.00")).status, 409)
  const plan = await get(
    "/billing/reports/cash-planning/dashboard",
    admin.headers,
  )
  assert.equal(plan.status, 200)
  assert.equal(((await plan.json()) as { total: number }).total, 0)
  const overview = await billingOverview()
  assert.equal(overview.totals.outstanding, "0.00")
})

test("prepaid invoice receipts can satisfy commencement above the card limit without another charge", async (t) => {
  const { accepted, proposal, activate, prisma, request, base, client } =
    await booking(t, "PHP", "800000.00", {
      invoiceTotal: "800000.00",
      paid: "800000.00",
      quoteTotal: "800000.00",
    })
  assert.equal(proposal.quotations[0]!.paymentDue, "800000.00")
  assert.equal(proposal.quotations[0]!.paymentRemaining, "0.00")
  assert.equal(accepted.state, "READY_FOR_ACTIVATION")
  const payment = await prisma.workflowPayment.findUniqueOrThrow({
    where: { requestId: request.id },
  })
  assert.equal(payment.amount.toFixed(2), "0.00")
  assert.equal(payment.mandatory, false)
  assert.equal(payment.verifiedAt, null)
  const checkout = await fetch(
    `${base}/request-workflows/${request.id}/xendit/checkout`,
    {
      method: "POST",
      headers: client.headers,
    },
  )
  assert.equal(checkout.status, 409)
  const complete = await activate()
  const completed = await complete()
  assert.equal(completed.status, 200, await completed.clone().text())
})

test("partially prepaid commencement reserves only the remaining deposit", async (t) => {
  const { accepted, proposal, pay, prepaidInvoice, prisma, request } =
    await booking(t, "PHP", "5000.00", {
      invoiceTotal: "10000.00",
      paid: "2000.00",
      quoteTotal: "10000.00",
    })
  assert.equal(proposal.quotations[0]!.paymentRemaining, "3000.00")
  assert.equal(accepted.state, "AGREEMENT_PAYMENT_PENDING")
  const payment = await prisma.workflowPayment.findUniqueOrThrow({
    where: { requestId: request.id },
  })
  assert.equal(payment.amount.toFixed(2), "3000.00")
  assert.equal(payment.mandatory, true)
  assert.equal((await pay(prepaidInvoice!, "5000.01")).status, 409)
  assert.equal((await pay(prepaidInvoice!, "5000.00")).status, 201)
})

test("invoice payments covering a commencement refund restore project activation", async (t) => {
  const { prisma, request, issueInvoice, pay, read, activate } = await booking(
    t,
    "PHP",
    "15000.00",
  )
  const invoice = await issueInvoice("30000.00")
  // The successful Xendit refund has reopened the commencement gate.
  await prisma.workflowPayment.update({
    where: { requestId: request.id },
    data: {
      status: "VERIFIED",
      refundedAmount: "5000.00",
      verifiedAt: new Date(),
    },
  })
  assert.equal((await pay(invoice, "4999.99")).status, 201)
  assert.equal((await read()).state, "AGREEMENT_PAYMENT_PENDING")
  assert.equal((await pay(invoice, "0.01")).status, 201)
  assert.equal((await read()).state, "READY_FOR_ACTIVATION")
  const complete = await activate()
  assert.equal((await complete()).status, 409)
  assert.equal((await read()).state, "ACTIVE_PROJECT")
})

test("Cash Planning shares the agreed balance across earlier invoices in collection date order", async (t) => {
  const tomorrow = new Date(manilaCalendarDay().getTime() + 86_400_000)
    .toISOString()
    .slice(0, 10)
  const { prepaidInvoice, secondInvoice, base, admin, activate, pay } =
    await booking(t, "PHP", null, {
      invoiceTotal: "5000.00",
      paid: "2000.00",
      quoteTotal: "8000.00",
      secondInvoiceTotal: "8000.00",
      secondInvoiceDueDate: tomorrow,
    })
  const scheduled = await fetch(
    `${base}/billing/invoices/${secondInvoice}/collection-schedule`,
    {
      method: "PATCH",
      headers: { ...admin.headers, "content-type": "application/json" },
      body: JSON.stringify({ expectedCollectionDate: tomorrow, version: 0 }),
    },
  )
  assert.equal(scheduled.status, 200, await scheduled.clone().text())
  async function forecast(query = "") {
    const response = await fetch(
      `${base}/billing/reports/cash-planning/dashboard${query}`,
      { headers: admin.headers },
    )
    assert.equal(response.status, 200, await response.clone().text())
    const { rows, metrics } = (await response.json()) as {
      rows: { id: string; cells: string[] }[]
      metrics: { label: string; value: string }[]
    }
    return {
      amounts: rows.map(({ id, cells }) => [id, cells[5]]),
      inflow: metrics.find(({ label }) => label === "Expected Inflows")?.value,
    }
  }
  assert.deepEqual(await forecast(), {
    amounts: [
      [prepaidInvoice, "3000.00"],
      [secondInvoice, "3000.00"],
    ],
    inflow: "6000.00",
  })
  assert.deepEqual(await forecast(`?from=${tomorrow}&to=${tomorrow}`), {
    amounts: [[secondInvoice, "3000.00"]],
    inflow: "3000.00",
  })
  const receivables = await fetch(
    `${base}/billing/reports/receivables?from=${tomorrow}&to=${tomorrow}`,
    { headers: admin.headers },
  )
  assert.equal(receivables.status, 200, await receivables.clone().text())
  assert.deepEqual(await receivables.json(), {
    total: "3000.00",
    rows: [{ label: "Current", total: "3000.00" }],
  })
  assert.equal((await pay(prepaidInvoice!, "3000.00")).status, 201)
  assert.equal((await pay(secondInvoice!, "3000.00")).status, 201)
  const complete = await activate()
  assert.equal((await complete()).status, 200)
  assert.deepEqual(await forecast(), { amounts: [], inflow: "0.00" })
})

test("a live invoice checkout blocks acceptance when it exceeds the quotation", async (t) => {
  const {
    prisma,
    service,
    request,
    head,
    admin,
    client,
    quote,
    accept,
    act,
    send,
  } = await createWorkflowContext(t)
  await prisma.service.update({
    where: { id: service.id },
    data: {
      requiresPayment: false,
      requiresConsultation: false,
      requiresQuotationApproval: false,
      clientRequirements: [],
    },
  })
  assert.equal((await accept()).status, 200)
  const date = manilaCalendarDay()
  const invoice = await prisma.invoice.create({
    data: {
      invoiceNumber: "PREAPPROVAL-CHECKOUT",
      requestId: request.id,
      clientId: client.id,
      createdById: admin.id,
      status: "ISSUED",
      description: "Service work",
      total: "10000.00",
      issueDate: date,
      dueDate: date,
    },
  })
  const checkout = await prisma.invoiceCheckout.create({
    data: {
      invoiceId: invoice.id,
      reference: "PREAPPROVAL-CHECKOUT",
      amount: "10000.00",
      currency: "PHP",
      isTest: false,
      status: "PENDING",
      expiresAt: new Date(Date.now() + 30 * 60_000),
    },
  })
  const proposal = await act(head, {
    ...quote(),
    lineItems: [{ description: "Work", quantity: 1, unitPrice: "8000.00" }],
    paymentDue: "0.00",
  })
  const decision = {
    type: "RESPOND_QUOTATION",
    quotationId: proposal.quotations[0]!.id,
    decision: "ACCEPT",
  }
  const refused = await send(client, decision, proposal.version)
  assert.equal(refused.status, 409)
  assert.match(await refused.text(), /exceed the agreed booking total/)
  assert.equal(
    await prisma.workflowApproval.count({ where: { requestId: request.id } }),
    0,
  )
  await prisma.invoiceCheckout.update({
    where: { id: checkout.id },
    data: { status: "EXPIRED" },
  })
  const approved = await act(client, decision)
  assert.equal(approved.state, "READY_FOR_ACTIVATION")
})

test("an issued invoice in another currency blocks quotation acceptance", async (t) => {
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
  } = await createWorkflowContext(t)
  await prisma.service.update({
    where: { id: service.id },
    data: {
      requiresPayment: false,
      requiresConsultation: false,
      requiresQuotationApproval: false,
      clientRequirements: [],
    },
  })
  assert.equal((await accept()).status, 200)

  const date = manilaCalendarDay().toISOString().slice(0, 10)
  const bill = (route: string, body: object) =>
    fetch(`${base}/billing/invoices${route}`, {
      method: "POST",
      headers: { ...admin.headers, "content-type": "application/json" },
      body: JSON.stringify(body),
    })
  const draft = await bill("", {
    requestId: request.id,
    description: "Service work",
    items: [{ description: "Work", quantity: 1, unitPrice: "10000.00" }],
    issueDate: date,
    dueDate: date,
  })
  assert.equal(draft.status, 201, await draft.clone().text())
  const { invoice } = (await draft.json()) as {
    invoice: {
      id: string
      version: number
      invoiceNumber: string
      currency: string
    }
  }
  assert.equal(invoice.currency, "PHP")
  assert.equal(
    (await bill(`/${invoice.id}/issue`, { version: invoice.version })).status,
    200,
  )
  assert.equal(
    (
      await bill(`/${invoice.id}/payments`, {
        amount: "2500.00",
        paidAt: date,
        idempotencyKey: randomUUID(),
      })
    ).status,
    201,
  )
  const proposal = await act(head, {
    ...quote(),
    currency: "USD",
    paymentDue: "0.00",
  })
  const decision = {
    type: "RESPOND_QUOTATION",
    quotationId: proposal.quotations[0]!.id,
    decision: "ACCEPT",
  }
  const refused = await send(client, decision, proposal.version)
  assert.equal(refused.status, 409)
  const { error } = (await refused.json()) as { error: string }
  assert.ok(
    error.includes(invoice.invoiceNumber) && error.includes("PHP"),
    error,
  )
  assert.equal((await read()).state, "CLIENT_APPROVAL")
  assert.equal(
    await prisma.workflowApproval.count({ where: { requestId: request.id } }),
    0,
  )
  assert.equal(
    await prisma.project.count({ where: { requestId: request.id } }),
    0,
  )
})

test("a USD booking can be settled and completed with an old PHP invoice on hold", async (t) => {
  const { issueInvoice, pay, activate, base, client, admin, prisma, request } =
    await booking(t, "USD", null)
  const complete = await activate()
  const date = manilaCalendarDay()
  // A record created before the quotation currency guard was in place.
  const legacy = await prisma.invoice.create({
    data: {
      invoiceNumber: "INV-LEGACY-PHP",
      clientId: client.id,
      requestId: request.id,
      currency: "PHP",
      total: "10000",
      status: "ISSUED",
      description: "Legacy charge",
      issueDate: date,
      dueDate: date,
      createdById: admin.id,
      payments: {
        create: {
          amount: "2500",
          paidAt: date,
          createdById: admin.id,
          idempotencyKey: randomUUID(),
        },
      },
    },
  })
  const stopped = await pay(legacy.id, "7500.00")
  assert.equal(stopped.status, 409)
  assert.match(await stopped.text(), /different currency/)
  const held = await fetch(
    `${base}/request-workflows/billing/invoices/${legacy.id}`,
    { headers: client.headers },
  )
  assert.equal(held.status, 200)
  assert.match(
    await held.text(),
    /"currencyOnHold":true.*"checkoutEnabled":false/,
  )
  const invoice = await issueInvoice("30000.00")
  assert.equal((await complete()).status, 409)
  const receipt = await pay(invoice, "30000.00")
  assert.equal(receipt.status, 201, await receipt.clone().text())
  const detail = await fetch(
    `${base}/request-workflows/billing/invoices/${invoice}`,
    { headers: client.headers },
  )
  assert.equal(detail.status, 200, await detail.clone().text())
  assert.match(await detail.text(), /"currency":"USD".*"checkoutEnabled":false/)
  assert.equal((await billingOverview()).totals.collected, "2500.00")
  const completed = await complete()
  assert.equal(completed.status, 200, await completed.clone().text())
  assert.equal(
    await prisma.invoicePayment.count({ where: { invoiceId: legacy.id } }),
    1,
  )
})

test("a prepaid fixed USD booking can issue a quotation and activate", async (t) => {
  const {
    prisma,
    department,
    client,
    admin,
    head,
    employee,
    base,
    accept,
    act,
    send,
    read,
  } = await createWorkflowContext(t)
  const service = await prisma.service.create({
    data: {
      name: "Fixed USD service",
      description: "A fixed-price booking",
      requiresPayment: true,
      requiresConsultation: false,
      requiresQuotationApproval: false,
      departments: { connect: { id: department.id } },
    },
  })
  const pack = await prisma.servicePackage.create({
    data: {
      serviceId: service.id,
      name: "USD package",
      description: "Fixed scope",
      pricingModel: "FIXED",
      amount: "1000.00",
      currency: "USD",
    },
  })
  const post = (route: string, actor: typeof client, body: object) =>
    fetch(base + route, {
      method: "POST",
      headers: { ...actor.headers, "content-type": "application/json" },
      body: JSON.stringify(body),
    })
  const intake = await post("/service-requests", client, {
    serviceId: service.id,
    packageId: pack.id,
    preferredSpecialistId: null,
    goals: "Launch the service",
    requirements: "The booked package",
    expectedTimeline: "Two weeks",
    submissionKey: randomUUID(),
  })
  assert.equal(intake.status, 201, await intake.clone().text())
  const {
    serviceRequest: { id },
  } = (await intake.json()) as { serviceRequest: { id: string } }
  assert.equal((await accept(id)).status, 200)
  const fixedQuotation = { type: "FIXED_QUOTATION" }
  const beforePayment = await send(
    head,
    fixedQuotation,
    (await read(head, id)).version,
    randomUUID(),
    id,
  )
  assert.equal(beforePayment.status, 400)
  assert.match(
    await beforePayment.text(),
    /Record the required commencement payment/,
  )
  const date = manilaCalendarDay().toISOString().slice(0, 10)
  const draft = await post("/billing/invoices", admin, {
    requestId: id,
    description: "Full fixed package",
    issueDate: date,
    dueDate: date,
    items: [
      { description: "Fixed package", quantity: 1, unitPrice: "1000.00" },
    ],
  })
  assert.equal(draft.status, 201, await draft.clone().text())
  const { invoice } = (await draft.json()) as {
    invoice: { id: string; currency: string; version: number }
  }
  assert.equal(invoice.currency, "USD")
  assert.equal(
    (
      await post(`/billing/invoices/${invoice.id}/issue`, admin, {
        version: invoice.version,
      })
    ).status,
    200,
  )
  assert.equal(
    (
      await post(`/billing/invoices/${invoice.id}/payments`, admin, {
        amount: "1000.00",
        paidAt: date,
        idempotencyKey: randomUUID(),
      })
    ).status,
    201,
  )
  const proposal = await act(head, fixedQuotation, id)
  const quote = proposal.quotations.at(-1)!
  assert.equal(quote.paymentDue, "1000.00")
  assert.equal(
    (await read(client, id)).quotations.at(-1)?.paymentRemaining,
    "0.00",
  )
  const accepted = await act(
    client,
    {
      type: "RESPOND_QUOTATION",
      quotationId: quote.id,
      decision: "ACCEPT",
    },
    id,
  )
  assert.equal(accepted.state, "READY_FOR_ACTIVATION")
  assert.equal(accepted.payment?.mandatory, false)
  await act(head, { type: "STAFF_PROJECT", employeeIds: [employee.id] }, id)
  assert.equal(
    (await act(head, { type: "ACTIVATE_PROJECT" }, id)).state,
    "ACTIVE_PROJECT",
  )
})

test("project report and CSV preserve other currencies separately from PHP revenue and expenses", async (t) => {
  const { prisma, request, base, admin, issueInvoice } = await booking(
    t,
    "USD",
    null,
  )
  const project = await prisma.project.findUniqueOrThrow({
    where: { requestId: request.id },
  })
  await issueInvoice("30000.00", project.id)
  const date = manilaCalendarDay()
  await prisma.expense.create({
    data: {
      projectId: project.id,
      createdById: admin.id,
      description: "Tagged costs",
      category: "Production",
      amount: "5000",
      expenseDate: date,
    },
  })
  const endpoint = `${base}/billing/reports/project-financial-performance`
  const dashboard = await fetch(`${endpoint}/dashboard`, {
    headers: admin.headers,
  })
  assert.equal(dashboard.status, 200, await dashboard.clone().text())
  const report = (await dashboard.json()) as {
    columns: string[]
    rows: { cells: string[] }[]
    coverage: {
      totalRevenue: string
      taggedExpenses: string
      eligibleInvoiceCount: number
    }
  }
  assert.equal(report.coverage.totalRevenue, "0.00")
  assert.equal(report.coverage.taggedExpenses, "5000.00")
  assert.equal(report.coverage.eligibleInvoiceCount, 0)
  assert.equal(
    report.rows[0]?.cells[
      report.columns.indexOf("Revenue in Other Currencies")
    ],
    "USD 30000.00",
  )
  const response = await fetch(`${endpoint}/projects/${project.id}`, {
    headers: admin.headers,
  })
  assert.equal(response.status, 200)
  const detail = (await response.json()) as {
    invoices: { currency: string; amount: string }[]
    foreignRevenue: { currency: string; amount: string }[]
  }
  assert.deepEqual(
    detail.invoices.map(({ currency, amount }) => ({ currency, amount })),
    [{ currency: "USD", amount: "30000.00" }],
  )
  assert.deepEqual(detail.foreignRevenue, [
    { currency: "USD", amount: "30000.00" },
  ])
  const exported = await fetch(`${endpoint}/export`, { headers: admin.headers })
  assert.equal(exported.status, 200)
  assert.match(await exported.text(), /USD 30000\.00/)
})

function mockLiveCommencement(t: TestContext, amount: number) {
  const originalFetch = globalThis.fetch
  let reference: string | undefined
  let captured = false
  t.mock.method(
    globalThis,
    "fetch",
    async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      if (
        typeof input !== "string" ||
        !input.startsWith("https://api.xendit.co/")
      )
        return originalFetch(input, init)
      if (input.includes("/v3/refunds/"))
        return Response.json({
          refund_id: "rfd-credit-fixture",
          payment_id: "py-credit-fixture",
          currency: "PHP",
          amount: 1000,
          status: "SUCCEEDED",
          updated: new Date().toISOString(),
        })
      if (input.endsWith("/v3/payments/py-credit-fixture"))
        return Response.json({
          payment_id: "py-credit-fixture",
          country: "PH",
          currency: "PHP",
          status: "SUCCEEDED",
          capture_method: "AUTOMATIC",
          request_amount: amount,
          captures: [{ capture_amount: amount }],
        })
      if (init?.method === "POST")
        reference = JSON.parse(String(init.body)).reference_id
      return Response.json({
        payment_session_id: "ps-credit-fixture",
        reference_id: reference,
        payment_link_url: "https://checkout.xendit.co/sessions/credit-fixture",
        country: "PH",
        currency: "PHP",
        amount,
        session_type: "PAY",
        mode: "PAYMENT_LINK",
        status: captured ? "COMPLETED" : "ACTIVE",
        payment_id: captured ? "py-credit-fixture" : null,
      })
    },
  )
  return () => {
    captured = true
  }
}

test("invoice issuance splits a fully paid commencement credit across invoices", async (t) => {
  const {
    post,
    prisma,
    origin,
    path,
    client,
    issueInvoice,
    request,
    base,
    admin,
  } = await booking(t, "PHP", "30000.00")
  const capture = mockLiveCommencement(t, 30000)
  const checkout = await fetch(`${path()}/xendit/checkout`, {
    method: "POST",
    headers: client.headers,
  })
  assert.equal(checkout.status, 200, await checkout.clone().text())
  capture()
  const webhook = await fetch(`${origin}/api/webhooks/xendit`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-callback-token": "credit-fixture-token",
    },
    body: JSON.stringify({
      event: "payment_session.completed",
      data: { payment_session_id: "ps-credit-fixture" },
    }),
  })
  assert.equal(webhook.status, 200, await webhook.clone().text())
  const first = await issueInvoice("10000.00")
  assert.equal((await billingOverview()).totals.unallocated, "20000.00")
  const second = await issueInvoice("20000.00")
  const invoices = await prisma.invoice.findMany({
    where: { id: { in: [first, second] } },
    include: { payments: true },
  })
  for (const invoice of invoices) {
    assert.equal(invoice.workflowPaymentId, null)
    assert.equal(invoice.payments.length, 1)
    assert.ok(invoice.payments[0]!.amount.eq(invoice.total))
    const acknowledgment = await fetch(
      `${base}/billing/invoices/${invoice.id}/payments/${invoice.payments[0]!.id}/acknowledgment`,
      { headers: admin.headers },
    )
    assert.equal(acknowledgment.status, 404)
  }
  const payment = await prisma.workflowPayment.findUniqueOrThrow({
    where: { requestId: request.id },
  })
  const originalAcknowledgment = await fetch(
    `${base}/billing/payments/${payment.id}/evidence/acknowledgment`,
    { headers: admin.headers },
  )
  assert.equal(
    originalAcknowledgment.status,
    200,
    await originalAcknowledgment.clone().text(),
  )
  const overview = await billingOverview()
  assert.equal(overview.totals.collected, "30000.00")
  assert.equal(overview.totals.outstanding, "0.00")
  assert.equal(overview.totals.unallocated, "0.00")
  const date = manilaCalendarDay().toISOString().slice(0, 10)
  const extra = await post("/billing/invoices", {
    requestId: request.id,
    description: "Excess billing",
    issueDate: date,
    dueDate: date,
    items: [{ description: "Excess", quantity: 1, unitPrice: "1.00" }],
  })
  assert.equal(extra.status, 201)
  const {
    invoice: { id, version },
  } = (await extra.json()) as { invoice: { id: string; version: number } }
  assert.equal(
    (await post(`/billing/invoices/${id}/issue`, { version })).status,
    409,
  )
})

test("full commencement payment and client acceptance complete the workspace without invoice allocation", async (t) => {
  const {
    issueInvoice,
    activate,
    post,
    origin,
    path,
    prisma,
    request,
    client,
    head,
  } = await booking(t, "PHP", "30000.00")
  const capture = mockLiveCommencement(t, 30000)
  await issueInvoice("30000.00")
  const checkout = await fetch(`${path()}/xendit/checkout`, {
    method: "POST",
    headers: client.headers,
  })
  assert.equal(checkout.status, 200, await checkout.clone().text())
  capture()
  const webhook = await fetch(`${origin}/api/webhooks/xendit`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-callback-token": "credit-fixture-token",
    },
    body: JSON.stringify({
      event: "payment_session.completed",
      data: { payment_session_id: "ps-credit-fixture" },
    }),
  })
  assert.equal(webhook.status, 200, await webhook.clone().text())
  const complete = await activate()
  const project = await prisma.project.findUniqueOrThrow({
    where: { requestId: request.id },
  })
  const data = Buffer.from("Final project deliverable")
  const file = await prisma.workflowFile.create({
    data: {
      requestId: request.id,
      uploaderId: head.id,
      uploadId: randomUUID(),
      name: "deliverable.txt",
      mimeType: "text/plain",
      size: data.length,
      sha256: createHash("sha256").update(data).digest("hex"),
      data,
      clientVisible: true,
    },
  })
  const milestone = await prisma.projectMilestone.create({
    data: {
      projectId: project.id,
      title: "Final deliverable",
      deliveryStatus: "SENT_TO_CLIENT",
      workflowFileId: file.id,
      sentToClientAt: new Date(),
    },
  })
  const beforeApproval = await complete()
  assert.equal(beforeApproval.status, 409)
  assert.match(await beforeApproval.text(), /client must accept/)
  const review = await post(
    `/projects/${project.id}/deliverables/${milestone.id}/review`,
    { decision: "APPROVED" },
    client.headers,
  )
  assert.equal(review.status, 200, await review.clone().text())
  const completed = await complete()
  assert.equal(completed.status, 200, await completed.clone().text())
  const overview = await billingOverview()
  assert.equal(overview.totals.outstanding, "0.00")
  assert.equal(overview.totals.unallocated, "30000.00")
})

test("a verified deposit can settle two invoices and refunds reverse credits without double-counting the receipt", async (t) => {
  const {
    issueInvoice,
    pay,
    activate,
    post,
    origin,
    path,
    prisma,
    request,
    client,
    base,
    admin,
  } = await booking(t, "PHP", "17000.00")
  const capture = mockLiveCommencement(t, 17000)
  const first = await issueInvoice("16000.00")
  const second = await issueInvoice("14000.00")
  assert.equal((await pay(first, "13000.00")).status, 201)
  const checkout = await fetch(`${path()}/xendit/checkout`, {
    method: "POST",
    headers: client.headers,
  })
  assert.equal(checkout.status, 200, await checkout.clone().text())
  capture()
  const webhook = (event: string, data: object) =>
    fetch(`${origin}/api/webhooks/xendit`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-callback-token": "credit-fixture-token",
      },
      body: JSON.stringify({ event, data }),
    })
  const confirmation = await webhook("payment_session.completed", {
    payment_session_id: "ps-credit-fixture",
  })
  assert.equal(confirmation.status, 200, await confirmation.clone().text())
  const payment = await prisma.workflowPayment.findUniqueOrThrow({
    where: { requestId: request.id },
  })
  const allocate = (id: string) =>
    post(`/billing/invoices/${id}/commencement`, {
      workflowPaymentId: payment.id,
    })
  const complete = await activate()
  const completed = await complete()
  assert.equal(completed.status, 200, await completed.clone().text())
  for (const id of [first, second]) {
    const applied = await allocate(id)
    assert.equal(applied.status, 200, await applied.clone().text())
    assert.match(await applied.text(), /"outstanding":"0.00"/)
  }
  assert.equal((await allocate(first)).status, 409)
  const overview = await billingOverview()
  assert.equal(overview.totals.collected, "30000.00")
  assert.equal(overview.totals.unallocated, "0.00")
  const collection = await fetch(
    `${base}/billing/payments?source=COMMENCEMENT`,
    { headers: admin.headers },
  )
  assert.equal(collection.status, 200, await collection.clone().text())
  const { total, rows } = (await collection.json()) as {
    total: number
    rows: { invoiceNumber: string }[]
  }
  assert.equal(total, 1)
  const invoices = await prisma.invoice.findMany({
    where: { id: { in: [first, second] } },
    select: { invoiceNumber: true },
    orderBy: { invoiceNumber: "asc" },
  })
  assert.equal(
    rows[0]?.invoiceNumber,
    invoices.map(({ invoiceNumber }) => invoiceNumber).join(", "),
  )
  const refund = () =>
    webhook("refund.succeeded", {
      refund_id: "rfd-credit-fixture",
      payment_id: "py-credit-fixture",
    })
  assert.equal((await refund()).status, 200)
  assert.equal((await refund()).status, 200)
  const reversed = await billingOverview()
  assert.equal(reversed.totals.collected, "29000.00")
  assert.equal(reversed.totals.outstanding, "1000.00")
  assert.equal(reversed.totals.unallocated, "0.00")
})
