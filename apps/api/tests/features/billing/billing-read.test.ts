import assert from "node:assert/strict"
import { test } from "node:test"
import { Prisma, Role } from "../../../src/generated/prisma/client.js"
import { invoiceSummary } from "../../../src/features/billing/billing-summary.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { startPgliteApp } from "../../support/pglite-app.js"

test(
  "invoice filters use all matching records and preserve summary totals",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await prisma.user.create({
      data: {
        email: "invoice-filter-admin@example.test",
        passwordHash: "test-only",
        role: Role.ADMIN,
      },
    })
    const client = await prisma.user.create({
      data: {
        email: "invoice-filter-client@example.test",
        passwordHash: "test-only",
        role: Role.USER,
      },
    })
    const service = await prisma.service.create({
      data: { name: "Invoice filter service", description: "Test" },
    })
    const request = await prisma.serviceRequest.create({
      data: { clientId: client.id, serviceId: service.id, title: "Request" },
    })
    await prisma.invoice.create({
      data: {
        invoiceNumber: "FILTER-1",
        clientId: client.id,
        requestId: request.id,
        description: "Test",
        total: "100.00",
        issueDate: new Date("2020-01-01"),
        dueDate: new Date("2020-02-01"),
        createdById: admin.id,
        status: "ISSUED",
      },
    })
    await prisma.invoice.create({
      data: {
        invoiceNumber: "FILTER-2",
        clientId: client.id,
        requestId: request.id,
        description: "Draft",
        total: "30.00",
        issueDate: new Date("2020-01-01"),
        dueDate: new Date("2020-02-01"),
        createdById: admin.id,
        status: "DRAFT",
      },
    })
    const { token } = await issueSession(admin)
    const headers = { Authorization: `Bearer ${token}` }
    const rows = await fetch(
      `${base}/billing/invoices?status=OVERDUE&clientId=${client.id}&due=PAST`,
      { headers },
    )
    assert.equal(rows.status, 200)
    const result = (await rows.json()) as {
      total: number
      rows: { invoiceNumber: string }[]
    }
    assert.equal(result.total, 1)
    assert.equal(result.rows[0]?.invoiceNumber, "FILTER-1")
    const overview = await fetch(`${base}/billing/overview`, { headers })
    const data = (await overview.json()) as {
      totals: { invoiced: string; outstanding: string; overdue: string }
    }
    assert.deepEqual(
      [data.totals.invoiced, data.totals.outstanding, data.totals.overdue],
      ["100.00", "100.00", "100.00"],
    )
  },
)

test(
  "billing invoice list is restricted to Admin and Superadmin",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const user = await prisma.user.create({
      data: {
        email: "billing-api@example.test",
        passwordHash: "test-only",
        role: Role.ADMIN,
      },
    })
    const { token } = await issueSession(user)
    const list = () =>
      fetch(`${base}/billing/invoices`, {
        headers: { Authorization: `Bearer ${token}` },
      })
    for (const [role, expected] of [
      [Role.ADMIN, 200],
      [Role.SUPERADMIN, 200],
      [Role.STAFF, 403],
      [Role.USER, 403],
    ] as const) {
      await prisma.user.update({ where: { id: user.id }, data: { role } })
      const response = await list()
      assert.equal(response.status, expected, role)
      const report = await fetch(
        `${base}/billing/reports/revenue/dashboard?from=2026-01-01&to=2026-12-31`,
        { headers: { Authorization: `Bearer ${token}` } },
      )
      assert.equal(report.status, expected, `report ${role}`)
      const csv = await fetch(`${base}/billing/reports/revenue/export`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      assert.equal(csv.status, expected, `export ${role}`)
      if (expected === 200)
        assert.deepEqual(await response.json(), {
          rows: [],
          total: 0,
          page: 1,
          pageSize: 10,
        })
    }
  },
)

test(
  "invoice list returns persisted amounts and supports search",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await prisma.user.create({
      data: {
        email: "billing-admin@example.test",
        passwordHash: "test-only",
        role: Role.ADMIN,
      },
    })
    const client = await prisma.user.create({
      data: {
        email: "billing-client@example.test",
        passwordHash: "test-only",
        fullName: "Example Client",
        role: Role.USER,
      },
    })
    const service = await prisma.service.create({
      data: { name: "Billing Test Service", description: "Test service" },
    })
    const request = await prisma.serviceRequest.create({
      data: {
        clientId: client.id,
        serviceId: service.id,
        title: "Example Request",
      },
    })
    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber: "INV-TEST-001",
        clientId: client.id,
        requestId: request.id,
        description: "Test engagement",
        total: "100.00",
        issueDate: new Date("2026-01-01T00:00:00Z"),
        dueDate: new Date("2099-01-01T00:00:00Z"),
        createdById: admin.id,
        status: "ISSUED",
      },
    })
    await prisma.invoicePayment.create({
      data: {
        invoiceId: invoice.id,
        amount: "25.50",
        paidAt: new Date(),
        createdById: admin.id,
        idempotencyKey: "d61ba021-8fe6-41f2-831b-86ac4d7fb413",
      },
    })
    const { token } = await issueSession(admin)
    const response = await fetch(`${base}/billing/invoices?search=INV-TEST`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    assert.equal(response.status, 200)
    const body = (await response.json()) as {
      total: number
      rows: {
        total: string
        collected: string
        outstanding: string
        displayStatus: string
        client: { fullName: string }
        request: { title: string }
      }[]
    }
    assert.equal(body.total, 1)
    assert.equal(body.rows[0].total, "100.00")
    assert.equal(body.rows[0].collected, "25.50")
    assert.equal(body.rows[0].outstanding, "74.50")
    assert.equal(body.rows[0].displayStatus, "PARTIALLY_PAID")
    assert.equal(body.rows[0].client.fullName, "Example Client")
    assert.equal(body.rows[0].request.title, "Example Request")
    for (const [search, total] of [
      ["example client", 1],
      ["billing-client@", 1],
      ["someone else", 0],
    ] as const) {
      const byClient = await fetch(
        `${base}/billing/invoices?${new URLSearchParams({ search })}`,
        { headers: { Authorization: `Bearer ${token}` } },
      )
      assert.equal(
        ((await byClient.json()) as { total: number }).total,
        total,
        search,
      )
    }
  },
)

