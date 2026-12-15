import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { Role } from "../../../src/generated/prisma/client.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { startPgliteApp } from "../../support/pglite-app.js"

test(
  "itemized invoice totals are calculated server-side and preserved on issue",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await prisma.user.create({
      data: {
        email: "item-admin@example.test",
        passwordHash: "test-only",
        role: Role.ADMIN,
      },
    })
    const client = await prisma.user.create({
      data: {
        email: "item-client@example.test",
        passwordHash: "test-only",
        role: Role.USER,
      },
    })
    const service = await prisma.service.create({
      data: { name: "Itemized service", description: "Test" },
    })
    const request = await prisma.serviceRequest.create({
      data: { clientId: client.id, serviceId: service.id, title: "Request" },
    })
    const { token } = await issueSession(admin)
    const headers = {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    }
    const created = await fetch(`${base}/billing/invoices`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        requestId: request.id,
        description: "Services",
        issueDate: "2026-01-01",
        dueDate: "2026-02-01",
        total: "0.01",
        items: [{ description: "Design", quantity: 2, unitPrice: "100.00" }],
        discount: "10.00",
        taxRate: "12",
      }),
    })
    assert.equal(created.status, 201)
    const body = (await created.json()) as {
      invoice: { id: string; total: string; version: number }
    }
    assert.equal(body.invoice.total, "212.8")
    const issued = await fetch(
      `${base}/billing/invoices/${body.invoice.id}/issue`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({ version: body.invoice.version }),
      },
    )
    assert.equal(issued.status, 200)
    const invoice = await prisma.invoice.findUniqueOrThrow({
      where: { id: body.invoice.id },
    })
    assert.equal(invoice.total.toFixed(2), "212.80")
    assert.equal(
      (invoice.issuedSnapshot as { itemization: { total: string } }).itemization
        .total,
      "212.80",
    )
    const replace = (itemized: boolean) =>
      fetch(`${base}/billing/invoices`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          requestId: request.id,
          replacesInvoiceId: invoice.id,
          description: "Corrected services",
          issueDate: "2026-01-01",
          dueDate: "2026-02-01",
          total: "1.00",
          ...(itemized
            ? {
                items: [
                  { description: "Design", quantity: 1, unitPrice: "110.00" },
                ],
              }
            : {}),
        }),
      })
    assert.equal((await replace(false)).status, 400)
    assert.equal((await replace(true)).status, 409)
    assert.equal(
      (
        await fetch(`${base}/billing/invoices/${invoice.id}/cancel`, {
          method: "POST",
          headers,
          body: JSON.stringify({ version: invoice.version }),
        })
      ).status,
      200,
    )
    const replacement = await replace(true)
    assert.equal(replacement.status, 201)
    const corrected = (await replacement.json()) as {
      invoice: { id: string; invoiceNumber: string; status: string }
    }
    assert.equal(corrected.invoice.status, "DRAFT")
    assert.notEqual(corrected.invoice.invoiceNumber, invoice.invoiceNumber)
    assert.equal(
      await prisma.serviceOperationLog.count({
        where: { event: "INVOICE_CREATED", subjectId: corrected.invoice.id },
      }),
      1,
    )
  },
)

