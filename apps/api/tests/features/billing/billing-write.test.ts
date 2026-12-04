import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { test } from "node:test"
import { Role } from "../../../src/generated/prisma/client.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { serializePdf } from "../../../src/shared/pdf.js"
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
        idempotencyKey: randomUUID(),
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
          idempotencyKey: randomUUID(),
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
  "invoice cancellation rejects stale drafts and preserves issued balances and visibility",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const headersFor = async (name: string, role: Role) => {
      const user = await prisma.user.create({
        data: {
          email: `${name}@example.test`,
          passwordHash: "test-only",
          role,
        },
      })
      const { token } = await issueSession(user)
      return {
        user,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      }
    }
    const { user: admin, headers } = await headersFor(
      "cancel-admin",
      Role.ADMIN,
    )
    const { headers: issuer } = await headersFor("issue-admin", Role.ADMIN)
    const { user: client, headers: clientHeaders } = await headersFor(
      "cancel-client",
      Role.USER,
    )
    const service = await prisma.service.create({
      data: { name: "Cancellation service", description: "Test" },
    })
    const request = await prisma.serviceRequest.create({
      data: { clientId: client.id, serviceId: service.id, title: "Request" },
    })
    const draft = await prisma.invoice.create({
      data: {
        invoiceNumber: "INV-CANCEL-STALE",
        requestId: request.id,
        clientId: client.id,
        createdById: admin.id,
        description: "Services",
        total: "125.50",
        issueDate: new Date("2026-11-01"),
        dueDate: new Date("2026-11-30"),
      },
    })
    const invoicePath = `${base}/billing/invoices`
    const post = (action: string, body: object, actorHeaders = headers) =>
      fetch(`${invoicePath}/${draft.id}/${action}`, {
        method: "POST",
        headers: actorHeaders,
        body: JSON.stringify(body),
      })
    const list = await fetch(`${invoicePath}?id=${draft.id}`, { headers })
    assert.equal(list.status, 200)
    const { rows } = (await list.json()) as {
      rows: { id: string; version: number; status: string }[]
    }
    const [reviewed] = rows
    assert.equal(reviewed.id, draft.id)
    assert.equal(reviewed.status, "DRAFT")
    const issued = await post("issue", { version: reviewed.version }, issuer)
    assert.equal(issued.status, 200)
    const { invoice } = (await issued.json()) as {
      invoice: { version: number }
    }
    const cancelledLogs = () =>
      prisma.serviceOperationLog.count({
        where: { event: "INVOICE_CANCELLED", subjectId: draft.id },
      })
    const readTotal = async (kind: string) => {
      const result = await fetch(
        `${base}/billing/reports/${kind}?from=2026-11-01&to=2026-11-30`,
        { headers },
      )
      assert.equal(result.status, 200)
      return ((await result.json()) as { total: string }).total
    }
    assert.equal(await readTotal("revenue"), "125.50")
    assert.equal(await readTotal("receivables"), "125.50")

    const stale = await post("cancel", { version: reviewed.version })
    assert.equal(stale.status, 409)
    assert.deepEqual(await stale.json(), {
      error: "Invoice changed; refresh and retry",
    })
    const current = await prisma.invoice.findUniqueOrThrow({
      where: { id: draft.id },
    })
    assert.equal(current.status, "ISSUED")
    assert.equal(current.version, invoice.version)
    assert.equal(await cancelledLogs(), 0)
    const visible = await fetch(`${base}/request-workflows/billing/invoices`, {
      headers: clientHeaders,
    })
    assert.equal(visible.status, 200)
    const clientInvoices = (await visible.json()) as { id: string }[]
    assert.deepEqual(
      clientInvoices.map(({ id }) => id),
      [draft.id],
    )
    assert.equal(await readTotal("revenue"), "125.50")
    assert.equal(await readTotal("receivables"), "125.50")

    const fresh = { version: invoice.version }
    const { headers: reader } = await headersFor(
      "cancel-reader",
      Role.SUPERADMIN,
    )
    const { headers: staff } = await headersFor("cancel-staff", Role.STAFF)
    assert.equal((await fetch(invoicePath, { headers: reader })).status, 200)
    for (const denied of [reader, staff, clientHeaders]) {
      assert.equal((await post("cancel", fresh, denied)).status, 403)
    }
    for (const invalid of [{}, { version: -1 }, { version: "1" }]) {
      assert.equal((await post("cancel", invalid)).status, 400)
    }
    assert.equal(await cancelledLogs(), 0)
    assert.equal((await post("cancel", fresh)).status, 200)
    assert.equal((await post("cancel", fresh)).status, 409)
    assert.equal(
      (await post("cancel", { version: fresh.version + 1 })).status,
      409,
    )
    const cancelled = await prisma.invoice.findUniqueOrThrow({
      where: { id: draft.id },
    })
    assert.equal(cancelled.status, "CANCELLED")
    assert.equal(cancelled.version, fresh.version + 1)
    assert.equal(await cancelledLogs(), 1)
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
      reference: "PAY-PARTIAL-1",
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
          reference: "PAY-TOO-MUCH",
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
          reference: "PAY-BAD-PRECISION",
          idempotencyKey: randomUUID(),
        })
      ).status,
      400,
    )
    assert.equal(
      (await send("cancel", { version: invoice.version })).status,
      409,
    )
    const finalPayment = await send("payments", {
      ...input,
      amount: "69.75",
      reference: "PAY-PARTIAL-2",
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
          reference: "PAY-AFTER-SETTLEMENT",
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
  "offline receipts deduplicate across admins and invoices within their payment method",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const account = (name: string, role: Role) =>
      prisma.user.create({
        data: {
          email: `${name}@example.test`,
          passwordHash: "test-only",
          role,
        },
      })
    const admin = await account("receipt-admin", Role.ADMIN)
    const otherAdmin = await account("receipt-other-admin", Role.ADMIN)
    const client = await account("receipt-client", Role.USER)
    const service = await prisma.service.create({
      data: { name: "Receipt verification", description: "Test" },
    })
    const newInvoice = async (number: string) => {
      const request = await prisma.serviceRequest.create({
        data: { clientId: client.id, serviceId: service.id, title: number },
      })
      return prisma.invoice.create({
        data: {
          invoiceNumber: number,
          clientId: client.id,
          requestId: request.id,
          createdById: admin.id,
          description: "Services",
          status: "ISSUED",
          total: "100.00",
          issueDate: new Date("2026-11-01"),
          dueDate: new Date("2099-01-01"),
        },
      })
    }
    const invoice = await newInvoice("RECEIPT-INV-1")
    const otherInvoice = await newInvoice("RECEIPT-INV-2")
    const cash = await prisma.billingPaymentMethod.create({
      data: { label: "Cash" },
    })
    const bank = await prisma.billingPaymentMethod.create({
      data: { label: "Bank" },
    })
    const { token } = await issueSession(admin)
    const { token: otherToken } = await issueSession(otherAdmin)
    const send = (body: object, actorToken = token, invoiceId = invoice.id) =>
      fetch(`${base}/billing/invoices/${invoiceId}/payments`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${actorToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      })
    const input = {
      reference: "RECEIPT-42",
      methodId: cash.id,
      amount: "25.00",
      paidAt: "2026-11-01",
      idempotencyKey: randomUUID(),
    }
    const recorded = await send(input)
    assert.equal(recorded.status, 201)
    const original = (await recorded.json()) as {
      payment: { id: string }
      collected: string
      outstanding: string
    }
    assert.equal(original.collected, "25.00")
    assert.equal(original.outstanding, "75.00")
    for (const retry of [
      await send(input),
      await send({
        ...input,
        reference: " RECEIPT-42 ",
        idempotencyKey: randomUUID(),
      }),
      await send({ ...input, idempotencyKey: randomUUID() }, otherToken),
    ]) {
      assert.equal(retry.status, 200)
      assert.deepEqual(await retry.json(), { ...original, created: false })
    }
    const wrongInvoice = await send(
      { ...input, idempotencyKey: randomUUID() },
      otherToken,
      otherInvoice.id,
    )
    const wrongAmount = await send(
      { ...input, amount: "26.00", idempotencyKey: randomUUID() },
      otherToken,
    )
    for (const conflict of [wrongInvoice, wrongAmount]) {
      assert.equal(conflict.status, 409)
      assert.match(
        ((await conflict.json()) as { error: string }).error,
        /receipt is already recorded on invoice RECEIPT-INV-1/i,
      )
    }
    assert.equal(
      (await send({ ...input, reference: " ", idempotencyKey: randomUUID() }))
        .status,
      400,
    )
    const auditCount = () =>
      prisma.serviceOperationLog.count({
        where: { event: "INVOICE_PAYMENT_RECORDED" },
      })
    assert.equal(await auditCount(), 1)
    assert.equal(await prisma.invoicePayment.count(), 1)
    const invoiceResponse = await fetch(
      `${base}/billing/invoices?id=${invoice.id}`,
      { headers: { Authorization: `Bearer ${token}` } },
    )
    const { rows } = (await invoiceResponse.json()) as {
      rows: { collected: string; outstanding: string; displayStatus: string }[]
    }
    assert.equal(invoiceResponse.status, 200)
    assert.equal(rows[0].collected, "25.00")
    assert.equal(rows[0].outstanding, "75.00")
    assert.equal(rows[0].displayStatus, "PARTIALLY_PAID")
    const collections = await fetch(`${base}/billing/reports/collections`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    assert.equal(collections.status, 200)
    assert.equal(
      ((await collections.json()) as { total: string }).total,
      "25.00",
    )

    // The index also protects existing receipts from direct, concurrent writers.
    await assert.rejects(
      prisma.invoicePayment.create({
        data: {
          invoiceId: otherInvoice.id,
          createdById: otherAdmin.id,
          amount: "25.00",
          paidAt: new Date(input.paidAt),
          methodLabel: cash.label,
          reference: " RECEIPT-42 ",
          idempotencyKey: randomUUID(),
        },
      }),
      { code: "P2002" },
    )
    assert.equal(
      (
        await send({
          ...input,
          reference: "RECEIPT-43",
          idempotencyKey: randomUUID(),
        })
      ).status,
      201,
    )
    assert.equal(
      (
        await send({
          ...input,
          methodId: bank.id,
          idempotencyKey: randomUUID(),
        })
      ).status,
      201,
    )
    assert.equal(await prisma.invoicePayment.count(), 3)
    assert.equal(await auditCount(), 3)

    const settlingReceipt = {
      ...input,
      reference: "RECEIPT-44",
      idempotencyKey: randomUUID(),
    }
    const competing = await Promise.all([
      send(settlingReceipt),
      send({ ...settlingReceipt, idempotencyKey: randomUUID() }, otherToken),
    ])
    assert.deepEqual(competing.map(({ status }) => status).sort(), [200, 201])
    const settled = await send({
      ...settlingReceipt,
      idempotencyKey: randomUUID(),
    })
    assert.equal(settled.status, 200)
    assert.equal(
      ((await settled.json()) as { outstanding: string }).outstanding,
      "0.00",
    )
    assert.equal(await prisma.invoicePayment.count(), 4)
    assert.equal(await auditCount(), 4)

    const legacyKey = randomUUID()
    const legacy = await prisma.invoicePayment.create({
      data: {
        invoiceId: otherInvoice.id,
        createdById: admin.id,
        amount: "15.00",
        paidAt: new Date(input.paidAt),
        idempotencyKey: legacyKey,
      },
    })
    const legacyRetry = await send(
      { amount: "15.00", paidAt: input.paidAt, idempotencyKey: legacyKey },
      token,
      otherInvoice.id,
    )
    assert.equal(legacyRetry.status, 200)
    assert.equal(
      ((await legacyRetry.json()) as { payment: { id: string } }).payment.id,
      legacy.id,
    )
    assert.equal(await auditCount(), 4)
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
      data: { currency: "PHP", amount: "100.01" },
    })
    assert.equal((await apply(invoice.id, payment.id)).status, 409)
    await prisma.workflowPayment.update({
      where: { id: payment.id },
      data: { amount: "40.00" },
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
      idempotencyKey: randomUUID(),
      requestId: request.id,
      description: "Design",
      items: [{ description: "Design", quantity: 1, unitPrice: "100.00" }],
      issueDate: "2026-11-01",
      dueDate: "2026-12-01",
    }
    assert.equal(
      (await send("", "POST", { ...payload, idempotencyKey: undefined }))
        .status,
      400,
    )
    assert.equal(
      (await send("", "POST", { ...payload, idempotencyKey: "invalid" }))
        .status,
      400,
    )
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
    const replay = await send("", "POST", payload)
    assert.equal(replay.status, 200)
    const replayed = (await replay.json()) as { invoice: { id: string } }
    assert.equal(replayed.invoice.id, invoice.id)
    assert.equal(
      (await send("", "POST", { ...payload, description: "Changed" })).status,
      409,
    )
    assert.equal(
      await prisma.serviceOperationLog.count({
        where: { event: "INVOICE_CREATED", subjectId: invoice.id },
      }),
      1,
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
        })
      ).status,
      200,
    )
    const stored = await prisma.invoice.findUniqueOrThrow({
      where: { id: invoice.id },
    })
    assert.equal(stored.total.toFixed(2), "120.50")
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
    const editor = await prisma.user.create({
      data: {
        email: "expense-editor@example.test",
        passwordHash: "test-only",
        role: Role.ADMIN,
      },
    })
    const { token: editorToken } = await issueSession(editor)
    const project = await prisma.project.create({
      data: { name: "Expense project", clientId: admin.id },
    })
    const receiptPdf = Buffer.from(serializePdf(["q\nQ\n"]))
    const replacementPdf = Buffer.from(serializePdf(["q\nQ\n", "q\nQ\n"]))
    const receipt = {
      uploadId: randomUUID(),
      name: "receipt.pdf",
      mimeType: "application/pdf",
      content: receiptPdf.toString("base64"),
    }
    const send = (
      path: string,
      method = "GET",
      body?: object,
      authToken = token,
    ) =>
      fetch(`${base}/billing/expenses${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${authToken}`,
          "Content-Type": "application/json",
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      })
    const data = {
      description: "Cloud service",
      category: "Software",
      amount: "25.50",
      expenseDate: "2026-11-01",
      idempotencyKey: randomUUID(),
    }
    const malformed = await send("", "POST", {
      ...data,
      receipt: {
        ...receipt,
        content: Buffer.from("%PDF-1.4\nInvalid document").toString("base64"),
      },
    })
    assert.equal(malformed.status, 400)
    assert.equal(await prisma.expense.count(), 0)
    assert.equal(await prisma.expenseReceipt.count(), 0)
    assert.equal(await prisma.expenseCreationReceipt.count(), 0)
    assert.equal(
      await prisma.serviceOperationLog.count({
        where: { event: "EXPENSE_CREATED" },
      }),
      0,
    )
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
    const replay = await send("", "POST", {
      ...data,
      projectId: project.id,
      receipt: { ...receipt, uploadId: randomUUID() },
    })
    assert.equal(replay.status, 200)
    assert.equal(
      ((await replay.json()) as { expense: { id: string } }).expense.id,
      expense.id,
    )
    assert.equal(await prisma.expense.count(), 1)
    assert.equal(
      await prisma.serviceOperationLog.count({
        where: { event: "EXPENSE_CREATED", subjectId: expense.id },
      }),
      1,
    )
    assert.equal(
      (
        await send("", "POST", {
          ...data,
          projectId: project.id,
          receipt: {
            ...receipt,
            content: replacementPdf.toString("base64"),
          },
        })
      ).status,
      409,
    )
    const file = await send(`/${expense.id}/receipt`)
    assert.equal(file.status, 200)
    assert.match(file.headers.get("content-disposition") ?? "", /receipt\.pdf/)
    assert.deepEqual(Buffer.from(await file.arrayBuffer()), receiptPdf)
    const projectRows = (await (
      await send(`?projectId=${project.id}`)
    ).json()) as { total: number; rows: { receipt: Record<string, unknown> }[] }
    assert.equal(projectRows.total, 1)
    assert.equal(projectRows.rows[0]?.receipt.name, "receipt.pdf")
    assert.equal("data" in projectRows.rows[0].receipt, false)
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
    const editedResponse = await send(
      `/${expense.id}`,
      "PATCH",
      {
        ...data,
        amount: "30.00",
        version: expense.version,
        receipt: {
          ...receipt,
          uploadId: randomUUID(),
          name: "updated-receipt.pdf",
          content: replacementPdf.toString("base64"),
        },
      },
      editorToken,
    )
    assert.equal(editedResponse.status, 200)
    const { expense: edited } = (await editedResponse.json()) as {
      expense: { version: number }
    }
    assert.equal(edited.version, expense.version + 1)
    const stale = await send(`/${expense.id}`, "DELETE", {
      version: expense.version,
    })
    assert.equal(stale.status, 409)
    assert.deepEqual(await stale.json(), {
      error: "Expense changed; refresh and retry",
    })
    const replacedReceipt = await send(`/${expense.id}/receipt`)
    assert.equal(replacedReceipt.status, 200)
    assert.match(
      replacedReceipt.headers.get("content-disposition") ?? "",
      /updated-receipt\.pdf/,
    )
    assert.deepEqual(
      Buffer.from(await replacedReceipt.arrayBuffer()),
      replacementPdf,
    )
    const refreshed = await prisma.expense.findUniqueOrThrow({
      where: { id: expense.id },
    })
    assert.equal(refreshed.version, edited.version)
    assert.equal(refreshed.amount.toFixed(2), "30.00")
    const deletedEvents = () =>
      prisma.serviceOperationLog.count({
        where: { event: "EXPENSE_DELETED", subjectId: expense.id },
      })
    assert.equal(await deletedEvents(), 0)
    const list = await send("?category=Software&from=2026-11-01&to=2026-11-01")
    const filtered = (await list.json()) as {
      total: number
      summary: { amount: string; topCategory: string | null }
    }
    assert.equal(filtered.total, 1)
    assert.deepEqual(filtered.summary, {
      amount: "30.00",
      topCategory: "Software",
    })
    const report = await fetch(
      `${base}/billing/reports/expense-summary?from=2026-11-01&to=2026-11-01`,
      {
        headers: { Authorization: `Bearer ${token}` },
      },
    )
    assert.equal(report.status, 200)
    assert.equal(((await report.json()) as { total: string }).total, "30.00")
    const overview = await fetch(`${base}/billing/overview`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    assert.equal(overview.status, 200)
    const { totals } = (await overview.json()) as {
      totals: { expenses: string; netCollections: string }
    }
    assert.equal(totals.expenses, "30.00")
    assert.equal(totals.netCollections, "-30.00")
    for (const invalid of [
      undefined,
      {},
      { version: "1" },
      { version: -1 },
      { version: 1.5 },
    ]) {
      assert.equal(
        (await send(`/${expense.id}`, "DELETE", invalid)).status,
        400,
      )
    }
    const reviewed = { version: edited.version }
    await prisma.user.update({
      where: { id: admin.id },
      data: { role: Role.SUPERADMIN },
    })
    assert.equal((await send(`/${expense.id}`, "DELETE", reviewed)).status, 403)
    assert.equal((await send(`/${expense.id}/receipt`)).status, 200)
    for (const role of [Role.STAFF, Role.USER]) {
      await prisma.user.update({ where: { id: admin.id }, data: { role } })
      assert.equal((await send(`/${expense.id}/receipt`)).status, 403)
      assert.equal(
        (await send(`/${expense.id}`, "DELETE", reviewed)).status,
        403,
      )
    }
    await prisma.user.update({
      where: { id: admin.id },
      data: { role: Role.ADMIN },
    })
    assert.equal((await send(`/${expense.id}`, "DELETE", reviewed)).status, 200)
    assert.equal((await send(`/${expense.id}`, "DELETE", reviewed)).status, 404)
    assert.equal((await send(`/${expense.id}/receipt`)).status, 404)
    assert.equal(await deletedEvents(), 1)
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
      idempotencyKey: randomUUID(),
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
          reference: "SETTINGS-CASH-001",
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
