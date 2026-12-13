import assert from "node:assert/strict"
import { test } from "node:test"
import { issueSession } from "../../../src/features/auth/auth.service.js"
import { Role } from "../../../src/generated/prisma/client.js"
import { startPgliteApp } from "../../support/pglite-app.js"

test(
  "local invoice checkout is owner-scoped and records sandbox outcomes without posting money",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const previous = process.env.BILLING_LOCAL_SIMULATOR
    const environment = process.env.NODE_ENV
    process.env.BILLING_LOCAL_SIMULATOR = "true"
    process.env.NODE_ENV = "test"
    t.after(() => {
      if (previous === undefined) delete process.env.BILLING_LOCAL_SIMULATOR
      else process.env.BILLING_LOCAL_SIMULATOR = previous
      if (environment === undefined) delete process.env.NODE_ENV
      else process.env.NODE_ENV = environment
    })
    const user = (name: string, role: Role) =>
      prisma.user.create({
        data: {
          email: name + "@example.test",
          passwordHash: "test-only",
          role,
        },
      })
    const client = await user("checkout-client", Role.USER)
    const other = await user("checkout-other", Role.USER)
    const admin = await user("checkout-admin", Role.ADMIN)
    const superadmin = await user("checkout-superadmin", Role.SUPERADMIN)
    const service = await prisma.service.create({
      data: { name: "Checkout service", description: "Test" },
    })
    const request = await prisma.serviceRequest.create({
      data: { clientId: client.id, serviceId: service.id, title: "Checkout" },
    })
    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber: "CHECKOUT-001",
        clientId: client.id,
        requestId: request.id,
        description: "Test",
        total: "100.00",
        status: "ISSUED",
        issueDate: new Date("2026-11-01"),
        dueDate: new Date("2099-01-01"),
        createdById: admin.id,
      },
    })
    const path = base + "/request-workflows/billing/invoices/" + invoice.id
    const headers = async (actor: typeof client) => ({
      Authorization: "Bearer " + (await issueSession(actor)).token,
      "Content-Type": "application/json",
    })
    const owner = await headers(client)
    const attempt = async (response: Response) =>
      (await response.json()) as { reference: string; status: string }
    const post = (action: string, reference?: string, auth = owner) =>
      fetch(path + "/checkout", {
        method: "POST",
        headers: auth,
        body: JSON.stringify({ action, reference, amount: "0.01" }),
      })
    assert.equal(
      (await post("start", undefined, await headers(other))).status,
      404,
    )
    const started = await post("start")
    assert.equal(started.status, 200, await started.clone().text())
    const first = (await started.json()) as {
      reference: string
      amount: string
    }
    assert.equal(first.amount, "100")
    assert.equal(
      (await attempt(await post("start"))).reference,
      first.reference,
    )
    assert.equal((await post("succeed", "unknown")).status, 404)
    const completions = await Promise.all([
      post("succeed", first.reference),
      post("succeed", first.reference),
    ])
    for (const completion of completions) {
      assert.equal(completion.status, 200)
      assert.equal((await attempt(completion)).status, "SUCCEEDED")
    }
    assert.equal(
      (await attempt(await post("fail", first.reference))).status,
      "SUCCEEDED",
    )
    assert.equal(
      await prisma.serviceOperationLog.count({
        where: { subjectId: invoice.id, event: "INVOICE_CHECKOUT_FINISHED" },
      }),
      1,
    )
    assert.equal(await prisma.invoicePayment.count(), 0)
    const detail = (await (await fetch(path, { headers: owner })).json()) as {
      outstanding: string
      checkouts: { status: string }[]
    }
    assert.equal(detail.outstanding, "100.00")
    assert.equal(detail.checkouts[0].status, "SUCCEEDED")

    const next = await attempt(await post("start"))
    await prisma.invoicePayment.create({
      data: {
        invoiceId: invoice.id,
        amount: "10.00",
        paidAt: new Date(),
        createdById: admin.id,
        idempotencyKey: "2dc129a0-dcc2-4d9c-8f12-8b0ba2862b1d",
      },
    })
    assert.equal(
      (await attempt(await post("succeed", next.reference))).status,
      "EXCEPTION",
    )
    const reconciliation =
      base + "/billing/payments/reconciliation?filter=exceptions"
    assert.equal((await fetch(reconciliation, { headers: owner })).status, 403)
    const review = await fetch(reconciliation, {
      headers: await headers(superadmin),
    })
    assert.equal(review.status, 200)
    assert.equal(((await review.json()) as { total: number }).total, 1)
    assert.equal(await prisma.invoicePayment.count(), 1)
    delete process.env.BILLING_LOCAL_SIMULATOR
    assert.equal((await post("start")).status, 403)
  },
)

