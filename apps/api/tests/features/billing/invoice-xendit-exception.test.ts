import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import { test, type TestContext } from "node:test"
import { PGlite } from "@electric-sql/pglite"
import { Prisma, Role } from "../../../src/generated/prisma/client.js"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { billingCashPlanning } from "../../../src/features/billing/billing-cash-planning.js"
import { billingDashboard } from "../../../src/features/billing/billing-dashboard.js"
import { billingOverview } from "../../../src/features/billing/billing-overview.js"
import { billingReport } from "../../../src/features/billing/billing-reports.js"
import { requireBookingCollectionCapacity } from "../../../src/features/billing/booking-collections.js"
import { cancelProjectWorkspace } from "../../../src/features/project-workspace/workspace-lifecycle.service.js"
import { reviewProjectCancellationRequest } from "../../../src/features/projects/projects.service.js"
import { requireCancellablePayments } from "../../../src/features/request-workflow/workflow-cancellation.js"
import { manilaCalendarDay } from "../../../src/shared/calendar-date.js"
import { createApp } from "../../../src/app.js"
import { disconnectPrisma, getPrisma } from "../../../src/lib/db.js"
import { billingProjectFinancial } from "../../../src/features/billing/billing-project-financial.js"
import {
  applyMigrations,
  closeServer,
  listen,
  readMigration,
  startPgliteApp,
} from "../../support/pglite-app.js"

const heldMessage =
  "A card payment captured by Xendit for this invoice is held for review. Apply it to the invoice or refund it in Xendit before making this change."
const awaitingRefund =
  "This booking has a captured invoice payment awaiting refund and cannot be cancelled."
const liveCheckout =
  "Resolve the live invoice checkout before making this change"
const unconfirmed =
  "Nexus couldn't confirm this card payment's refunds with Xendit, so nothing was applied. Try again in a few minutes."
const refundedInFull =
  "This card payment was refunded in full in Xendit, so there is nothing to apply."

type HeldCaptureView = {
  id: string
  status: string
  captured: string
  refunded: string
  remaining: string
  applied: string
  refunds: { id: string; amount: string }[]
}
type InvoiceRow = {
  collected: string
  outstanding: string
  payableBalance: string
  heldCaptures: HeldCaptureView[]
  checkoutPending: boolean
  hasNetCollections: boolean
}