test(
  "manual collections are decimal-safe, idempotent, audited and admin-only",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await prisma.user.create({
      data: {
        email: "billing-write-admin@example.test",
        passwordHash: "test-only",
        role: Role.ADMIN,
      },
    })
    const client = await prisma.user.create({
      data: {
        email: "billing-write-client@example.test",
        passwordHash: "test-only",
        role: Role.USER,
      },
    })
    const service = await prisma.service.create({
      data: { name: "Billing Write Service", description: "Test" },
    })
    const request = await prisma.serviceRequest.create({
      data: { clientId: client.id, serviceId: service.id, title: "Request" },
    })
    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber: "INV-WRITE-1",
        clientId: client.id,
        requestId: request.id,
        description: "Work",
        total: "100.00",
        issueDate: new Date("2026-01-01"),
        dueDate: new Date("2099-01-01"),
        createdById: admin.id,
        status: "ISSUED",
      },
    })
    const { token } = await issueSession(admin)
    const send = (path: string, body: object) =>
      fetch(`${base}/billing/invoices/${invoice.id}/${path}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      })
    const input = {
      amount: "30.25",
      paidAt: "2026-11-01",
      idempotencyKey: randomUUID(),
    }
    assert.equal((await send("payments", input)).status, 201)
    assert.equal((await send("payments", input)).status, 200)
    assert.equal(await prisma.invoicePayment.count(), 1)
    assert.equal(
      (await send("payments", { ...input, amount: "30.26" })).status,
      409,
    )
    assert.equal(
      (
        await send("payments", {
          ...input,
          amount: "69.76",
          idempotencyKey: randomUUID(),
        })
      ).status,
      409,
    )
    assert.equal(
      (
        await send("payments", {
          ...input,
          amount: "1.001",
          idempotencyKey: randomUUID(),
        })
      ).status,
      400,
    )
    const paidInvoice = await prisma.invoice.findUniqueOrThrow({
      where: { id: invoice.id },
    })
    assert.equal(
      (await send("cancel", { version: paidInvoice.version })).status,
      409,
    )
    const finalPayment = await send("payments", {
      ...input,
      amount: "69.75",
      idempotencyKey: randomUUID(),
    })
    assert.equal(finalPayment.status, 201)
    assert.equal(
      ((await finalPayment.json()) as { outstanding: string }).outstanding,
      "0.00",
    )
    assert.equal(
      (
        await send("payments", {
          ...input,
          amount: "0.01",
          idempotencyKey: randomUUID(),
        })
      ).status,
      409,
    )
    assert.equal(
      await prisma.serviceOperationLog.count({
        where: { event: "INVOICE_PAYMENT_RECORDED", subjectId: invoice.id },
      }),
      2,
    )
    await prisma.user.update({
      where: { id: admin.id },
      data: { role: Role.SUPERADMIN },
    })
    assert.equal(
      (await send("payments", { ...input, idempotencyKey: randomUUID() }))
        .status,
      403,
    )
  },
)

test(
  "commencement allocation rejects sandbox, unverified, wrong-request and duplicate payments",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await prisma.user.create({
      data: {
        email: "allocate-admin@example.test",
        passwordHash: "test-only",
        role: Role.ADMIN,
      },
    })
    const client = await prisma.user.create({
      data: {
        email: "allocate-client@example.test",
        passwordHash: "test-only",
        role: Role.USER,
      },
    })
    const service = await prisma.service.create({
      data: { name: "Allocation Service", description: "Test" },
    })
    const request = await prisma.serviceRequest.create({
      data: {
        clientId: client.id,
        serviceId: service.id,
        title: "Request",
        workflow: { create: {} },
      },
    })
    const other = await prisma.serviceRequest.create({
      data: {
        clientId: client.id,
        serviceId: service.id,
        title: "Other",
        workflow: { create: {} },
      },
    })
    const data = {
      clientId: client.id,
      requestId: request.id,
      description: "Work",
      total: "100.00",
      issueDate: new Date("2026-01-01"),
      dueDate: new Date("2099-01-01"),
      createdById: admin.id,
      status: "ISSUED" as const,
    }
    const invoice = await prisma.invoice.create({
      data: { ...data, invoiceNumber: "INV-ALLOC-1" },
    })
    const second = await prisma.invoice.create({
      data: { ...data, invoiceNumber: "INV-ALLOC-2" },
    })
    const payment = await prisma.workflowPayment.create({
      data: {
        requestId: request.id,
        amount: "40.00",
        currency: "PHP",
        status: "PENDING",
      },
    })
    const wrong = await prisma.workflowPayment.create({
      data: {
        requestId: other.id,
        amount: "40.00",
        currency: "PHP",
        status: "VERIFIED",
        verifiedById: admin.id,
      },
    })
    const { token } = await issueSession(admin)
    const apply = (id: string, workflowPaymentId: string) =>
      fetch(`${base}/billing/invoices/${id}/commencement`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ workflowPaymentId }),
      })
    assert.equal((await apply(invoice.id, payment.id)).status, 409)
    assert.equal((await apply(invoice.id, wrong.id)).status, 409)
    await prisma.workflowPayment.update({
      where: { id: payment.id },
      data: { status: "VERIFIED", reference: "XENDIT-SANDBOX-TEST" },
    })
    assert.equal((await apply(invoice.id, payment.id)).status, 409)
    await prisma.workflowPayment.update({
      where: { id: payment.id },
      data: { verifiedById: admin.id, reference: "REAL" },
    })
    await prisma.workflowPayment.update({
      where: { id: payment.id },
      data: { currency: "USD" },
    })
    assert.equal((await apply(invoice.id, payment.id)).status, 409)
    await prisma.workflowPayment.update({
      where: { id: payment.id },
      data: { currency: "PHP" },
    })
    const eligible = await fetch(
      `${base}/billing/invoices/${invoice.id}/commencement`,
      { headers: { Authorization: `Bearer ${token}` } },
    )
    assert.equal(eligible.status, 200)
    assert.equal(
      ((await eligible.json()) as { payment: { id: string } }).payment.id,
      payment.id,
    )
    const response = await apply(invoice.id, payment.id)
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), {
      collected: "40.00",
      outstanding: "60.00",
    })
    assert.equal((await apply(second.id, payment.id)).status, 409)
    assert.equal(await prisma.invoicePayment.count(), 0)
    assert.equal(
      await prisma.serviceOperationLog.count({
        where: { event: "INVOICE_PAYMENT_ALLOCATED", subjectId: invoice.id },
      }),
      1,
    )
  },
)

test(
  "invoice issuance reconciles commencement and caps open booking balances",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await prisma.user.create({
      data: {
        email: "capacity-admin@example.test",
        passwordHash: "test-only",
        role: Role.ADMIN,
      },
    })
    const client = await prisma.user.create({
      data: {
        email: "capacity-client@example.test",
        passwordHash: "test-only",
        role: Role.USER,
      },
    })
    const service = await prisma.service.create({
      data: { name: "Invoice capacity", description: "Test" },
    })
    const headers = {
      authorization: `Bearer ${(await issueSession(admin)).token}`,
      "content-type": "application/json",
    }
    async function createBooking(captured: number) {
      const booking = await prisma.serviceRequest.create({
        data: {
          clientId: client.id,
          serviceId: service.id,
          title: "Invoiced booking",
          status: "ACTIVATED",
          workflow: {
            create: {
              state: "ACTIVE_PROJECT",
              payment: {
                create: {
                  amount: captured,
                  currency: "PHP",
                  status: "VERIFIED",
                  verifiedById: admin.id,
                },
              },
            },
          },
        },
      })
      const quote = await prisma.workflowQuotation.create({
        data: {
          requestId: booking.id,
          version: 1,
          status: "ACCEPTED",
          scope: "Service work",
          deliverables: [],
          lineItems: [],
          total: 100,
          currency: "PHP",
          timeline: "One week",
          paymentTerms: "Net 30",
          paymentDue: captured,
          validUntil: new Date("2099-01-01"),
          createdById: admin.id,
        },
      })
      await prisma.workflowApproval.create({
        data: {
          requestId: booking.id,
          quotationId: quote.id,
          amount: 100,
          currency: "PHP",
          approvedById: client.id,
        },
      })
      return booking.id
    }
    async function draft(requestId: string, charge: string) {
      const response = await fetch(`${base}/billing/invoices`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          requestId,
          description: "Service charges",
          issueDate: "2026-01-01",
          dueDate: "2026-02-01",
          items: [{ description: "Service", quantity: 1, unitPrice: charge }],
        }),
      })
      assert.equal(response.status, 201, await response.clone().text())
      return (
        (await response.json()) as { invoice: { id: string; version: number } }
      ).invoice
    }
    const issue = (invoice: { id: string; version: number }) =>
      fetch(`${base}/billing/invoices/${invoice.id}/issue`, {
        method: "POST",
        headers,
        body: JSON.stringify({ version: invoice.version }),
      })

    const paidBooking = await createBooking(100)
    const overcharge = await draft(paidBooking, "101.00")
    const rejected = await issue(overcharge)
    assert.equal(rejected.status, 409)
    assert.match(
      await rejected.text(),
      /exceeds the collectible booking balance/,
    )
    assert.equal(
      (await prisma.invoice.findUniqueOrThrow({ where: { id: overcharge.id } }))
        .status,
      "DRAFT",
    )
    const paidInvoice = await draft(paidBooking, "100.00")
    const issued = await issue(paidInvoice)
    assert.equal(issued.status, 200, await issued.clone().text())
    const payment = await prisma.workflowPayment.findUniqueOrThrow({
      where: { requestId: paidBooking },
    })
    assert.equal(
      ((await issued.json()) as { invoice: { workflowPaymentId: string } })
        .invoice.workflowPaymentId,
      payment.id,
    )
    assert.equal(
      await prisma.serviceOperationLog.count({
        where: {
          event: "INVOICE_PAYMENT_ALLOCATED",
          subjectId: paidInvoice.id,
        },
      }),
      1,
    )
    assert.equal((await issue(await draft(paidBooking, "100.00"))).status, 409)

    const partiallyPaid = await createBooking(40)
    const installments = await Promise.all([
      draft(partiallyPaid, "55.00"),
      draft(partiallyPaid, "55.00"),
    ])
    const concurrent = await Promise.all(installments.map(issue))
    assert.deepEqual(concurrent.map(({ status }) => status).sort(), [200, 409])
    assert.equal((await issue(await draft(partiallyPaid, "25.00"))).status, 200)
  },
)

test(
  "draft issuance snapshots identity and rejects stale or repeated transitions",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await prisma.user.create({
      data: {
        email: "issue-admin@example.test",
        passwordHash: "test-only",
        role: Role.ADMIN,
      },
    })
    const client = await prisma.user.create({
      data: {
        email: "issue-client@example.test",
        passwordHash: "test-only",
        fullName: "Client",
        role: Role.USER,
      },
    })
    const service = await prisma.service.create({
      data: { name: "Issue Service", description: "Test" },
    })
    const request = await prisma.serviceRequest.create({
      data: { clientId: client.id, serviceId: service.id, title: "Request" },
    })
    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber: "INV-ISSUE-1",
        clientId: client.id,
        requestId: request.id,
        description: "Work",
        total: "100.00",
        issueDate: new Date("2026-01-01"),
        dueDate: new Date("2099-01-01"),
        createdById: admin.id,
      },
    })
    const { token } = await issueSession(admin)
    const issue = (version: number) =>
      fetch(`${base}/billing/invoices/${invoice.id}/issue`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ version }),
      })
    assert.equal((await issue(10)).status, 409)
    assert.equal((await issue(invoice.version)).status, 200)
    assert.equal((await issue(invoice.version)).status, 409)
    const issued = await prisma.invoice.findUniqueOrThrow({
      where: { id: invoice.id },
    })
    assert.equal(issued.status, "ISSUED")
    assert.ok(issued.issuedAt)
    assert.ok(issued.issuedSnapshot)
    await prisma.user.update({
      where: { id: client.id },
      data: { fullName: "Changed Client" },
    })
    await prisma.serviceRequest.update({
      where: { id: request.id },
      data: { title: "Changed request" },
    })
    const listing = await fetch(`${base}/billing/invoices?search=INV-ISSUE-1`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    const listed = (await listing.json()) as {
      rows: { client: { fullName: string }; request: { title: string } }[]
    }
    assert.equal(listed.rows[0].client.fullName, "Client")
    assert.equal(listed.rows[0].request.title, "Request")
    assert.equal(
      await prisma.serviceOperationLog.count({
        where: { event: "INVOICE_ISSUED", subjectId: invoice.id },
      }),
      1,
    )
  },
)

test(
  "invoice drafts can be created and edited with version checks",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await prisma.user.create({
      data: {
        email: "draft-admin@example.test",
        passwordHash: "test-only",
        role: Role.ADMIN,
      },
    })
    const client = await prisma.user.create({
      data: {
        email: "draft-client@example.test",
        passwordHash: "test-only",
        role: Role.USER,
      },
    })
    const service = await prisma.service.create({
      data: { name: "Draft Service", description: "Test" },
    })
    const request = await prisma.serviceRequest.create({
      data: { clientId: client.id, serviceId: service.id, title: "Request" },
    })
    const { token } = await issueSession(admin)
    const send = (path: string, method: string, body: object) =>
      fetch(`${base}/billing/invoices${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      })
    const payload = {
      requestId: request.id,
      description: "Design",
      items: [{ description: "Design", quantity: 1, unitPrice: "100.00" }],
      issueDate: "2026-11-01",
      dueDate: "2026-12-01",
    }
    const created = await send("", "POST", payload)
    assert.equal(created.status, 201)
    const { invoice } = (await created.json()) as {
      invoice: {
        id: string
        invoiceNumber: string
        status: string
        version: number
      }
    }
    assert.match(invoice.invoiceNumber, /^INV-\d+$/)
    assert.equal(invoice.status, "DRAFT")
    const linked = await prisma.project.create({
      data: {
        name: "Brand launch",
        clientId: client.id,
        requestId: request.id,
      },
    })
    assert.equal(
      (await send("", "POST", { ...payload, projectId: "missing-project" }))
        .status,
      400,
    )
    assert.equal(
      (
        await send(`/${invoice.id}`, "PATCH", {
          ...payload,
          items: [{ description: "Design", quantity: 1, unitPrice: "120.50" }],
          version: 9,
        })
      ).status,
      409,
    )
    assert.equal(
      (
        await send(`/${invoice.id}`, "PATCH", {
          ...payload,
          items: [{ description: "Design", quantity: 1, unitPrice: "120.50" }],
          version: invoice.version,
          projectId: linked.id,
        })
      ).status,
      200,
    )
    const stored = await prisma.invoice.findUniqueOrThrow({
      where: { id: invoice.id },
    })
    assert.equal(stored.total.toFixed(2), "120.50")
    assert.equal(stored.projectId, linked.id)
    const detail = await fetch(`${base}/billing/invoices?id=${invoice.id}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    assert.equal(detail.status, 200)
    const result = (await detail.json()) as {
      rows: { projectId: string; projectName: string }[]
    }
    assert.equal(result.rows[0]?.projectId, linked.id)
    assert.equal(result.rows[0]?.projectName, linked.name)
    const otherClient = await prisma.user.create({
      data: {
        email: "draft-other@example.test",
        passwordHash: "test-only",
        role: Role.USER,
      },
    })
    const otherRequest = await prisma.serviceRequest.create({
      data: {
        clientId: otherClient.id,
        serviceId: service.id,
        title: "Other request",
      },
    })
    const mismatched = await prisma.project.create({
      data: {
        name: "Brand launch",
        clientId: client.id,
        requestId: otherRequest.id,
      },
    })
    for (const projectId of [linked.id, mismatched.id]) {
      assert.equal(
        (
          await send(`/${invoice.id}`, "PATCH", {
            ...payload,
            requestId: otherRequest.id,
            projectId,
            version: stored.version,
          })
        ).status,
        400,
      )
    }
    assert.equal(
      (
        await send(`/${invoice.id}`, "PATCH", {
          ...payload,
          requestId: otherRequest.id,
          items: [{ description: "Design", quantity: 1, unitPrice: "120.50" }],
          version: stored.version,
        })
      ).status,
      200,
    )
    const moved = await prisma.invoice.findUniqueOrThrow({
      where: { id: invoice.id },
    })
    assert.equal(moved.requestId, otherRequest.id)
    assert.equal(moved.clientId, otherClient.id)
    assert.equal(moved.projectId, null)
    await prisma.invoice.update({
      where: { id: invoice.id },
      data: { projectId: mismatched.id },
    })
    assert.equal(
      (await send(`/${invoice.id}/issue`, "POST", { version: moved.version }))
        .status,
      409,
    )
    await prisma.invoice.update({
      where: { id: invoice.id },
      data: { projectId: null },
    })
    assert.equal(
      (await send(`/${invoice.id}/issue`, "POST", { version: moved.version }))
        .status,
      200,
    )
    assert.equal(
      (
        await send(`/${invoice.id}`, "PATCH", {
          ...payload,
          total: "1.00",
          version: moved.version + 1,
        })
      ).status,
      409,
    )
    assert.equal(
      await prisma.serviceOperationLog.count({
        where: {
          subjectId: invoice.id,
          event: { in: ["INVOICE_CREATED", "INVOICE_EDITED"] },
        },
      }),
      3,
    )

    // 30 full items are over the default 16kb body limit.
    const longest = await send("", "POST", {
      ...payload,
      items: Array.from({ length: 30 }, () => ({
        description: "ñ".repeat(300),
        quantity: 1,
        unitPrice: "1.00",
      })),
    })
    assert.equal(longest.status, 201, await longest.clone().text())

    // The form reopens on these codes instead of offering to retry.
    const refusal = async (body: object) => {
      const response = await send("", "POST", { ...payload, ...body })
      return [
        response.status,
        ((await response.json()) as { code?: string }).code,
      ]
    }
    assert.deepEqual(await refusal({ replacesInvoiceId: stored.id }), [
      409,
      "REPLACEMENT_UNAVAILABLE",
    ])
    await prisma.serviceRequest.update({
      where: { id: request.id },
      data: { status: "CLOSED" },
    })
    assert.deepEqual(await refusal({}), [409, "REQUEST_CLOSED"])
  },
)

test(
  "expense management enforces role, money, filters and audit",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await prisma.user.create({
      data: {
        email: "expense-admin@example.test",
        passwordHash: "test-only",
        role: Role.ADMIN,
      },
    })
    const { token } = await issueSession(admin)
    const project = await prisma.project.create({
      data: { name: "Expense project", clientId: admin.id },
    })
    const otherProject = await prisma.project.create({
      data: { name: project.name, clientId: admin.id },
    })
    const receipt = {
      uploadId: randomUUID(),
      name: "receipt.pdf",
      mimeType: "application/pdf",
      content: Buffer.from("%PDF-1.4\n%%EOF\n").toString("base64"),
    }
    const send = (path: string, method = "GET", body?: object) =>
      fetch(`${base}/billing/expenses${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        ...(body
          ? {
              body: JSON.stringify(
                method === "POST"
                  ? { idempotencyKey: randomUUID(), ...body }
                  : body,
              ),
            }
          : {}),
      })
    const data = {
      description: "Cloud service",
      category: "Software",
      amount: "25.50",
      expenseDate: "2026-11-01",
    }
    assert.equal(
      (await send("", "POST", { ...data, amount: "2.999" })).status,
      400,
    )
    assert.equal(
      (
        await send("", "POST", {
          ...data,
          receipt: { ...receipt, content: "eA==" },
        })
      ).status,
      400,
    )
    const created = await send("", "POST", {
      ...data,
      projectId: project.id,
      receipt,
    })
    assert.equal(created.status, 201)
    const { expense } = (await created.json()) as {
      expense: { id: string; version: number }
    }
    const file = await send(`/${expense.id}/receipt`)
    assert.equal(file.status, 200)
    assert.match(file.headers.get("content-disposition") ?? "", /receipt\.pdf/)
    assert.equal(await file.text(), "%PDF-1.4\n%%EOF\n")
    const projectRows = (await (
      await send(`?projectId=${project.id}`)
    ).json()) as { total: number; rows: { receipt: Record<string, unknown> }[] }
    assert.equal(projectRows.total, 1)
    assert.equal(projectRows.rows[0]?.receipt.name, "receipt.pdf")
    assert.equal("data" in projectRows.rows[0].receipt, false)
    assert.equal(
      (await send("", "POST", { ...data, projectId: "missing-project" }))
        .status,
      400,
    )
    const options = await fetch(
      `${base}/billing/expense-projects?search=Expense%20project`,
      {
        headers: { Authorization: `Bearer ${token}` },
      },
    )
    assert.equal(options.status, 200)
    const projects = (await options.json()) as { id: string; label: string }[]
    assert.deepEqual(
      new Set(projects.map(({ id }) => id)),
      new Set([project.id, otherProject.id]),
    )
    assert.equal(new Set(projects.map(({ label }) => label)).size, 2)
    assert.equal(
      (
        await send(`/${expense.id}`, "PATCH", {
          ...data,
          amount: "30.00",
          version: 4,
          receipt: null,
        })
      ).status,
      409,
    )
    assert.equal((await send(`/${expense.id}/receipt`)).status, 200)
    assert.equal(
      (
        await send(`/${expense.id}`, "PATCH", {
          ...data,
          amount: "30.00",
          version: expense.version,
          projectId: otherProject.id,
        })
      ).status,
      200,
    )
    const list = await send("?category=Software&from=2026-11-01&to=2026-11-01")
    assert.equal((await send(`/${expense.id}/receipt`)).status, 200)
    const reassigned = await prisma.expense.findUniqueOrThrow({
      where: { id: expense.id },
    })
    assert.equal(reassigned.projectId, otherProject.id)
    const filtered = (await list.json()) as {
      total: number
      summary: { amount: string; topCategory: string | null }
    }
    assert.equal(filtered.total, 1)
    assert.deepEqual(filtered.summary, {
      amount: "30.00",
      topCategory: "Software",
    })
    await prisma.user.update({
      where: { id: admin.id },
      data: { role: Role.SUPERADMIN },
    })
    assert.equal((await send(`/${expense.id}`, "DELETE")).status, 403)
    assert.equal((await send(`/${expense.id}/receipt`)).status, 200)
    for (const role of [Role.STAFF, Role.USER]) {
      await prisma.user.update({ where: { id: admin.id }, data: { role } })
      assert.equal((await send(`/${expense.id}/receipt`)).status, 403)
    }
    await prisma.user.update({
      where: { id: admin.id },
      data: { role: Role.ADMIN },
    })
    assert.equal(
      (await send(`/${expense.id}`, "DELETE", { version: expense.version + 1 }))
        .status,
      200,
    )
    assert.equal(await prisma.expense.count(), 0)
    assert.equal(await prisma.expenseReceipt.count(), 0)
    assert.equal(
      await prisma.serviceOperationLog.count({
        where: {
          subjectId: expense.id,
          event: {
            in: ["EXPENSE_CREATED", "EXPENSE_EDITED", "EXPENSE_DELETED"],
          },
        },
      }),
      3,
    )
    await prisma.expense.createMany({
      data: [
        ...Array.from({ length: 11 }, () => ({
          description: "Cloud service",
          category: "Software",
          amount: "0.10",
          expenseDate: new Date("2026-11-01"),
          createdById: admin.id,
        })),
        {
          description: "Cloud subscription",
          category: "Hosting",
          amount: "1.10",
          expenseDate: new Date("2026-11-01"),
          createdById: admin.id,
        },
        {
          description: "Office",
          category: "Equipment",
          amount: "1000.00",
          expenseDate: new Date("2026-11-01"),
          createdById: admin.id,
        },
      ],
    })
    const secondPage = await send(
      "?page=2&search=cloud&from=2026-11-01&to=2026-11-01",
    )
    assert.equal(secondPage.status, 200)
    const matching = (await secondPage.json()) as {
      total: number
      rows: unknown[]
      summary: { amount: string; topCategory: string | null }
      categories: string[]
    }
    assert.equal(matching.total, 12)
    assert.equal(matching.rows.length, 2)
    assert.deepEqual(matching.summary, {
      amount: "2.20",
      topCategory: "Hosting",
    })
    assert.deepEqual(matching.categories, ["Equipment", "Hosting", "Software"])
    const overhead = await send("", "POST", { ...data, projectId: null })
    assert.equal(overhead.status, 201)
    assert.equal(
      ((await overhead.json()) as { expense: { projectId: string | null } })
        .expense.projectId,
      null,
    )
    for (const projectId of [project.id, otherProject.id]) {
      assert.equal((await send("", "POST", { ...data, projectId })).status, 201)
    }
    const reportPath = `${base}/billing/reports/expense-summary`
    const headers = { Authorization: `Bearer ${token}` }
    const report = await fetch(
      `${reportPath}/dashboard?projectId=${project.id}`,
      { headers },
    )
    assert.equal(report.status, 200)
    const reportData = (await report.json()) as {
      total: number
      facets: { projectId: { value: string; label: string }[] }
    }
    assert.equal(reportData.total, 1)
    assert.equal(reportData.facets.projectId.length, 2)
    assert.equal(
      new Set(reportData.facets.projectId.map(({ label }) => label)).size,
      2,
    )
    const csv = await fetch(`${reportPath}/export?projectId=${project.id}`, {
      headers,
    })
    assert.equal(csv.status, 200)
    const content = (await csv.text()).trim().split("\r\n")
    assert.equal(content.length, 2)
    assert.match(content[1]!, /"Expense project"/)
  },
)