test(
  "clients read only their own issued invoices",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await prisma.user.create({
      data: {
        email: "client-billing-admin@example.test",
        passwordHash: "test-only",
        role: Role.ADMIN,
      },
    })
    const client = await prisma.user.create({
      data: {
        email: "client-billing-a@example.test",
        passwordHash: "test-only",
        role: Role.USER,
      },
    })
    const other = await prisma.user.create({
      data: {
        email: "client-billing-b@example.test",
        passwordHash: "test-only",
        role: Role.USER,
      },
    })
    const service = await prisma.service.create({
      data: { name: "Client Billing Service", description: "Test" },
    })
    const first = await prisma.serviceRequest.create({
      data: { clientId: client.id, serviceId: service.id, title: "First" },
    })
    const second = await prisma.serviceRequest.create({
      data: { clientId: other.id, serviceId: service.id, title: "Second" },
    })
    const common = {
      description: "Work",
      total: "100.00",
      issueDate: new Date("2026-01-01"),
      dueDate: new Date("2099-01-01"),
      createdById: admin.id,
    }
    await prisma.invoice.create({
      data: {
        ...common,
        invoiceNumber: "CLIENT-ISSUED",
        clientId: client.id,
        requestId: first.id,
        status: "ISSUED",
      },
    })
    await prisma.invoice.create({
      data: {
        ...common,
        invoiceNumber: "CLIENT-DRAFT",
        clientId: client.id,
        requestId: first.id,
      },
    })
    await prisma.invoice.create({
      data: {
        ...common,
        invoiceNumber: "OTHER-ISSUED",
        clientId: other.id,
        requestId: second.id,
        status: "ISSUED",
      },
    })
    const { token } = await issueSession(client)
    const response = await fetch(`${base}/request-workflows/billing/invoices`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    assert.equal(response.status, 200)
    const data = (await response.json()) as {
      invoiceNumber: string
      outstanding: string
    }[]
    assert.deepEqual(
      data.map((row) => row.invoiceNumber),
      ["CLIENT-ISSUED"],
    )
    assert.equal(data[0].outstanding, "100.00")
    const issued = await prisma.invoice.findUniqueOrThrow({
      where: { invoiceNumber: "CLIENT-ISSUED" },
    })
    await prisma.invoice.update({
      where: { id: issued.id },
      data: {
        issuedSnapshot: {
          description: "Original work",
          paymentTerms: "Pay within 30 days",
        },
      },
    })
    const path = `${base}/request-workflows/billing/invoices`
    const headers = { Authorization: `Bearer ${token}` }
    const beforePayment = await fetch(`${path}/${issued.id}/pdf`, { headers })
    assert.equal(beforePayment.status, 200)
    const issuedBytes = await beforePayment.text()
    const recordedPayment = await prisma.invoicePayment.create({
      data: {
        invoiceId: issued.id,
        amount: "25.50",
        paidAt: new Date("2026-01-05"),
        methodLabel: "Bank transfer",
        reference: "REF-1",
        createdById: admin.id,
        idempotencyKey: "b941aa04-d492-4fc2-a110-d8a5461368dd",
      },
    })
    const detail = await fetch(`${path}/${issued.id}`, { headers })
    assert.equal(detail.status, 200)
    const invoice = (await detail.json()) as {
      description: string
      outstanding: string
      payments: unknown[]
    }
    assert.equal(invoice.description, "Original work")
    assert.equal(invoice.outstanding, "74.50")
    assert.deepEqual(invoice.payments, [
      {
        id: recordedPayment.id,
        amount: "25.50",
        paidAt: "2026-01-05",
        source: "Invoice payment",
        method: "Bank transfer",
        reference: "REF-1",
      },
    ])
    const pdf = await fetch(`${path}/${issued.id}/pdf`, { headers })
    assert.equal(pdf.status, 200)
    assert.match(pdf.headers.get("content-type") ?? "", /application\/pdf/)
    assert.match(
      pdf.headers.get("content-disposition") ?? "",
      /CLIENT-ISSUED\.pdf/,
    )
    const content = await pdf.text()
    assert.match(content, /^%PDF-/)
    assert.match(content, /Original work/)
    assert.match(content, /Pay within 30 days/)
    assert.equal(content, issuedBytes)
    assert.match(content, /Balance due at issue/)
    assert.match(content, /PHP 100\.00/)
    assert.doesNotMatch(content, /REF-1|PHP 74\.50/)
    await prisma.invoicePayment.create({
      data: {
        invoiceId: issued.id,
        amount: "74.50",
        paidAt: new Date("2026-01-06"),
        createdById: admin.id,
        idempotencyKey: "a941aa04-d492-4fc2-a110-d8a5461368dd",
      },
    })
    assert.equal(
      await (await fetch(`${path}/${issued.id}/pdf`, { headers })).text(),
      issuedBytes,
    )
    for (const invoiceNumber of ["CLIENT-DRAFT", "OTHER-ISSUED"]) {
      const hidden = await prisma.invoice.findUniqueOrThrow({
        where: { invoiceNumber },
      })
      assert.equal(
        (await fetch(`${path}/${hidden.id}`, { headers })).status,
        404,
      )
      assert.equal(
        (await fetch(`${path}/${hidden.id}/pdf`, { headers })).status,
        404,
      )
    }
    assert.equal(
      (await fetch(`${base}/billing/invoices/${issued.id}/pdf`, { headers }))
        .status,
      403,
    )
    const adminSession = await issueSession(admin)
    assert.equal(
      (
        await fetch(`${base}/billing/invoices/${issued.id}/pdf`, {
          headers: { Authorization: `Bearer ${adminSession.token}` },
        })
      ).status,
      200,
    )
    await prisma.user.update({
      where: { id: admin.id },
      data: { role: Role.SUPERADMIN },
    })
    const superSession = await issueSession({ ...admin, role: Role.SUPERADMIN })
    const superHeaders = { Authorization: `Bearer ${superSession.token}` }
    const superPdf = await fetch(`${base}/billing/invoices/${issued.id}/pdf`, {
      headers: superHeaders,
    })
    assert.equal(superPdf.status, 200)
    assert.equal(await superPdf.text(), issuedBytes)
    const draft = await prisma.invoice.findUniqueOrThrow({
      where: { invoiceNumber: "CLIENT-DRAFT" },
    })
    const draftPdf = await fetch(`${base}/billing/invoices/${draft.id}/pdf`, {
      headers: superHeaders,
    })
    assert.equal(draftPdf.status, 200)
    assert.match(await draftPdf.text(), /DRAFT INVOICE/)
  },
)