function testHostedInvoice(name: string, isTest: boolean) {
  test(name, { timeout: 120_000 }, async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const client = await prisma.user.create({
      data: {
        email: "xendit-invoice@example.test",
        role: "USER",
        passwordHash: "test",
      },
    })
    const environment = {
      NODE_ENV: "production",
      WORKFLOW_XENDIT_DEMO_CLIENT_IDS: isTest ? "*" : "",
      WORKFLOW_XENDIT_TEST_ENABLED: String(isTest),
      XENDIT_TEST_SECRET_KEY: "xnd_development_mock",
      XENDIT_TEST_WEBHOOK_TOKEN: "test-token",
      XENDIT_TEST_PUBLIC_API_ORIGIN: "https://api.example.test",
      WORKFLOW_XENDIT_LIVE_ENABLED: String(!isTest),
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
    const service = await prisma.service.create({
      data: { name: "Service", description: "Test" },
    })
    const request = await prisma.serviceRequest.create({
      data: { clientId: client.id, serviceId: service.id, title: "Invoice" },
    })
    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber: "HOSTED-001",
        requestId: request.id,
        clientId: client.id,
        createdById: client.id,
        description: "Test",
        status: "ISSUED",
        total: "120.00",
        issueDate: new Date("2026-01-01"),
        dueDate: new Date("2099-01-01"),
      },
    })
    const auth = {
      Authorization: "Bearer " + (await issueSession(client)).token,
      "Content-Type": "application/json",
    }
    const path = base + "/request-workflows/billing/invoices/" + invoice.id
    const sessionId = "ps-hosted-invoice"
    const paymentId = "py-hosted-invoice"
    const refundId = "rfd-hosted-invoice"
    const checkoutUrl = isTest
      ? "https://checkout-staging.xendit.co/sessions/ps-hosted-invoice"
      : "https://checkout.xendit.co/invoice-test"
    const apiKey = isTest
      ? environment.XENDIT_TEST_SECRET_KEY
      : environment.XENDIT_LIVE_SECRET_KEY
    let reference = ""
    let completed = false
    let created = 0
    const fetchOriginal = globalThis.fetch
    t.mock.method(
      globalThis,
      "fetch",
      async (
        input: Parameters<typeof fetchOriginal>[0],
        init?: RequestInit,
      ) => {
        const url = new URL(String(input))
        if (url.hostname !== "api.xendit.co") return fetchOriginal(input, init)
        assert.equal(
          new Headers(init?.headers).get("Authorization"),
          `Basic ${Buffer.from(`${apiKey}:`).toString("base64")}`,
        )
        if (url.pathname === "/sessions") {
          created++
          const payload = JSON.parse(String(init?.body)) as {
            reference_id: string
            amount: number
          }
          reference = payload.reference_id
          assert.equal(payload.amount, 120)
        } else if (url.pathname === "/v3/payments/" + paymentId) {
          return Response.json({
            payment_id: paymentId,
            status: "SUCCEEDED",
            currency: "PHP",
            country: "PH",
            capture_method: "AUTOMATIC",
            request_amount: 120,
            captures: [
              {
                capture_amount: 120,
                capture_timestamp: "2026-01-01T00:00:00.000Z",
              },
            ],
          })
        } else if (url.pathname === "/v3/refunds/" + refundId) {
          return Response.json({
            refund_id: refundId,
            payment_id: paymentId,
            status: "SUCCEEDED",
            currency: "PHP",
            amount: 30,
            updated: "2026-01-02T00:00:00.000Z",
          })
        } else {
          assert.equal(url.pathname, "/sessions/" + sessionId)
        }
        return Response.json({
          payment_session_id: sessionId,
          payment_id: paymentId,
          session_type: "PAY",
          mode: "PAYMENT_LINK",
          country: "PH",
          currency: "PHP",
          amount: 120,
          reference_id: reference,
          status: completed ? "COMPLETED" : "ACTIVE",
          payment_link_url: checkoutUrl,
        })
      },
    )
    const checkout = (action: string) =>
      fetch(path + "/checkout", {
        method: "POST",
        headers: auth,
        body: JSON.stringify({ action, amount: "0.01" }),
      })
    assert.equal((await checkout("succeed")).status, 400)
    const started = await checkout("start")
    assert.equal(started.status, 200, await started.clone().text())
    assert.deepEqual(await started.json(), { status: "checkout", checkoutUrl })
    assert.equal((await checkout("start")).status, 200)
    assert.equal(created, 1)
    assert.equal(await prisma.invoicePayment.count(), 0)
    const route = isTest ? "/test" : ""
    const webhookToken = isTest
      ? environment.XENDIT_TEST_WEBHOOK_TOKEN
      : environment.XENDIT_LIVE_WEBHOOK_TOKEN
    const callback = (event: string, data: object, token = webhookToken) =>
      fetch(base + "/webhooks/xendit" + route, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-callback-token": token,
        },
        body: JSON.stringify({ event, data }),
      })
    const capture = { payment_session_id: sessionId }
    assert.equal(
      (await callback("payment_session.completed", capture, "wrong")).status,
      401,
    )
    completed = true
    assert.equal(
      (await callback("payment_session.completed", capture)).status,
      200,
    )
    const checked = await checkout("check")
    assert.equal(checked.status, 200)
    assert.deepEqual(await checked.json(), { status: "verified" })
    assert.equal(await prisma.invoicePayment.count(), isTest ? 0 : 1)
    const attempt = await prisma.invoiceCheckout.findUniqueOrThrow({
      where: { xenditSessionId: sessionId },
    })
    assert.equal(attempt.isTest, isTest)
    assert.equal(attempt.status, "SUCCEEDED")
    const refund = { refund_id: refundId, payment_id: paymentId }
    assert.equal((await callback("refund.succeeded", refund)).status, 200)
    assert.equal((await callback("refund.succeeded", refund)).status, 200)
    assert.equal(await prisma.invoicePayment.count(), isTest ? 0 : 2)
    const returned = await fetch(
      base + "/webhooks/xendit/invoice-return/" + invoice.id,
      { redirect: "manual" },
    )
    assert.equal(returned.status, 303)
    assert.equal(
      returned.headers.get("Location"),
      environment.WEB_ORIGIN + "/billing-logs?invoice=" + invoice.id,
    )
    const detail = await fetch(path, { headers: auth })
    assert.equal(detail.status, 200)
    const invoiceDetail = (await detail.json()) as {
      outstanding: string
      checkoutMode: string
    }
    assert.equal(
      invoiceDetail.checkoutMode,
      isTest ? "xendit-test" : "xendit-live",
    )
    assert.equal(invoiceDetail.outstanding, isTest ? "120.00" : "30.00")
  })
}