test(
  "billing settings persist, restrict writes and drive new invoice prefixes",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await prisma.user.create({
      data: {
        email: "settings-admin@example.test",
        passwordHash: "test-only",
        role: Role.ADMIN,
      },
    })
    const client = await prisma.user.create({
      data: {
        email: "settings-client@example.test",
        passwordHash: "test-only",
        role: Role.USER,
      },
    })
    const service = await prisma.service.create({
      data: { name: "Settings Service", description: "Test" },
    })
    const request = await prisma.serviceRequest.create({
      data: { clientId: client.id, serviceId: service.id, title: "Work" },
    })
    const { token } = await issueSession(admin)
    const send = (path: string, method = "GET", body?: object) =>
      fetch(`${base}/billing/${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      })
    const settings = await send("settings")
    assert.equal(settings.status, 200)
    const initial = (await settings.json()) as {
      configuration: { version: number }
    }
    const updated = {
      defaultTerms: "Due within 14 days",
      defaultDueDays: 14,
      invoicePrefix: "BILL",
      version: initial.configuration.version,
    }
    assert.equal((await send("settings", "PATCH", updated)).status, 200)
    assert.equal((await send("settings", "PATCH", updated)).status, 409)
    const methodResponse = await send("payment-methods", "POST", {
      label: "Bank transfer",
    })
    assert.equal(methodResponse.status, 201)
    const { method } = (await methodResponse.json()) as {
      method: { id: string }
    }
    const invoice = await send("invoices", "POST", {
      requestId: request.id,
      description: "Work",
      items: [{ description: "Work", quantity: 1, unitPrice: "100.00" }],
      issueDate: "2026-11-01",
      dueDate: "2026-11-15",
    })
    assert.equal(invoice.status, 201)
    const created = (await invoice.json()) as {
      invoice: { id: string; invoiceNumber: string; version: number }
    }
    assert.match(created.invoice.invoiceNumber, /^BILL-\d+$/)
    assert.equal(
      (
        await send(`invoices/${created.invoice.id}/issue`, "POST", {
          version: created.invoice.version,
        })
      ).status,
      200,
    )
    assert.equal(
      (
        await send(`invoices/${created.invoice.id}/payments`, "POST", {
          amount: "1.00",
          paidAt: "2026-11-01",
          idempotencyKey: randomUUID(),
          methodId: method.id,
        })
      ).status,
      201,
    )
    assert.equal(
      (await send(`payment-methods/${method.id}`, "DELETE")).status,
      409,
    )
    assert.equal(
      (
        await send("settings", "PATCH", {
          ...updated,
          invoicePrefix: "NEW",
          defaultTerms: "New terms",
          version: 1,
        })
      ).status,
      200,
    )
    const issued = await prisma.invoice.findUniqueOrThrow({
      where: { id: created.invoice.id },
    })
    assert.equal(
      (issued.issuedSnapshot as { paymentTerms: string }).paymentTerms,
      "Due within 14 days",
    )
    assert.match(issued.invoiceNumber, /^BILL-\d+$/)
    await prisma.user.update({
      where: { id: admin.id },
      data: { role: Role.SUPERADMIN },
    })
    assert.equal(
      (await send("settings", "PATCH", { ...updated, version: 1 })).status,
      403,
    )
    assert.equal(
      (await send("payment-methods", "POST", { label: "Cash" })).status,
      403,
    )
  },
)