test(
  "payments list keeps commencement and manual collections distinct",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await prisma.user.create({
      data: {
        email: "payments-admin@example.test",
        passwordHash: "test-only",
        role: Role.ADMIN,
      },
    })
    const client = await prisma.user.create({
      data: {
        email: "payments-client@example.test",
        passwordHash: "test-only",
        fullName: "Payments Client",
        role: Role.USER,
      },
    })
    const service = await prisma.service.create({
      data: { name: "Payments Service", description: "Test" },
    })
    const request = await prisma.serviceRequest.create({
      data: {
        clientId: client.id,
        serviceId: service.id,
        title: "Work",
        workflow: { create: {} },
      },
    })
    const workflow = await prisma.workflowPayment.create({
      data: {
        requestId: request.id,
        amount: "30.00",
        currency: "PHP",
        status: "VERIFIED",
        verifiedById: admin.id,
        verifiedAt: new Date("2026-11-01"),
      },
    })
    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber: "PAY-1",
        clientId: client.id,
        requestId: request.id,
        workflowPaymentId: workflow.id,
        description: "Work",
        total: "100.00",
        issueDate: new Date("2026-01-01"),
        dueDate: new Date("2099-01-01"),
        createdById: admin.id,
        status: "ISSUED",
      },
    })
    await prisma.invoicePayment.create({
      data: {
        invoiceId: invoice.id,
        amount: "25.00",
        paidAt: new Date("2026-11-02"),
        xenditReference: "py-invoice-fixture",
        reference: "py-invoice-fixture",
        createdById: admin.id,
        idempotencyKey: "3e6d6842-17bf-4ef0-9d41-8b13e9ec797b",
      },
    })
    const { token } = await issueSession(admin)
    const fetchPayments = (query = "") =>
      fetch(`${base}/billing/payments${query}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
    const adminHeaders = { Authorization: `Bearer ${token}` }
    const invoicePayment = await prisma.invoicePayment.findFirstOrThrow({
      where: { invoiceId: invoice.id, amount: { gt: 0 } },
    })
    const invoiceAck = await fetch(
      `${base}/billing/invoices/${invoice.id}/payments/${invoicePayment.id}/acknowledgment`,
      { headers: adminHeaders },
    )
    assert.equal(invoiceAck.status, 200)
    assert.match(
      await invoiceAck.text(),
      /Original received amount: PHP 25,000\.00|Original received amount: PHP 25\.00/,
    )
    await prisma.invoiceCheckout.create({
      data: {
        invoiceId: invoice.id,
        reference: "LIVE-EXCEPTION-FIXTURE",
        amount: "10.00",
        currency: "PHP",
        status: "EXCEPTION",
        isTest: false,
        expiresAt: new Date("2099-01-01"),
      },
    })
    const liveReconciliation = await fetch(
      `${base}/billing/payments/reconciliation?filter=exceptions`,
      { headers: adminHeaders },
    )
    assert.equal(liveReconciliation.status, 200)
    assert.equal(
      (
        (await liveReconciliation.json()) as {
          rows: { reference: string; isTest: boolean }[]
        }
      ).rows.some(
        (row) => row.reference === "LIVE-EXCEPTION-FIXTURE" && !row.isTest,
      ),
      true,
    )
    const evidencePath = `${base}/billing/invoices/${invoice.id}/payment-evidence`
    const emptyAck = await fetch(`${evidencePath}/acknowledgment`, {
      headers: adminHeaders,
    })
    assert.equal(emptyAck.status, 200)
    assert.match(await emptyAck.text(), /PAYMENT ACKNOWLEDGMENT/)
    assert.deepEqual(
      await (await fetch(evidencePath, { headers: adminHeaders })).json(),
      { file: null, sandbox: false, quotation: null },
    )
    const file = await prisma.workflowFile.create({
      data: {
        requestId: request.id,
        uploaderId: client.id,
        uploadId: "a612bc35-e5f1-4dc9-8cd1-6df7352715ab",
        name: "payment-proof.txt",
        mimeType: "text/plain",
        size: 5,
        sha256: "a".repeat(64),
        data: Buffer.from("proof"),
        clientVisible: true,
      },
    })
    await prisma.workflowPayment.update({
      where: { id: workflow.id },
      data: { proofFileId: file.id },
    })
    const paymentEvidencePath = `${base}/billing/payments/${workflow.id}/evidence`
    assert.deepEqual(
      await (
        await fetch(paymentEvidencePath, { headers: adminHeaders })
      ).json(),
      {
        file: { name: file.name, mimeType: file.mimeType },
        sandbox: false,
        quotation: null,
      },
    )
    assert.equal(
      await (
        await fetch(`${evidencePath}/file`, { headers: adminHeaders })
      ).text(),
      "proof",
    )
    assert.equal(
      await (
        await fetch(`${paymentEvidencePath}/file`, { headers: adminHeaders })
      ).text(),
      "proof",
    )
    const superadmin = await prisma.user.create({
      data: {
        email: "evidence-super@example.test",
        passwordHash: "test-only",
        role: Role.SUPERADMIN,
      },
    })
    const superSession = await issueSession(superadmin)
    assert.equal(
      (
        await fetch(`${evidencePath}/acknowledgment`, {
          headers: { Authorization: `Bearer ${superSession.token}` },
        })
      ).status,
      200,
    )
    assert.equal(
      (
        await fetch(`${evidencePath}/file`, {
          headers: { Authorization: `Bearer ${superSession.token}` },
        })
      ).status,
      200,
    )
    const clientSession = await issueSession(client)
    const clientHeaders = { Authorization: `Bearer ${clientSession.token}` }
    assert.equal(
      (
        await fetch(
          `${base}/request-workflows/billing/invoices/${invoice.id}/payments/${invoicePayment.id}/acknowledgment`,
          { headers: clientHeaders },
        )
      ).status,
      200,
    )
    assert.equal(
      (
        await fetch(
          `${base}/request-workflows/billing/invoices/${invoice.id}/payment-acknowledgment`,
          { headers: clientHeaders },
        )
      ).status,
      200,
    )
    const clientDetail = await fetch(
      `${base}/request-workflows/billing/invoices/${invoice.id}`,
      { headers: clientHeaders },
    )
    assert.equal(clientDetail.status, 200)
    assert.equal(
      (
        (await clientDetail.json()) as {
          paymentEvidence: { file: { id: string } }
        }
      ).paymentEvidence.file.id,
      file.id,
    )
    assert.equal(
      await (
        await fetch(
          `${base}/request-workflows/${request.id}/files/${file.id}`,
          { headers: clientHeaders },
        )
      ).text(),
      "proof",
    )
    const other = await prisma.user.create({
      data: {
        email: "evidence-other@example.test",
        passwordHash: "test-only",
        role: Role.USER,
      },
    })
    const otherSession = await issueSession(other)
    const otherHeaders = { Authorization: `Bearer ${otherSession.token}` }
    assert.equal(
      (
        await fetch(
          `${base}/request-workflows/billing/invoices/${invoice.id}/payments/${invoicePayment.id}/acknowledgment`,
          { headers: otherHeaders },
        )
      ).status,
      404,
    )
    assert.equal(
      (
        await fetch(
          `${base}/request-workflows/billing/invoices/${invoice.id}/payment-acknowledgment`,
          { headers: otherHeaders },
        )
      ).status,
      404,
    )
    assert.equal(
      (
        await fetch(
          `${base}/request-workflows/billing/invoices/${invoice.id}`,
          { headers: otherHeaders },
        )
      ).status,
      404,
    )
    assert.equal(
      (
        await fetch(
          `${base}/request-workflows/${request.id}/files/${file.id}`,
          { headers: otherHeaders },
        )
      ).status,
      404,
    )
    assert.equal(
      (await fetch(`${paymentEvidencePath}/file`, { headers: otherHeaders }))
        .status,
      403,
    )
    await prisma.workflowFile.update({
      where: { id: file.id },
      data: { clientVisible: false },
    })
    const hiddenDetail = await fetch(
      `${base}/request-workflows/billing/invoices/${invoice.id}`,
      { headers: clientHeaders },
    )
    assert.equal(
      ((await hiddenDetail.json()) as { paymentEvidence: unknown })
        .paymentEvidence,
      null,
    )
    assert.equal(
      (
        await fetch(
          `${base}/request-workflows/${request.id}/files/${file.id}`,
          { headers: clientHeaders },
        )
      ).status,
      404,
    )
    await prisma.workflowFile.update({
      where: { id: file.id },
      data: { clientVisible: true },
    })
    await prisma.workflowPayment.update({
      where: { id: workflow.id },
      data: { isTest: true },
    })
    const testAck = await fetch(`${paymentEvidencePath}/acknowledgment`, {
      headers: adminHeaders,
    })
    assert.match(await testAck.text(), /TEST DOCUMENT - NOT A LIVE PAYMENT/)
    assert.equal(
      (
        (await (
          await fetch(paymentEvidencePath, { headers: adminHeaders })
        ).json()) as { sandbox: boolean }
      ).sandbox,
      true,
    )
    await prisma.workflowPayment.update({
      where: { id: workflow.id },
      data: { isTest: false },
    })
    await prisma.workflowPayment.update({
      where: { id: workflow.id },
      data: { status: "PENDING" },
    })
    assert.equal(
      (
        await fetch(`${paymentEvidencePath}/acknowledgment`, {
          headers: adminHeaders,
        })
      ).status,
      404,
    )
    await prisma.workflowPayment.update({
      where: { id: workflow.id },
      data: { status: "VERIFIED" },
    })
    const response = await fetchPayments("?search=Payments%20Client")
    assert.equal(response.status, 200)
    const result = (await response.json()) as {
      total: number
      rows: { source: string; amount: string; invoiceNumber: string }[]
    }
    assert.equal(result.total, 2)
    assert.deepEqual(
      result.rows.map((row) => row.source),
      ["INVOICE", "COMMENCEMENT"],
    )
    assert.deepEqual(
      result.rows.map((row) => row.amount),
      ["25.00", "30.00"],
    )
    const filtered = await fetchPayments("?source=COMMENCEMENT")
    assert.equal(((await filtered.json()) as { total: number }).total, 1)
    assert.equal(
      (
        (await (
          await fetchPayments("?allocation=ALLOCATED&status=RECORDED")
        ).json()) as { total: number }
      ).total,
      1,
    )
    assert.equal(
      (
        (await (await fetchPayments("?allocation=UNALLOCATED")).json()) as {
          total: number
        }
      ).total,
      0,
    )
    assert.equal((await fetchPayments("?status=INVALID")).status, 400)
    const summary = await fetch(`${base}/billing/payments/summary`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    assert.deepEqual(await summary.json(), {
      collected: "55.00",
      allocated: "55.00",
      unallocated: "0.00",
    })

    // Xendit refunds: a negative invoice payment, and a refund of its own for
    // a commencement payment.
    const refund = await prisma.invoicePayment.create({
      data: {
        invoiceId: invoice.id,
        amount: "-10.00",
        xenditReference: "rfd-invoice",
        reference: "py-invoice-fixture/rfd-invoice",
        paidAt: new Date("2026-11-03"),
        createdById: admin.id,
        idempotencyKey: "0f0c0dd1-9d0c-4b52-8a44-0c6a0a3a5f0e",
      },
    })
    await prisma.workflowPayment.update({
      where: { id: workflow.id },
      data: { refundedAmount: "5.00" },
    })
    await prisma.workflowPaymentRefund.create({
      data: {
        id: "rfd-commencement",
        paymentId: workflow.id,
        amount: "5.00",
        refundedAt: new Date("2026-11-04T04:00:00Z"),
      },
    })
    const refundedInvoiceAck = await fetch(
      `${base}/billing/payments/${invoicePayment.id}/invoice-acknowledgment`,
      { headers: adminHeaders },
    )
    const refundedInvoicePdf = await refundedInvoiceAck.text()
    assert.match(refundedInvoicePdf, /Original received amount: PHP 25\.00/)
    assert.match(refundedInvoicePdf, /Refund 2026-11-03: PHP 10\.00/)
    assert.equal(
      await (
        await fetch(`${paymentEvidencePath}/file`, { headers: adminHeaders })
      ).text(),
      "proof",
    )
    const refunds = (await (
      await fetchPayments("?status=REFUNDED")
    ).json()) as { rows: { id: string; amount: string; status: string }[] }
    assert.deepEqual(
      refunds.rows.map(({ id, amount, status }) => [id, amount, status]),
      [[refund.id, "-10.00", "REFUNDED"]],
    )
    const report = async (source: string) => {
      const response = await fetch(
        `${base}/billing/reports/collections/dashboard?${new URLSearchParams({ source })}`,
        { headers: { Authorization: `Bearer ${token}` } },
      )
      assert.equal(response.status, 200)
      return (
        (await response.json()) as {
          rows: { id: string; paymentId?: string; cells: string[] }[]
        }
      ).rows.map(({ id, paymentId, cells }) => [
        id,
        paymentId,
        cells[4],
        cells[7],
      ])
    }
    assert.deepEqual(await report("Invoice refund"), [
      ["manual-" + refund.id, undefined, "-10.00", "Refunded"],
    ])
    // The refund row opens the payment it belongs to.
    assert.deepEqual(await report("Commencement refund"), [
      ["rfd-commencement", "workflow-" + workflow.id, "-5.00", "Refunded"],
    ])
    assert.equal((await report("Invoice payment")).length, 1)
    assert.equal((await report("")).length, 4)
    const legacyRequest = await prisma.serviceRequest.create({
      data: {
        clientId: client.id,
        serviceId: service.id,
        title: "Legacy test",
        workflow: { create: {} },
      },
    })
    const legacy = await prisma.workflowPayment.create({
      data: {
        requestId: legacyRequest.id,
        amount: "500.00",
        refundedAmount: "5.00",
        currency: "PHP",
        status: "VERIFIED",
        reference: "XENDIT-SANDBOX-LEGACY",
        isTest: false,
      },
    })
    await prisma.workflowPaymentRefund.create({
      data: {
        id: "rfd-legacy-test",
        paymentId: legacy.id,
        amount: "5.00",
        refundedAt: new Date("2026-11-04T04:00:00Z"),
      },
    })
    assert.deepEqual(await report("Commencement refund"), [
      ["rfd-commencement", "workflow-" + workflow.id, "-5.00", "Refunded"],
    ])
  },
)

test(
  "finance overview excludes drafts and counts each collection once",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await prisma.user.create({
      data: {
        email: "overview-admin@example.test",
        passwordHash: "test-only",
        role: Role.ADMIN,
      },
    })
    const client = await prisma.user.create({
      data: {
        email: "overview-client@example.test",
        passwordHash: "test-only",
        role: Role.USER,
      },
    })
    const service = await prisma.service.create({
      data: { name: "Overview Service", description: "Test" },
    })
    const first = await prisma.serviceRequest.create({
      data: {
        clientId: client.id,
        serviceId: service.id,
        title: "First",
        workflow: { create: {} },
      },
    })
    const second = await prisma.serviceRequest.create({
      data: {
        clientId: client.id,
        serviceId: service.id,
        title: "Second",
        workflow: { create: {} },
      },
    })
    const sandboxRequest = await prisma.serviceRequest.create({
      data: {
        clientId: client.id,
        serviceId: service.id,
        title: "Sandbox",
        workflow: { create: {} },
      },
    })
    const sandbox = await prisma.workflowPayment.create({
      data: {
        requestId: sandboxRequest.id,
        amount: "500.00",
        currency: "PHP",
        status: "VERIFIED",
        reference: "XENDIT-SANDBOX-EXAMPLE",
      },
    })
    const workflow = await prisma.workflowPayment.create({
      data: {
        requestId: first.id,
        amount: "20.00",
        currency: "PHP",
        status: "VERIFIED",
        verifiedById: admin.id,
        verifiedAt: new Date(),
      },
    })
    await prisma.workflowPayment.create({
      data: {
        requestId: second.id,
        amount: "15.00",
        currency: "PHP",
        status: "VERIFIED",
        verifiedById: admin.id,
        verifiedAt: new Date(),
      },
    })
    const baseData = {
      clientId: client.id,
      requestId: first.id,
      description: "Work",
      issueDate: new Date("2020-01-01"),
      dueDate: new Date("2020-02-01"),
      createdById: admin.id,
    }
    const issued = await prisma.invoice.create({
      data: {
        ...baseData,
        invoiceNumber: "OV-ISSUED",
        total: "100.00",
        status: "ISSUED",
        workflowPaymentId: workflow.id,
      },
    })
    await prisma.invoice.create({
      data: {
        ...baseData,
        requestId: sandboxRequest.id,
        invoiceNumber: "OV-SANDBOX",
        total: "50.00",
        status: "ISSUED",
        workflowPaymentId: sandbox.id,
      },
    })
    await prisma.invoice.create({
      data: { ...baseData, invoiceNumber: "OV-DRAFT", total: "900.00" },
    })
    await prisma.invoice.create({
      data: {
        ...baseData,
        invoiceNumber: "OV-CANCELLED",
        total: "800.00",
        status: "CANCELLED",
      },
    })
    await prisma.invoicePayment.create({
      data: {
        invoiceId: issued.id,
        amount: "10.00",
        paidAt: new Date(),
        createdById: admin.id,
        idempotencyKey: "9d804d07-11a1-45a2-9999-4d5bf2e99897",
      },
    })
    await prisma.expense.create({
      data: {
        description: "Overview hosting",
        category: "Hosting",
        amount: "5.25",
        expenseDate: new Date(),
        createdById: admin.id,
      },
    })
    const { token } = await issueSession(admin)
    const response = await fetch(`${base}/billing/overview`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    assert.equal(response.status, 200)
    const data = (await response.json()) as {
      totals: {
        invoiced: string
        collected: string
        outstanding: string
        overdue: string
      }
      unallocated: unknown[]
      aging: string[]
      activity: { type: string }[]
      performance: {
        month: string
        billed: string
        collections: string
        expenses: string
        netCollections: string
      }[]
      topClients: { id: string; clientName: string; balance: string }[]
      outstandingInvoices: { daysLate: number }[]
    }
    assert.deepEqual(data.totals, {
      invoiced: "150.00",
      collected: "45.00",
      outstanding: "120.00",
      overdue: "120.00",
      current: "0.00",
      unallocated: "15.00",
      expenses: "5.25",
      netCollections: "39.75",
      monthlyExpenses: "5.25",
    })
    const paymentSummary = await fetch(`${base}/billing/payments/summary`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    assert.deepEqual(await paymentSummary.json(), {
      collected: "45.00",
      allocated: "30.00",
      unallocated: "15.00",
    })
    const testPayments = await fetch(`${base}/billing/payments?status=TEST`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    assert.equal(((await testPayments.json()) as { total: number }).total, 1)
    assert.equal(data.unallocated.length, 1)
    assert.deepEqual(data.aging, ["0.00", "0.00", "0.00", "120.00"])
    assert.ok(data.activity.some((row) => row.type === "Expense"))
    assert.ok(data.activity.some((row) => row.type === "Invoice"))
    assert.ok(data.activity.some((row) => row.type === "Payment"))
    assert.equal(data.performance.at(-1)?.collections, "45.00")
    assert.equal(data.performance.at(-1)?.expenses, "5.25")
    assert.equal(data.performance.at(-1)?.netCollections, "39.75")
    assert.deepEqual(data.topClients, [
      { id: client.id, clientName: client.email, balance: "120.00" },
    ])
    assert.ok(data.outstandingInvoices.every((row) => row.daysLate > 90))
    const exported = await fetch(`${base}/billing/overview/export?months=3`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    assert.equal(exported.status, 200)
    assert.match(
      exported.headers.get("content-disposition") ?? "",
      /converyn-billing-overview\.csv/,
    )
    const csv = await exported.text()
    assert.match(csv, /"Outstanding receivables","","120\.00"/)
    assert.equal(
      csv
        .split("\r\n")
        .filter((row) => row.startsWith('"Financial performance"')).length,
      6,
    )
    assert.equal(
      (
        await fetch(`${base}/billing/overview/export?months=12`, {
          headers: { Authorization: `Bearer ${token}` },
        })
      ).status,
      400,
    )
    const clientSession = await issueSession(client)
    assert.equal(
      (
        await fetch(`${base}/billing/overview/export`, {
          headers: { Authorization: `Bearer ${clientSession.token}` },
        })
      ).status,
      403,
    )
  },
)

test(
  "finance reports aggregate actual issued invoices, collections and expenses by date",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const admin = await prisma.user.create({
      data: {
        email: "report-admin@example.test",
        passwordHash: "test-only",
        role: Role.ADMIN,
      },
    })
    const client = await prisma.user.create({
      data: {
        email: "report-client@example.test",
        passwordHash: "test-only",
        role: Role.USER,
      },
    })
    const service = await prisma.service.create({
      data: { name: "Report Service", description: "Test" },
    })
    const request = await prisma.serviceRequest.create({
      data: {
        clientId: client.id,
        serviceId: service.id,
        title: "Work",
        workflow: { create: {} },
      },
    })
    const data = {
      clientId: client.id,
      requestId: request.id,
      description: "Work",
      issueDate: new Date("2026-11-01"),
      dueDate: new Date("2099-01-01"),
      createdById: admin.id,
    }
    const invoice = await prisma.invoice.create({
      data: {
        ...data,
        invoiceNumber: "REPORT-ISSUED",
        total: "100.00",
        status: "ISSUED",
      },
    })
    await prisma.invoice.create({
      data: { ...data, invoiceNumber: "REPORT-DRAFT", total: "900.00" },
    })
    await prisma.invoicePayment.create({
      data: {
        invoiceId: invoice.id,
        amount: "25.00",
        paidAt: new Date("2026-11-10"),
        createdById: admin.id,
        idempotencyKey: "67385a28-bb31-4812-9818-1142bd2c69ab",
      },
    })
    await prisma.expense.create({
      data: {
        description: "Service fee",
        category: "Software",
        amount: "10.00",
        expenseDate: new Date("2026-11-10"),
        createdById: admin.id,
      },
    })
    await prisma.workflowPayment.create({
      data: {
        requestId: request.id,
        amount: "5.00",
        currency: "PHP",
        status: "VERIFIED",
        verifiedById: admin.id,
        verifiedAt: new Date("2026-10-31T16:00:00Z"),
      },
    })
    const sandboxRequest = await prisma.serviceRequest.create({
      data: {
        clientId: client.id,
        serviceId: service.id,
        title: "Sandbox report",
        workflow: { create: {} },
      },
    })
    const legacyReportPayment = await prisma.workflowPayment.create({
      data: {
        requestId: sandboxRequest.id,
        amount: "500.00",
        currency: "PHP",
        status: "VERIFIED",
        reference: "XENDIT-SANDBOX-EXAMPLE",
        verifiedAt: new Date("2026-11-05T00:00:00Z"),
      },
    })
    await prisma.workflowPaymentRefund.create({
      data: {
        id: "rfd-report-sandbox",
        paymentId: legacyReportPayment.id,
        amount: "5.00",
        refundedAt: new Date("2026-11-05T00:00:00Z"),
      },
    })
    const { token } = await issueSession(admin)
    const get = async (kind: string) => {
      const response = await fetch(
        `${base}/billing/reports/${kind}?from=2026-11-01&to=2026-11-30`,
        { headers: { Authorization: `Bearer ${token}` } },
      )
      assert.equal(response.status, 200)
      return response.json() as Promise<{ total: string }>
    }
    assert.equal((await get("revenue")).total, "100.00")
    assert.equal((await get("collections")).total, "30.00")
    assert.equal((await get("expense-summary")).total, "10.00")
    const dashboard = async (
      kind: string,
      dates = "from=2026-11-01&to=2026-11-30",
    ) => {
      const response = await fetch(
        `${base}/billing/reports/${kind}/dashboard?${dates}`,
        { headers: { Authorization: `Bearer ${token}` } },
      )
      assert.equal(response.status, 200)
      return response.json() as Promise<{
        metrics: { label: string; value: string }[]
        total: number
        rows: { cells: string[] }[]
        chart: { first: string; second: string }[]
        breakdown: { label: string; value: string }[]
      }>
    }
    const revenue = await dashboard("revenue")
    assert.equal(revenue.metrics[0].value, "100.00")
    assert.equal(revenue.metrics[1].value, "30.00")
    assert.equal(revenue.rows.length, 1)
    assert.deepEqual(
      revenue.chart.map((row) => [row.first, row.second]),
      [["100.00", "30.00"]],
    )
    const collections = await dashboard("collections")
    assert.deepEqual(
      collections.metrics.map((row) => row.value),
      ["30.00", "25.00", "5.00", "5.00"],
    )
    assert.equal(collections.rows.length, 2)
    const expense = await dashboard("expense-summary")
    assert.equal(expense.metrics[0].value, "10.00")
    assert.deepEqual(expense.breakdown, [{ label: "Software", value: "10.00" }])
    assert.equal(expense.rows.length, 1)
    const filteredRevenue = await dashboard(
      "revenue",
      "clientId=" + client.id + "&status=PARTIALLY_PAID",
    )
    assert.equal(filteredRevenue.total, 1)
    assert.equal(
      (await dashboard("revenue", "status=PAID")).metrics[0].value,
      "100.00",
    )
    const commencement = await dashboard(
      "collections",
      "source=Commencement&allocation=Unallocated",
    )
    assert.equal(commencement.total, 1)
    assert.equal(commencement.rows[0].cells[4], "5.00")
    assert.equal((await dashboard("receivables", "status=OVERDUE")).total, 0)
    assert.equal(
      (await dashboard("expense-summary", "projectId=missing")).total,
      0,
    )
    await prisma.expense.createMany({
      data: Array.from({ length: 12 }, (_, index) => ({
        description: index === 0 ? "=SUM(1,2)" : "Export row " + index,
        category: "Export",
        amount: "1.00",
        expenseDate: new Date("2026-11-10"),
        createdById: admin.id,
      })),
    })
    const first = await dashboard("expense-summary", "category=Export")
    const second = await dashboard("expense-summary", "category=Export&page=2")
    assert.equal(first.total, 12)
    assert.equal(first.rows.length, 10)
    assert.equal(second.rows.length, 2)
    assert.equal(
      new Set([...first.rows, ...second.rows].map((row) => row.cells[1])).size,
      12,
    )
    assert.equal(first.metrics[0].value, "22.00")
    const exportReport = (kind: string, query: string) =>
      fetch(`${base}/billing/reports/${kind}/export?${query}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
    const csv = await exportReport("expense-summary", "category=Export&page=2")
    assert.equal(csv.status, 200)
    assert.match(
      csv.headers.get("content-disposition") ?? "",
      /converyn-expense-summary.csv/,
    )
    const content = await csv.text()
    assert.equal(content.trimEnd().split("\r\n").length, 13)
    assert.ok(content.includes(`"'=SUM(1,2)"`))
    assert.ok(!content.includes("Service fee"))
    const numericAmounts = [
      "2.00",
      "10.00",
      "3.00",
      "100.00",
      "4.00",
      "20.00",
      "5.00",
      "30.00",
      "6.00",
      "40.00",
      "7.00",
      "50.00",
    ]
    await prisma.invoice.createMany({
      data: numericAmounts.map((total, index) => ({
        clientId: client.id,
        requestId: request.id,
        invoiceNumber: "SORT-" + (index + 1),
        description: "Sorting fixture",
        status: "ISSUED",
        total,
        issueDate: new Date(Date.UTC(2026, 10, index + 1)),
        dueDate: new Date("2099-02-01"),
        createdById: admin.id,
      })),
    })
    const criteria =
      "from=2026-11-01&to=2026-11-30&search=SORT-&status=ISSUED&clientId=" +
      client.id
    const ordered = await dashboard(
      "revenue",
      criteria + "&sortBy=billed&sortOrder=asc",
    )
    const nextPage = await dashboard(
      "revenue",
      criteria + "&sortBy=billed&sortOrder=asc&page=2",
    )
    const expected = [
      "2.00",
      "3.00",
      "4.00",
      "5.00",
      "6.00",
      "7.00",
      "10.00",
      "20.00",
      "30.00",
      "40.00",
      "50.00",
      "100.00",
    ]
    assert.equal(ordered.total, 12)
    assert.deepEqual(
      [...ordered.rows, ...nextPage.rows].map((row) => row.cells[4]),
      expected,
    )
    const descending = await dashboard(
      "revenue",
      criteria + "&sortBy=billed&sortOrder=desc",
    )
    assert.deepEqual(
      descending.rows.map((row) => row.cells[4]),
      [...expected].reverse().slice(0, 10),
    )
    const byDate = await dashboard(
      "revenue",
      criteria + "&sortBy=issueDate&sortOrder=asc",
    )
    const defaultOrder = await dashboard("revenue", criteria)
    assert.equal(byDate.rows[0].cells[0], "SORT-1")
    assert.equal(defaultOrder.rows[0].cells[0], "SORT-12")
    const byStatus = await dashboard("revenue", "sortBy=status&sortOrder=desc")
    assert.equal(byStatus.rows[0].cells[7], "PARTIALLY_PAID")
    const sortedCsv = await exportReport(
      "revenue",
      criteria + "&sortBy=billed&sortOrder=asc&page=2",
    )
    assert.equal(sortedCsv.status, 200)
    const sortedLines = (await sortedCsv.text())
      .trimEnd()
      .split("\r\n")
      .slice(1)
    assert.deepEqual(
      sortedLines.map((line) => line.split(",")[4]),
      expected.map((value) => JSON.stringify(value)),
    )
    assert.equal(
      (await exportReport("revenue", "sortBy=unknown&sortOrder=asc")).status,
      400,
    )
    const collectionCsv = await (
      await exportReport("collections", "source=Commencement")
    ).text()
    assert.ok(collectionCsv.includes('"5.00"'))
    assert.ok(!collectionCsv.includes("SANDBOX"))
    assert.equal(
      (await exportReport("collections", "source=bogus")).status,
      400,
    )
    assert.equal(
      (await fetch(`${base}/billing/reports/revenue/export`)).status,
      401,
    )
    const receivables = await dashboard(
      "receivables",
      "from=2099-01-01&to=2099-01-31",
    )
    assert.equal(receivables.metrics[0].value, "75.00")
    assert.equal(receivables.rows.length, 1)
    assert.equal(
      (await dashboard("collections", "from=2026-12-01&to=2026-12-31"))
        .metrics[0].value,
      "0.00",
    )
  },
)

test("invoice stays current through its due calendar day in Manila", () => {
  const invoice = {
    total: new Prisma.Decimal("100.00"),
    currency: "PHP",
    status: "ISSUED" as const,
    dueDate: new Date("2026-11-24T00:00:00Z"),
    payments: [],
    workflowPayment: null,
  }
  assert.equal(
    invoiceSummary(invoice, new Date("2026-11-24T15:59:59Z")).displayStatus,
    "ISSUED",
  )
  assert.equal(
    invoiceSummary(invoice, new Date("2026-11-24T16:00:00Z")).displayStatus,
    "OVERDUE",
  )
})