testHostedInvoice(
  "Xendit invoice checkout verifies captures and refunds exactly once",
  false,
)

testHostedInvoice(
  "production demo invoice checkout confirms test captures without posting payments",
  true,
)

test(
  "Xendit checkout validates returnTarget and redirects mobile returns to the mobile bridge",
  { timeout: 120_000 },
  async (t) => {
    const { prisma, base } = await startPgliteApp(t)
    const environment = {
      NODE_ENV: "development",
      WORKFLOW_XENDIT_TEST_ENABLED: "true",
      WORKFLOW_XENDIT_DEMO_CLIENT_IDS: "",
      WORKFLOW_XENDIT_LIVE_ENABLED: "false",
      XENDIT_TEST_SECRET_KEY: "xnd_development_mock",
      XENDIT_TEST_WEBHOOK_TOKEN: "mock-test-token",
      XENDIT_TEST_PUBLIC_API_ORIGIN: "https://api.example.test",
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
    const client = await prisma.user.create({
      data: {
        email: "mobile-return-invoice@example.test",
        role: "USER",
        passwordHash: "test",
      },
    })
    const service = await prisma.service.create({
      data: { name: "Mobile Service", description: "Test" },
    })
    const request = await prisma.serviceRequest.create({
      data: { clientId: client.id, serviceId: service.id, title: "Mobile Inv" },
    })
    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber: "MOB-001",
        requestId: request.id,
        clientId: client.id,
        createdById: client.id,
        description: "Test",
        status: "ISSUED",
        total: "250.00",
        issueDate: new Date("2026-01-01"),
        dueDate: new Date("2099-01-01"),
      },
    })
    const auth = {
      Authorization: "Bearer " + (await issueSession(client)).token,
      "Content-Type": "application/json",
    }
    const path = base + "/request-workflows/billing/invoices/" + invoice.id
    let capturedReturnUrl = ""
    let reference = ""
    const fetchOriginal = globalThis.fetch
    t.mock.method(
      globalThis,
      "fetch",
      async (
        input: Parameters<typeof fetchOriginal>[0],
        init?: RequestInit,
      ) => {
        const url = new URL(String(input))
        if (url.hostname !== "api.xendit.co") return fetchOriginal(input, init)
        if (url.pathname === "/sessions") {
          const payload = JSON.parse(String(init?.body)) as {
            reference_id: string
            success_return_url: string
          }
          reference = payload.reference_id
          capturedReturnUrl = payload.success_return_url
        }
        return Response.json({
          payment_session_id: "ps-mobile-inv",
          session_type: "PAY",
          mode: "PAYMENT_LINK",
          country: "PH",
          currency: "PHP",
          amount: 250,
          reference_id: reference,
          status: "ACTIVE",
          payment_link_url: "https://checkout-staging.xendit.co/mobile-inv",
        })
      },
    )

    const invalid = await fetch(path + "/checkout", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ action: "start", returnTarget: "desktop" }),
    })
    assert.equal(invalid.status, 400)

    const started = await fetch(path + "/checkout", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ action: "start", returnTarget: "mobile" }),
    })
    assert.equal(started.status, 200)
    assert.equal(
      capturedReturnUrl,
      `https://api.example.test/api/webhooks/xendit/invoice-return/${invoice.id}?target=mobile`,
    )

    const mobileRedirect = await fetch(
      `${base}/webhooks/xendit/invoice-return/${invoice.id}?target=mobile`,
      { redirect: "manual" },
    )
    assert.equal(mobileRedirect.status, 303)
    assert.equal(
      mobileRedirect.headers.get("location"),
      `https://app.example.test/payments/mobile-return?kind=invoice&invoice=${invoice.id}`,
    )

    const webRedirect = await fetch(
      `${base}/webhooks/xendit/invoice-return/${invoice.id}`,
      { redirect: "manual" },
    )
    assert.equal(webRedirect.status, 303)
    assert.equal(
      webRedirect.headers.get("location"),
      `https://app.example.test/billing-logs?invoice=${invoice.id}`,
    )

    const wfMobileRedirect = await fetch(
      `${base}/webhooks/xendit/return/${request.id}/cancelled?target=mobile`,
      { redirect: "manual" },
    )
    assert.equal(wfMobileRedirect.status, 303)
    assert.equal(
      wfMobileRedirect.headers.get("location"),
      `https://app.example.test/payments/mobile-return?kind=workflow&request=${request.id}&result=cancelled`,
    )
  },
)