async function refundNativeApp(t: TestContext) {
  const target = new URL(process.env.DATABASE_URL ?? "")
  assert.equal(target.host, "127.0.0.1:5433")
  assert.equal(target.username, "nexus")
  assert.equal(target.pathname, "/nexus_r0173_test")
  assert.equal(process.env.DIRECT_URL, target.href)
  const prisma = getPrisma()!
  t.after(disconnectPrisma)
  const [identity] = await prisma.$queryRaw<
    { db: string; role: string; version: string }[]
  >`
    SELECT current_database() as db, current_user as role, current_setting('server_version') as version
  `
  assert.equal(identity?.db, "nexus_r0173_test")
  assert.equal(identity.role, "nexus")
  assert.match(identity.version, /^16\./)
  assert.equal(await prisma.user.count(), 0)
  const oldSecret = process.env.JWT_SECRET
  process.env.JWT_SECRET = randomBytes(32).toString("base64url")
  const { server, origin } = await listen(createApp())
  t.after(async () => {
    await closeServer(server)
    if (oldSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = oldSecret
  })
  return { prisma, base: origin + "/api" }
}

async function heldCaptureFixture(t: TestContext, native = false) {
  const { prisma, base } = await (native
    ? refundNativeApp(t)
    : startPgliteApp(t))
  const environment = {
    NODE_ENV: "production",
    WORKFLOW_XENDIT_LIVE_ENABLED: "true",
    XENDIT_LIVE_SECRET_KEY: "xnd_production_mock",
    XENDIT_LIVE_WEBHOOK_TOKEN: "mock-token",
    XENDIT_LIVE_PUBLIC_API_ORIGIN: "https://api.example.test",
    WEB_ORIGIN: "https://app.example.test",
  }
  for (const [key, value] of Object.entries(environment)) {
    const original = process.env[key]
    process.env[key] = value
    t.after(() => {
      if (original === undefined) delete process.env[key]
      else process.env[key] = original
    })
  }
  const user = (name: string, role: Role) =>
    prisma.user.create({
      data: { email: name + "@example.test", passwordHash: "test-only", role },
    })
  const client = await user("held-capture-client", Role.USER)
  const admin = await user("held-capture-admin", Role.ADMIN)
  const superadmin = await user("held-capture-superadmin", Role.SUPERADMIN)
  const service = await prisma.service.create({
    data: { name: "Held capture", description: "Test" },
  })
  const today = manilaCalendarDay()
  const issuedInvoice = async (invoiceNumber: string, total = "120.00") => {
    const request = await prisma.serviceRequest.create({
      data: {
        clientId: client.id,
        serviceId: service.id,
        title: invoiceNumber,
      },
    })
    return prisma.invoice.create({
      data: {
        invoiceNumber,
        requestId: request.id,
        clientId: client.id,
        createdById: admin.id,
        description: "Held capture fixture",
        status: "ISSUED",
        total,
        issueDate: today,
        dueDate: new Date(today.getTime() + 7 * 86_400_000),
      },
    })
  }

  // Xendit mock: sessions, captured payments and refunds keyed by id.
  const sessions = new Map<
    string,
    { reference: string; amount: number; status: string; paymentId?: string }
  >()
  const captures = new Map<string, number>()
  const refunds = new Map<
    string,
    { paymentId: string; amount: number; status: string; currency: string }
  >()
  const xendit = { down: false }
  const fetchOriginal = globalThis.fetch
  t.mock.method(
    globalThis,
    "fetch",
    async (input: Parameters<typeof fetchOriginal>[0], init?: RequestInit) => {
      const url = new URL(String(input))
      if (url.hostname !== "api.xendit.co") {
        assert.equal(url.origin, new URL(base).origin)
        return fetchOriginal(input, init)
      }
      if (xendit.down) return new Response("unavailable", { status: 503 })
      if (url.pathname === "/v3/refunds") {
        const paymentId = url.searchParams.get("payment_id")
        return Response.json(
          [...refunds]
            .filter(([, refund]) => refund.paymentId === paymentId)
            .map(([id, refund]) => ({
              refund_id: id,
              payment_id: refund.paymentId,
              status: refund.status,
              currency: refund.currency,
              amount: refund.amount,
              updated: "2026-01-02T00:00:00.000Z",
            })),
        )
      }
      const id = decodeURIComponent(url.pathname.split("/").at(-1) ?? "")
      if (url.pathname.startsWith("/v3/payments/")) {
        const amount = captures.get(id)
        assert.ok(amount, id)
        return Response.json({
          payment_id: id,
          status: "SUCCEEDED",
          currency: "PHP",
          country: "PH",
          capture_method: "AUTOMATIC",
          request_amount: amount,
          captures: [
            {
              capture_amount: amount,
              capture_timestamp: "2026-01-01T00:00:00.000Z",
            },
          ],
        })
      }
      if (url.pathname.startsWith("/v3/refunds/")) {
        const refund = refunds.get(id)
        assert.ok(refund, id)
        return Response.json({
          refund_id: id,
          payment_id: refund.paymentId,
          status: refund.status,
          currency: refund.currency,
          amount: refund.amount,
          updated: "2026-01-02T00:00:00.000Z",
        })
      }
      let sessionId = id
      if (url.pathname === "/sessions") {
        const body = JSON.parse(String(init?.body)) as {
          reference_id: string
          amount: number
        }
        sessionId = `ps-held-${sessions.size + 1}`
        sessions.set(sessionId, {
          reference: body.reference_id,
          amount: body.amount,
          status: "ACTIVE",
        })
      }
      const session = sessions.get(sessionId)
      assert.ok(session, sessionId)
      return Response.json({
        payment_session_id: sessionId,
        payment_id: session.paymentId ?? null,
        session_type: "PAY",
        mode: "PAYMENT_LINK",
        country: "PH",
        currency: "PHP",
        amount: session.amount,
        reference_id: session.reference,
        status: session.status,
        payment_link_url: "https://checkout.xendit.co/held-capture",
      })
    },
  )

  const headers = async (actor: typeof client) => ({
    Authorization: "Bearer " + (await issueSession(actor)).token,
    "Content-Type": "application/json",
  })
  const clientHeaders = await headers(client)
  const adminHeaders = await headers(admin)
  const superadminHeaders = await headers(superadmin)
  const webhook = (event: string, data: object) =>
    fetch(`${base}/webhooks/xendit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-callback-token": "mock-token",
      },
      body: JSON.stringify({ event, data }),
    })
  const billingPost = (path: string, body: object, auth = adminHeaders) =>
    fetch(`${base}/billing/invoices/${path}`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify(body),
    })
  /** A refund Xendit holds whose webhook Nexus never received. */
  const xenditRefund = (
    refundId: string,
    paymentId: string,
    amount: number,
    status = "SUCCEEDED",
    currency = "PHP",
  ) => refunds.set(refundId, { paymentId, amount, status, currency })
  return {
    base,
    clientHeaders,
    prisma,
    client,
    admin,
    today,
    sessions,
    captures,
    xendit,
    xenditRefund,
    adminHeaders,
    superadminHeaders,
    issuedInvoice,
    billingPost,
    webhook,
    checkout: async (invoiceId: string, action: "start" | "check") => {
      const response = await fetch(
        `${base}/request-workflows/billing/invoices/${invoiceId}/checkout`,
        {
          method: "POST",
          headers: clientHeaders,
          body: JSON.stringify({ action }),
        },
      )
      assert.equal(response.status, 200, await response.clone().text())
      return response.json()
    },
    payOffline: (invoiceId: string, amount: string, reference: string) =>
      billingPost(`${invoiceId}/payments`, {
        amount,
        paidAt: today.toISOString().slice(0, 10),
        reference,
        idempotencyKey: randomUUID(),
      }),
    refund: (refundId: string, paymentId: string, amount: number) => {
      xenditRefund(refundId, paymentId, amount)
      return webhook("refund.succeeded", {
        refund_id: refundId,
        payment_id: paymentId,
      })
    },
    /** A live capture already held in EXCEPTION on this invoice. */
    seedHeld: (
      invoiceId: string,
      paymentId: string,
      capturedAt: Date | null = null,
    ) => {
      captures.set(paymentId, 120)
      return prisma.invoiceCheckout.create({
        data: {
          invoiceId,
          reference: `INVOICE-${randomUUID()}`,
          amount: "120.00",
          currency: "PHP",
          status: "EXCEPTION",
          exception:
            "The captured payment no longer matches the invoice balance",
          expiresAt: new Date("2026-01-01T00:30:00Z"),
          xenditSessionId: `ps-${paymentId}`,
          xenditPaymentId: paymentId,
          capturedAt,
          isTest: false,
        },
      })
    },
    checkoutFor: (xenditPaymentId: string) =>
      prisma.invoiceCheckout.findUniqueOrThrow({ where: { xenditPaymentId } }),
    invoiceRow: async (invoiceId: string, auth = adminHeaders) => {
      const response = await fetch(
        `${base}/billing/invoices?${new URLSearchParams({ id: invoiceId })}`,
        { headers: auth },
      )
      assert.equal(response.status, 200)
      const { rows } = (await response.json()) as { rows: InvoiceRow[] }
      assert.equal(rows.length, 1)
      return rows[0]
    },
    /** Booking capacity left with a PHP 200.00 quote. */
    capacity: (requestId: string, amount: string) =>
      prisma.$transaction((tx) =>
        requireBookingCollectionCapacity(
          tx,
          requestId,
          "PHP",
          new Prisma.Decimal("200.00"),
          new Prisma.Decimal(amount),
        ),
      ),
    cancellable: (requestId: string) =>
      prisma.$transaction((tx) => requireCancellablePayments(tx, [requestId])),
  }
}

const view = (rows: HeldCaptureView[]) =>
  rows.map(({ status, captured, refunded, remaining, applied }) => ({
    status,
    captured,
    refunded,
    remaining,
    applied,
  }))
const overBooking = /exceed the agreed booking total/

test("invoice refund integrity preserves balances, history and atomicity", async (t) => {
  const f = await heldCaptureFixture(
    t,
    process.env.BILLING_R0173_NATIVE === "1",
  )
  const invoice = await f.issuedInvoice("R0173-REFUND", "10.00")
  const project = await f.prisma.project.create({
    data: {
      name: "Reversal fixture",
      clientId: f.client.id,
      requestId: invoice.requestId,
    },
  })
  await f.prisma.invoice.update({
    where: { id: invoice.id },
    data: { projectId: project.id },
  })
  assert.equal((await f.invoiceRow(invoice.id)).outstanding, "10.00")
  const paymentId = "py-r0173"
  const held = await f.seedHeld(invoice.id, paymentId)
  await f.prisma.invoiceCheckout.update({
    where: { id: held.id },
    data: { amount: "4.00", status: "SUCCEEDED", exception: null },
  })
  const original = await f.prisma.invoicePayment.create({
    data: {
      invoiceId: invoice.id,
      amount: "4.00",
      xenditReference: paymentId,
      createdById: f.client.id,
      paidAt: new Date("2026-01-01T00:00:00Z"),
      idempotencyKey: randomUUID(),
      methodLabel: "Xendit",
    },
  })
  async function reports(collected: string, due: string) {
    const row = await f.invoiceRow(invoice.id)
    assert.deepEqual([row.collected, row.outstanding], [collected, due])
    for (const [kind, expected] of [
      ["revenue", "10.00"],
      ["collections", collected],
      ["receivables", due],
    ])
      assert.equal((await billingReport(kind!, "", "")).total, expected, kind)
    const planning = await billingCashPlanning({
      from: "",
      to: "",
      search: "",
      type: "",
      direction: "",
      status: "",
      sortBy: "",
      sortOrder: "",
    })
    assert.equal(
      planning.rows.find(({ id }) => id === invoice.id)?.cells[5],
      due,
    )
    const projects = await billingProjectFinancial({
      from: "",
      to: "",
      clientId: "",
      search: "",
      sortBy: "project",
      sortOrder: "asc",
    })
    assert.equal(projects.coverage.attributedRevenue, "10.00")
  }
  const audits = () =>
    f.prisma.serviceOperationLog.count({
      where: {
        subjectId: invoice.id,
        event: "INVOICE_PAYMENT_RECORDED",
        outcome: "SUCCESS",
      },
    })
  const payments = () =>
    f.prisma.invoicePayment.findMany({
      where: { invoiceId: invoice.id },
      orderBy: { createdAt: "asc" },
    })
  await reports("4.00", "6.00")
  const unauthenticated = await fetch(f.base + "/webhooks/xendit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      event: "refund.succeeded",
      data: { refund_id: "rfd-no-token", payment_id: paymentId },
    }),
  })
  assert.equal(unauthenticated.status, 401)
  assert.equal((await f.refund("rfd-excess", paymentId, 4.01)).status, 409)
  assert.equal((await f.refund("rfd-precision", paymentId, 1.001)).status, 409)
  f.xenditRefund("rfd-wrong-currency", paymentId, 1, "SUCCEEDED", "USD")
  assert.equal(
    (
      await f.webhook("refund.succeeded", {
        refund_id: "rfd-wrong-currency",
        payment_id: paymentId,
      })
    ).status,
    409,
  )
  f.xenditRefund("rfd-wrong-payment", "py-other-payment", 1)
  const wrong = await f.webhook("refund.succeeded", {
    refund_id: "rfd-wrong-payment",
    payment_id: paymentId,
  })
  assert.equal(wrong.status, 502)
  assert.equal((await payments()).length, 1)
  assert.equal(await audits(), 0)
  assert.equal((await f.refund("rfd-first", paymentId, 1.5)).status, 200)
  await reports("2.50", "7.50")
  assert.equal(await audits(), 1)

  await f.prisma.$executeRawUnsafe(`
    CREATE FUNCTION r0173_fail_audit() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.event::text = 'INVOICE_PAYMENT_RECORDED' AND NEW.outcome::text = 'SUCCESS' THEN
        RAISE EXCEPTION 'Synthetic reversal audit failure';
      END IF;
      RETURN NEW;
    END $$;`)
  await f.prisma.$executeRawUnsafe(
    'CREATE TRIGGER r0173_fail_audit BEFORE INSERT ON "ServiceOperationLog" FOR EACH ROW EXECUTE FUNCTION r0173_fail_audit()',
  )
  try {
    const before = await payments()
    const beforeInvoice = await f.prisma.invoice.findUnique({
      where: { id: invoice.id },
    })
    assert.equal((await f.refund("rfd-rollback", paymentId, 2.5)).status, 500)
    assert.deepEqual(await payments(), before)
    assert.deepEqual(
      await f.prisma.invoice.findUnique({ where: { id: invoice.id } }),
      beforeInvoice,
    )
    assert.equal(await audits(), 1)
    await reports("2.50", "7.50")
  } finally {
    await f.prisma.$executeRawUnsafe(
      'DROP TRIGGER r0173_fail_audit ON "ServiceOperationLog"',
    )
    await f.prisma.$executeRawUnsafe("DROP FUNCTION r0173_fail_audit()")
  }
  const competing = await Promise.all([
    f.refund("rfd-rollback", paymentId, 2.5),
    f.refund("rfd-competing", paymentId, 2.5),
  ])
  assert.deepEqual(competing.map(({ status }) => status).sort(), [200, 409])
  const winner = competing[0]?.status === 200 ? "rfd-rollback" : "rfd-competing"
  assert.equal((await f.refund(winner, paymentId, 2.5)).status, 200)
  assert.equal(
    (await f.refund("rfd-new-duplicate", paymentId, 2.5)).status,
    409,
  )
  const entries = await payments()
  assert.deepEqual(
    entries.find(({ id }) => id === original.id),
    original,
  )
  assert.deepEqual(
    entries
      .filter(({ id }) => id !== original.id)
      .map(({ amount, reference, xenditReference }) => [
        amount.toFixed(2),
        reference,
        xenditReference,
      ])
      .sort(),
    [
      ["-1.50", paymentId + "/rfd-first", "rfd-first"],
      ["-2.50", paymentId + "/" + winner, winner],
    ],
  )
  assert.equal(await audits(), 2)
  assert.equal(
    (await f.prisma.invoice.findUniqueOrThrow({ where: { id: invoice.id } }))
      .status,
    "ISSUED",
  )
  await reports("0.00", "10.00")
  assert.equal(
    (await billingReport("collections", "2026-01-01", "2026-01-01")).total,
    "4.00",
  )
  assert.equal(
    (await billingReport("collections", "2026-01-02", "2026-01-02")).total,
    "-4.00",
  )

  const paid = await f.issuedInvoice("R0173-OFFLINE", "10.00")
  for (const [amount, balance] of [
    ["4.00", "6.00"],
    ["6.00", "0.00"],
  ]) {
    assert.equal(
      (await f.payOffline(paid.id, amount!, "offline-" + amount)).status,
      201,
    )
    assert.equal((await f.invoiceRow(paid.id)).outstanding, balance)
  }
  assert.equal(
    await f.prisma.invoicePayment.count({ where: { invoiceId: paid.id } }),
    2,
  )
})

test("a stored fixed price caps collections on legacy invoices without an approved quotation", async (t) => {
  const f = await heldCaptureFixture(t)
  const invoice = await f.issuedInvoice("LEGACY-FIXED-PRICE")
  await f.prisma.serviceRequest.update({
    where: { id: invoice.requestId },
    data: { pricingModel: "FIXED", quotedPrice: "80.00", currency: "PHP" },
  })
  assert.equal((await f.invoiceRow(invoice.id)).payableBalance, "80.00")
  const refused = await f.payOffline(invoice.id, "80.01", "LEGACY-EXCESS")
  assert.equal(refused.status, 409)
  assert.match(await refused.text(), overBooking)
  await f.checkout(invoice.id, "start")
  assert.equal(f.sessions.get("ps-held-1")?.amount, 80)
  Object.assign(f.sessions.get("ps-held-1")!, {
    status: "COMPLETED",
    paymentId: "py-legacy-fixed",
  })
  f.captures.set("py-legacy-fixed", 80)
  assert.deepEqual(await f.checkout(invoice.id, "check"), {
    status: "verified",
  })
  const updated = await f.invoiceRow(invoice.id)
  assert.equal(updated.collected, "80.00")
  assert.equal(updated.payableBalance, "0.00")
  assert.equal(
    (await f.payOffline(invoice.id, "0.01", "OVER-LEGACY-CAP")).status,
    409,
  )
})

test("a fully refunded posted card payment allows invoice and booking cancellation and stays in cash history", async (t) => {
  const f = await heldCaptureFixture(t)
  const invoice = await f.issuedInvoice("REFUNDED-CANCEL")
  const head = await f.prisma.user.create({
    data: {
      email: "refund-cancel-head@example.test",
      passwordHash: "test",
      role: "STAFF",
    },
  })
  const department = await f.prisma.department.create({
    data: { name: "Refund Review", headId: head.id },
  })
  await f.prisma.serviceRequest.update({
    where: { id: invoice.requestId },
    data: { acceptedDepartmentId: department.id, status: "UNDER_REVIEW" },
  })
  await f.prisma.requestWorkflow.create({
    data: { requestId: invoice.requestId },
  })
  const cancelInvoice = () =>
    f.billingPost(`${invoice.id}/cancel`, { version: invoice.version })
  const cancelBooking = () =>
    fetch(`${f.base}/request-workflows/${invoice.requestId}/actions`, {
      method: "POST",
      headers: f.clientHeaders,
      body: JSON.stringify({
        type: "CANCEL",
        note: "Service cancelled after refund",
        expectedVersion: 1,
        actionId: randomUUID(),
      }),
    })

  await f.checkout(invoice.id, "start")
  const paymentId = "py-cancel-refunded"
  Object.assign(f.sessions.get("ps-held-1")!, {
    status: "COMPLETED",
    paymentId,
  })
  f.captures.set(paymentId, 120)
  const recorded = await f.webhook("payment_session.completed", {
    payment_session_id: "ps-held-1",
  })
  assert.equal(recorded.status, 200, await recorded.clone().text())
  assert.equal(
    (await f.refund("rfd-cancel-partial", paymentId, 50)).status,
    200,
  )
  assert.equal((await f.invoiceRow(invoice.id)).hasNetCollections, true)
  assert.equal((await cancelInvoice()).status, 409)
  assert.equal((await cancelBooking()).status, 409)
  assert.equal((await f.refund("rfd-cancel-final", paymentId, 70)).status, 200)
  assert.equal((await f.invoiceRow(invoice.id)).hasNetCollections, false)
  const cancelledInvoice = await cancelInvoice()
  assert.equal(
    cancelledInvoice.status,
    200,
    await cancelledInvoice.clone().text(),
  )
  const cancelledBooking = await cancelBooking()
  assert.equal(
    cancelledBooking.status,
    200,
    await cancelledBooking.clone().text(),
  )

  const receipts = await f.prisma.invoicePayment.findMany({
    where: { invoiceId: invoice.id },
  })
  assert.equal(receipts.length, 3)
  assert.equal(
    (await billingReport("collections", "2026-01-01", "2026-01-01")).total,
    "120.00",
  )
  assert.equal(
    (await billingReport("collections", "2026-01-02", "2026-01-02")).total,
    "-120.00",
  )
})

test("legacy captures above the agreed total are held and only the refunded remainder can be applied", async (t) => {
  const f = await heldCaptureFixture(t)
  const acceptLegacyQuotation = async (requestId: string, total: number) => {
    await f.prisma.requestWorkflow.create({ data: { requestId } })
    const quote = await f.prisma.workflowQuotation.create({
      data: {
        requestId,
        version: 1,
        status: "ACCEPTED",
        scope: "Work",
        deliverables: [],
        lineItems: [],
        total,
        currency: "PHP",
        timeline: "One week",
        paymentTerms: "On delivery",
        paymentDue: 0,
        validUntil: new Date("2099-01-01"),
        createdById: f.admin.id,
      },
    })
    await f.prisma.workflowApproval.create({
      data: {
        requestId,
        quotationId: quote.id,
        amount: total,
        currency: "PHP",
        approvedById: f.client.id,
      },
    })
  }
  const invoice = await f.issuedInvoice("HELD-LEGACY-AMOUNT")
  await f.checkout(invoice.id, "start")
  assert.equal(f.sessions.get("ps-held-1")?.amount, 120)
  await acceptLegacyQuotation(invoice.requestId, 80)
  assert.deepEqual(await f.checkout(invoice.id, "check"), {
    status: "confirming",
  })
  Object.assign(f.sessions.get("ps-held-1")!, {
    status: "COMPLETED",
    paymentId: "py-held-booking-total",
  })
  f.captures.set("py-held-booking-total", 120)
  const webhook = await f.webhook("payment_session.completed", {
    payment_session_id: "ps-held-1",
  })
  assert.equal(webhook.status, 200, await webhook.clone().text())
  const held = await f.checkoutFor("py-held-booking-total")
  assert.equal(held.status, "EXCEPTION")
  assert.match(held.exception ?? "", /remaining agreed booking balance/)
  assert.equal(
    await f.prisma.invoicePayment.count({ where: { invoiceId: invoice.id } }),
    0,
  )
  const apply = () =>
    f.billingPost(`${invoice.id}/checkouts/${held.id}/apply`, {})
  f.xenditRefund("rfd-held-overage-first", "py-held-booking-total", 30)
  const refused = await apply()
  assert.equal(refused.status, 409)
  assert.match(await refused.text(), /remaining agreed booking balance/)
  assert.equal(
    await f.prisma.invoiceCheckoutRefund.count({
      where: { checkoutId: held.id },
    }),
    1,
  )
  f.xenditRefund("rfd-held-overage-second", "py-held-booking-total", 10)
  const applied = await apply()
  assert.equal(applied.status, 200, await applied.clone().text())
  const paid = await f.prisma.invoicePayment.findMany({
    where: { invoiceId: invoice.id },
  })
  assert.deepEqual(
    paid.map(({ amount }) => amount.toFixed(2)),
    ["80.00"],
  )

  const cappedInvoice = await f.issuedInvoice("CHECKOUT-CAPPED-AMOUNT")
  await acceptLegacyQuotation(cappedInvoice.requestId, 80)
  await f.checkout(cappedInvoice.id, "start")
  assert.equal(f.sessions.get("ps-held-2")?.amount, 80)
  Object.assign(f.sessions.get("ps-held-2")!, {
    status: "COMPLETED",
    paymentId: "py-capped-booking-total",
  })
  f.captures.set("py-capped-booking-total", 80)
  assert.deepEqual(await f.checkout(cappedInvoice.id, "check"), {
    status: "verified",
  })
  assert.equal(
    (await f.checkoutFor("py-capped-booking-total")).status,
    "SUCCEEDED",
  )
})

test("a live checkout on a legacy wrong-currency invoice is held for refund on capture", async (t) => {
  const f = await heldCaptureFixture(t)
  const invoice = await f.issuedInvoice("HELD-LEGACY-CURRENCY")
  await f.checkout(invoice.id, "start")
  // Reproduce a legacy quotation accepted while the PHP checkout was open.
  await f.prisma.requestWorkflow.create({
    data: { requestId: invoice.requestId },
  })
  const quote = await f.prisma.workflowQuotation.create({
    data: {
      requestId: invoice.requestId,
      version: 1,
      status: "ACCEPTED",
      scope: "Work",
      deliverables: [],
      lineItems: [],
      total: "200",
      currency: "USD",
      timeline: "One week",
      paymentTerms: "On delivery",
      paymentDue: 0,
      validUntil: new Date("2099-01-01"),
      createdById: f.admin.id,
    },
  })
  await f.prisma.workflowApproval.create({
    data: {
      requestId: invoice.requestId,
      quotationId: quote.id,
      amount: quote.total,
      currency: "USD",
      approvedById: f.client.id,
    },
  })
  assert.deepEqual(await f.checkout(invoice.id, "check"), {
    status: "confirming",
  })
  Object.assign(f.sessions.get("ps-held-1")!, {
    status: "COMPLETED",
    paymentId: "py-held-currency",
  })
  f.captures.set("py-held-currency", 120)
  const captured = await f.webhook("payment_session.completed", {
    payment_session_id: "ps-held-1",
  })
  assert.equal(captured.status, 200, await captured.clone().text())
  const held = await f.checkoutFor("py-held-currency")
  assert.equal(held.status, "EXCEPTION")
  assert.match(held.exception ?? "", /different currency/)
  assert.equal(
    await f.prisma.invoicePayment.count({ where: { invoiceId: invoice.id } }),
    0,
  )
  const applied = await f.billingPost(
    `${invoice.id}/checkouts/${held.id}/apply`,
    {},
  )
  assert.equal(applied.status, 409)
  assert.match(await applied.text(), /different currency/)
  assert.equal(
    (await f.refund("rfd-held-currency", "py-held-currency", 120)).status,
    200,
  )
  assert.equal((await f.checkoutFor("py-held-currency")).status, "REFUNDED")
})

test(
  "a held Xendit capture blocks offline payments, new checkouts and invoice cancellation until it is refunded",
  { timeout: 120_000 },
  async (t) => {
    const f = await heldCaptureFixture(t)

    // 1. A capture that no longer matches the balance is held in EXCEPTION.
    const held = await f.issuedInvoice("HELD-001")
    assert.equal(
      ((await f.checkout(held.id, "start")) as { status: string }).status,
      "checkout",
    )
    await f.prisma.invoicePayment.create({
      data: {
        invoiceId: held.id,
        amount: "20.00",
        paidAt: f.today,
        createdById: f.admin.id,
        idempotencyKey: randomUUID(),
      },
    })
    Object.assign(f.sessions.get("ps-held-1")!, {
      status: "COMPLETED",
      paymentId: "py-held-live",
    })
    f.captures.set("py-held-live", 120)
    const completed = await f.webhook("payment_session.completed", {
      payment_session_id: "ps-held-1",
    })
    assert.equal(completed.status, 200, await completed.clone().text())
    const capture = await f.checkoutFor("py-held-live")
    assert.equal(capture.status, "EXCEPTION")
    assert.equal(capture.capturedAt?.toISOString(), "2026-01-01T00:00:00.000Z")

    // While held: no offline payment, no new checkout, still under review.
    const offline = await f.payOffline(held.id, "100.00", "OR-HELD-1")
    assert.equal(offline.status, 409)
    assert.deepEqual(await offline.json(), { error: heldMessage })
    assert.deepEqual(await f.checkout(held.id, "start"), { status: "review" })
    assert.deepEqual(await f.checkout(held.id, "check"), { status: "review" })
    assert.equal(f.sessions.size, 1)
    assert.deepEqual(view((await f.invoiceRow(held.id)).heldCaptures), [
      {
        status: "EXCEPTION",
        captured: "120.00",
        refunded: "0.00",
        remaining: "120.00",
        applied: "0.00",
      },
    ])
    // The held money still counts toward the booking, which cannot be
    // cancelled until the client is refunded.
    await f.capacity(held.requestId, "60.00")
    await assert.rejects(f.capacity(held.requestId, "60.01"), overBooking)
    await assert.rejects(f.cancellable(held.requestId), /awaiting refund/)

    // 2. A partial refund keeps the capture held (recorded once).
    assert.equal((await f.refund("rfd-held-1", "py-held-live", 50)).status, 200)
    assert.equal((await f.refund("rfd-held-1", "py-held-live", 50)).status, 200)
    assert.equal((await f.checkoutFor("py-held-live")).status, "EXCEPTION")
    assert.equal(
      (await f.payOffline(held.id, "100.00", "OR-HELD-1")).status,
      409,
    )
    assert.deepEqual(await f.checkout(held.id, "check"), { status: "review" })
    await f.capacity(held.requestId, "110.00")
    await assert.rejects(f.capacity(held.requestId, "110.01"), overBooking)
    assert.equal(
      (await f.refund("rfd-held-2", "py-held-live", 70.01)).status,
      409,
    )

    // 3. The full refund resolves it: the invoice is unblocked and the client
    // is told the payment was refunded, not that the checkout expired.
    assert.equal((await f.refund("rfd-held-2", "py-held-live", 70)).status, 200)
    assert.equal((await f.checkoutFor("py-held-live")).status, "REFUNDED")
    assert.equal((await f.refund("rfd-held-3", "py-held-live", 1)).status, 409)
    assert.deepEqual(view((await f.invoiceRow(held.id)).heldCaptures), [
      {
        status: "REFUNDED",
        captured: "120.00",
        refunded: "120.00",
        remaining: "0.00",
        applied: "0.00",
      },
    ])
    assert.deepEqual(await f.checkout(held.id, "check"), { status: "refunded" })
    await f.capacity(held.requestId, "180.00")
    const paid = await f.payOffline(held.id, "100.00", "OR-HELD-1")
    assert.equal(paid.status, 201, await paid.clone().text())
    const ledger = await f.prisma.invoicePayment.aggregate({
      where: { invoiceId: held.id },
      _count: true,
      _sum: { amount: true },
    })
    assert.equal(ledger._count, 2)
    assert.equal(ledger._sum.amount?.toFixed(2), "120.00")

    // 4. A held capture blocks cancelling the invoice and the booking.
    const unpaid = await f.issuedInvoice("HELD-002")
    await f.seedHeld(unpaid.id, "py-held-seeded")
    const blocked = await f.billingPost(`${unpaid.id}/cancel`, {
      version: unpaid.version,
    })
    assert.equal(blocked.status, 409)
    assert.deepEqual(await blocked.json(), { error: heldMessage })
    await assert.rejects(f.cancellable(unpaid.requestId), /awaiting refund/)
    assert.equal(
      (await f.refund("rfd-held-seeded", "py-held-seeded", 120)).status,
      200,
    )
    const cancelled = await f.billingPost(`${unpaid.id}/cancel`, {
      version: unpaid.version,
    })
    assert.equal(cancelled.status, 200, await cancelled.clone().text())
    await f.cancellable(unpaid.requestId)
    assert.equal(
      await f.prisma.invoicePayment.count({ where: { invoiceId: unpaid.id } }),
      0,
    )
  },
)

test(
  "applying a held capture posts the unrefunded remainder once and later refunds reverse it without double counting",
  { timeout: 120_000 },
  async (t) => {
    const f = await heldCaptureFixture(t)

    // A PHP 120.00 capture is held after a PHP 20.00 offline payment.
    const invoice = await f.issuedInvoice("APPLY-001")
    await f.prisma.invoicePayment.create({
      data: {
        invoiceId: invoice.id,
        amount: "20.00",
        paidAt: f.today,
        reference: "OR-APPLY-1",
        createdById: f.admin.id,
        idempotencyKey: randomUUID(),
      },
    })
    // Captured 20:00 UTC on 3 January = 4 January in Manila.
    const held = await f.seedHeld(
      invoice.id,
      "py-apply-1",
      new Date("2026-01-03T20:00:00Z"),
    )
    const apply = (checkoutId: string, auth = f.adminHeaders) =>
      f.billingPost(`${invoice.id}/checkouts/${checkoutId}/apply`, {}, auth)

    // Superadmins see held captures but only Admins can apply them.
    assert.equal(
      (await f.invoiceRow(invoice.id, f.superadminHeaders)).heldCaptures.length,
      1,
    )
    assert.equal((await apply(held.id, f.superadminHeaders)).status, 403)
    // The capture exceeds the remaining balance: refund the excess first.
    const tooMuch = await apply(held.id)
    assert.equal(tooMuch.status, 409)
    assert.deepEqual(await tooMuch.json(), {
      error:
        "The held card payment (PHP 120.00) is more than the invoice's remaining balance (PHP 100.00). Refund PHP 20.00 in Xendit first, then apply the remainder.",
    })
    assert.equal((await f.refund("rfd-apply-1", "py-apply-1", 20)).status, 200)
    assert.equal((await f.checkoutFor("py-apply-1")).status, "EXCEPTION")
    await f.capacity(invoice.requestId, "80.00")
    await assert.rejects(f.capacity(invoice.requestId, "80.01"), overBooking)

    // Applying posts captured less refunded, dated on the capture day.
    const applied = await apply(held.id)
    assert.equal(applied.status, 200, await applied.clone().text())
    const result = (await applied.json()) as {
      collected: string
      outstanding: string
      payment: { amount: string; paidAt: string; xenditReference: string }
    }
    assert.equal(result.collected, "120.00")
    assert.equal(result.outstanding, "0.00")
    assert.equal(Number(result.payment.amount), 100)
    assert.equal(result.payment.paidAt, "2026-01-04T00:00:00.000Z")
    assert.equal(result.payment.xenditReference, "py-apply-1")
    assert.equal((await f.checkoutFor("py-apply-1")).status, "SUCCEEDED")
    assert.deepEqual(view((await f.invoiceRow(invoice.id)).heldCaptures), [
      {
        status: "SUCCEEDED",
        captured: "120.00",
        refunded: "20.00",
        remaining: "0.00",
        applied: "100.00",
      },
    ])
    // Booking capacity is unchanged: the held capture already reserved it.
    await f.capacity(invoice.requestId, "80.00")
    await assert.rejects(f.capacity(invoice.requestId, "80.01"), overBooking)
    // It cannot be applied twice, and the client sees a confirmed payment.
    const again = await apply(held.id)
    assert.equal(again.status, 409)
    assert.deepEqual(await again.json(), {
      error:
        "This card payment is no longer held for review. Refresh the invoice to see its current status.",
    })
    assert.deepEqual(await f.checkout(invoice.id, "check"), {
      status: "verified",
    })

    // A replay of the refund received while held changes nothing; later
    // refunds reverse the applied payment, within the captured amount.
    const totals = async () => {
      const { collected, outstanding } = await f.invoiceRow(invoice.id)
      return [collected, outstanding]
    }
    assert.equal((await f.refund("rfd-apply-1", "py-apply-1", 20)).status, 200)
    assert.deepEqual(await totals(), ["120.00", "0.00"])
    assert.equal((await f.refund("rfd-apply-2", "py-apply-1", 30)).status, 200)
    assert.equal((await f.refund("rfd-apply-2", "py-apply-1", 30)).status, 200)
    assert.deepEqual(await totals(), ["90.00", "30.00"])
    assert.equal(
      (await f.refund("rfd-apply-3", "py-apply-1", 70.01)).status,
      409,
    )
    assert.equal((await f.refund("rfd-apply-3", "py-apply-1", 70)).status, 200)
    assert.deepEqual(await totals(), ["20.00", "100.00"])
    await f.capacity(invoice.requestId, "180.00")
    await assert.rejects(f.capacity(invoice.requestId, "180.01"), overBooking)

    // A capture that fits the balance is applied in full; a capture held
    // before its time was stored is dated when it was recorded as held.
    const whole = await f.issuedInvoice("APPLY-002")
    const wholeCapture = await f.seedHeld(whole.id, "py-apply-2")
    assert.equal((await apply(wholeCapture.id)).status, 404)
    const appliedWhole = await f.billingPost(
      `${whole.id}/checkouts/${wholeCapture.id}/apply`,
      {},
    )
    assert.equal(appliedWhole.status, 200, await appliedWhole.clone().text())
    const wholeResult = (await appliedWhole.json()) as {
      outstanding: string
      payment: { paidAt: string }
    }
    assert.equal(wholeResult.outstanding, "0.00")
    assert.equal(wholeResult.payment.paidAt, f.today.toISOString())

    // Finance totals count every captured peso once.
    const overview = await billingOverview()
    assert.equal(overview.totals.collected, "140.00")
    assert.equal(overview.totals.outstanding, "100.00")
    const collections = await billingDashboard("collections", "", "", {})
    assert.equal(
      collections.metrics.find(({ label }) => label === "Total Collected")
        ?.value,
      "140.00",
    )
    const planning = await billingCashPlanning({
      from: "",
      to: "",
      search: "",
      type: "",
      direction: "",
      status: "",
      sortBy: "",
      sortOrder: "",
    })
    const inflows = planning.rows.filter(({ id }) =>
      [invoice.id, whole.id].includes(id),
    )
    assert.deepEqual(
      inflows.map(({ id, verifiedSettlements, cells }) => [
        id,
        verifiedSettlements,
        cells[5],
      ]),
      [[invoice.id, "20.00", "100.00"]],
    )
    const payments = await f.prisma.invoicePayment.groupBy({
      by: ["invoiceId"],
      _count: true,
      _sum: { amount: true },
    })
    assert.deepEqual(
      payments
        .map((row) => [row.invoiceId, row._count, row._sum.amount?.toFixed(2)])
        .sort(),
      [
        [invoice.id, 4, "20.00"],
        [whole.id, 1, "120.00"],
      ].sort(),
    )
  },
)

test(
  "applying a held capture first records refunds only Xendit knows about, and refuses without Xendit or after a full refund",
  { timeout: 120_000 },
  async (t) => {
    const f = await heldCaptureFixture(t)
    const apply = (invoiceId: string, checkoutId: string) =>
      f.billingPost(`${invoiceId}/checkouts/${checkoutId}/apply`, {})
    const posted = (invoiceId: string) =>
      f.prisma.invoicePayment.count({ where: { invoiceId } })

    // 1. Xendit refunded PHP 30.00 of a held PHP 120.00 capture, but the
    // refund webhook never reached Nexus.
    const invoice = await f.issuedInvoice("SYNC-001")
    const held = await f.seedHeld(invoice.id, "py-sync-1")
    f.xenditRefund("rfd-sync-1", "py-sync-1", 30)
    const heldView = async (invoiceId: string) =>
      view((await f.invoiceRow(invoiceId)).heldCaptures)

    // Without Xendit nothing is applied or recorded.
    f.xendit.down = true
    const unreachable = await apply(invoice.id, held.id)
    assert.equal(unreachable.status, 503)
    assert.deepEqual(await unreachable.json(), { error: unconfirmed })
    assert.equal(await posted(invoice.id), 0)
    assert.deepEqual(await heldView(invoice.id), [
      {
        status: "EXCEPTION",
        captured: "120.00",
        refunded: "0.00",
        remaining: "120.00",
        applied: "0.00",
      },
    ])
    f.xendit.down = false

    // A refund still processing in Xendit blocks applying, but the missed
    // refund is recorded all the same.
    f.xenditRefund("rfd-sync-pending", "py-sync-1", 10, "PENDING")
    const processing = await apply(invoice.id, held.id)
    assert.equal(processing.status, 409)
    assert.deepEqual(await processing.json(), {
      error:
        "A refund of this card payment is still processing in Xendit. Apply the payment after the refund completes.",
    })
    assert.equal(await posted(invoice.id), 0)
    assert.deepEqual(await heldView(invoice.id), [
      {
        status: "EXCEPTION",
        captured: "120.00",
        refunded: "30.00",
        remaining: "90.00",
        applied: "0.00",
      },
    ])

    // Once that refund fails, applying posts captured less refunded, once.
    f.xenditRefund("rfd-sync-pending", "py-sync-1", 10, "FAILED")
    const applied = await apply(invoice.id, held.id)
    assert.equal(applied.status, 200, await applied.clone().text())
    const result = (await applied.json()) as {
      collected: string
      outstanding: string
      payment: { amount: string }
    }
    assert.equal(Number(result.payment.amount), 90)
    assert.deepEqual([result.collected, result.outstanding], ["90.00", "30.00"])
    assert.deepEqual(await heldView(invoice.id), [
      {
        status: "SUCCEEDED",
        captured: "120.00",
        refunded: "30.00",
        remaining: "0.00",
        applied: "90.00",
      },
    ])
    // The late webhook for the recorded refund changes nothing.
    assert.equal(
      (
        await f.webhook("refund.succeeded", {
          refund_id: "rfd-sync-1",
          payment_id: "py-sync-1",
        })
      ).status,
      200,
    )
    const row = await f.invoiceRow(invoice.id)
    assert.deepEqual([row.collected, row.outstanding], ["90.00", "30.00"])
    assert.equal(await posted(invoice.id), 1)
    // The service log names the applied checkout.
    const log = await f.prisma.serviceOperationLog.findFirstOrThrow({
      where: { event: "INVOICE_PAYMENT_RECORDED", subjectId: invoice.id },
    })
    assert.equal(log.actorId, f.admin.id)
    assert.deepEqual(log.changes, [
      { field: "Amount", before: null, after: "PHP 90.00" },
      { field: "Held card payment", before: null, after: "py-sync-1" },
      { field: "Checkout reference", before: null, after: held.reference },
    ])

    // 2. Refunded in full in Xendit, only partly through webhooks: applying
    // records the rest, resolves the hold and posts nothing.
    const returned = await f.issuedInvoice("SYNC-002")
    const refunded = await f.seedHeld(returned.id, "py-sync-2")
    assert.equal((await f.refund("rfd-sync-2a", "py-sync-2", 50)).status, 200)
    f.xenditRefund("rfd-sync-2b", "py-sync-2", 70)
    const nothing = await apply(returned.id, refunded.id)
    assert.equal(nothing.status, 409)
    assert.deepEqual(await nothing.json(), { error: refundedInFull })
    assert.equal(await posted(returned.id), 0)
    assert.deepEqual(await heldView(returned.id), [
      {
        status: "REFUNDED",
        captured: "120.00",
        refunded: "120.00",
        remaining: "0.00",
        applied: "0.00",
      },
    ])
    // It stays refused without asking Xendit again, and no longer blocks
    // the booking.
    f.xendit.down = true
    const again = await apply(returned.id, refunded.id)
    assert.equal(again.status, 409)
    assert.deepEqual(await again.json(), { error: refundedInFull })
    f.xendit.down = false
    await f.cancellable(returned.requestId)
  },
)

test(
  "a held capture or live checkout blocks cancelling an active project by approving the client's request or cancelling the workspace",
  { timeout: 120_000 },
  async (t) => {
    const f = await heldCaptureFixture(t)
    const head = await f.prisma.user.create({
      data: {
        email: "held-capture-head@example.test",
        passwordHash: "test-only",
        role: Role.STAFF,
      },
    })
    const department = await f.prisma.department.create({
      data: { name: "Held capture delivery", headId: head.id },
    })
    const activeProject = async (
      name: string,
      status: "IN_PROGRESS" | "ON_HOLD",
    ) => {
      const invoice = await f.issuedInvoice(name)
      await f.prisma.serviceRequest.update({
        where: { id: invoice.requestId },
        data: { status: "ACTIVATED", acceptedDepartmentId: department.id },
      })
      await f.prisma.requestWorkflow.create({
        data: {
          requestId: invoice.requestId,
          state: status === "ON_HOLD" ? "ON_HOLD" : "ACTIVE_PROJECT",
        },
      })
      const project = await f.prisma.project.create({
        data: {
          clientId: f.client.id,
          requestId: invoice.requestId,
          name,
          status,
        },
      })
      return { invoice, project }
    }
    const statuses = async ({
      invoice,
      project,
    }: Awaited<ReturnType<typeof activeProject>>) => [
      (
        await f.prisma.serviceRequest.findUniqueOrThrow({
          where: { id: invoice.requestId },
        })
      ).status,
      (await f.prisma.project.findUniqueOrThrow({ where: { id: project.id } }))
        .status,
    ]
    const pendingCheckout = (invoiceId: string) =>
      f.prisma.invoiceCheckout.create({
        data: {
          invoiceId,
          reference: `INVOICE-${randomUUID()}`,
          amount: "120.00",
          currency: "PHP",
          expiresAt: new Date(Date.now() + 30 * 60_000),
          xenditSessionId: `ps-${randomUUID()}`,
          isTest: false,
        },
      })
    const expire = (id: string) =>
      f.prisma.invoiceCheckout.update({
        where: { id },
        data: { status: "EXPIRED" },
      })

    // 1. The department head approves the client's cancellation request of
    // an active project.
    const reviewed = await activeProject("CANCEL-REVIEW-001", "IN_PROGRESS")
    const cancellation = await f.prisma.projectChangeRequest.create({
      data: {
        projectId: reviewed.project.id,
        requestedById: f.client.id,
        kind: "CANCELLATION",
        details: "The client no longer needs the project.",
      },
    })
    const approve = () =>
      reviewProjectCancellationRequest(
        head.id,
        reviewed.project.id,
        cancellation.id,
        { decision: "ACCEPTED" },
      )
    const live = await pendingCheckout(reviewed.invoice.id)
    assert.equal(
      (await f.invoiceRow(reviewed.invoice.id)).checkoutPending,
      true,
    )
    await assert.rejects(approve(), { status: 409, message: liveCheckout })
    await expire(live.id)
    const held = await f.seedHeld(reviewed.invoice.id, "py-cancel-review")
    await assert.rejects(approve(), { status: 409, message: awaitingRefund })
    assert.deepEqual(await statuses(reviewed), ["ACTIVATED", "IN_PROGRESS"])
    assert.equal(
      (
        await f.prisma.projectChangeRequest.findUniqueOrThrow({
          where: { id: cancellation.id },
        })
      ).status,
      "PENDING",
    )
    // An active project keeps its payments: applying the capture resolves it.
    const applied = await f.billingPost(
      `${reviewed.invoice.id}/checkouts/${held.id}/apply`,
      {},
    )
    assert.equal(applied.status, 200, await applied.clone().text())
    await approve()
    assert.deepEqual(await statuses(reviewed), ["CANCELLED", "CANCELLED"])

    // 2. The department head cancels the workspace of a project on hold.
    const paused = await activeProject("CANCEL-WORKSPACE-001", "ON_HOLD")
    const cancel = () => cancelProjectWorkspace(head.id, paused.project.id)
    const checkout = await pendingCheckout(paused.invoice.id)
    await assert.rejects(cancel(), { status: 409, message: liveCheckout })
    await expire(checkout.id)
    assert.equal((await f.invoiceRow(paused.invoice.id)).checkoutPending, false)
    await f.seedHeld(paused.invoice.id, "py-cancel-workspace")
    await assert.rejects(cancel(), { status: 409, message: awaitingRefund })
    assert.deepEqual(await statuses(paused), ["ACTIVATED", "ON_HOLD"])
    // Refunding the capture in full resolves it.
    assert.equal(
      (await f.refund("rfd-cancel-workspace", "py-cancel-workspace", 120))
        .status,
      200,
    )
    await cancel()
    assert.deepEqual(await statuses(paused), ["CANCELLED", "CANCELLED"])
  },
)

test(
  "the held-capture migration stops without changes when the status check is missing",
  { timeout: 120_000 },
  async (t) => {
    const target = "20261208120100_invoice_checkout_refunds"
    const migration = await readMigration(target)
    const before = async () => {
      const db = new PGlite()
      t.after(() => db.close())
      await db.waitReady
      await applyMigrations(db, (name) => name < target)
      return db
    }
    const shape = async (db: PGlite) =>
      (
        await db.query<{
          refunds: string | null
          captured: number
          status: string | null
          lock: string
        }>(`SELECT to_regclass('public."InvoiceCheckoutRefund"')::text AS refunds,
          (SELECT count(*)::int FROM information_schema.columns
            WHERE table_name = 'InvoiceCheckout' AND column_name = 'capturedAt') AS captured,
          (SELECT pg_get_constraintdef(oid) FROM pg_constraint
            WHERE conname = 'InvoiceCheckout_status_check') AS status,
          current_setting('lock_timeout') AS lock`)
      ).rows[0]

    const broken = await before()
    await broken.exec(
      'ALTER TABLE "InvoiceCheckout" DROP CONSTRAINT "InvoiceCheckout_status_check"',
    )
    await assert.rejects(
      broken.exec(migration),
      /Constraint "InvoiceCheckout_status_check" on "InvoiceCheckout" is missing/,
    )
    assert.deepEqual(await shape(broken), {
      refunds: null,
      captured: 0,
      status: null,
      lock: "0",
    })

    const db = await before()
    await db.exec("SET lock_timeout = '7s'")
    await db.exec(migration)
    const migrated = await shape(db)
    assert.equal(migrated.refunds, '"InvoiceCheckoutRefund"')
    assert.equal(migrated.captured, 1)
    assert.match(migrated.status ?? "", /'EXCEPTION'.*'REFUNDED'/)
    // The 5s lock timeout is local to the migration.
    assert.equal(migrated.lock, "7s")
  },
)
