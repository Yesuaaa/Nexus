import { expect, test } from "@playwright/test"
import { writeFile } from "node:fs/promises"

test.use({
  trace: "off",
  screenshot: "off",
  video: "off",
  launchOptions: {
    args: [
      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
      "--disable-background-networking",
    ],
  },
})

test("PG-060 T027 actual Next rewrite links guest and signed-in receipts to persistence", async ({
  page,
  request,
}, info) => {
  const origin = process.env.NEXUS_E2E_BASE_URL
  const controlOrigin = process.env.API_PROXY_TARGET
  const key = process.env.PG060_REWRITE_KEY ?? ""
  expect(origin).toBe("http://127.0.0.1:51861")
  expect(controlOrigin).toBe("http://127.0.0.1:51862")
  expect(key).toMatch(/^[a-f0-9]{32}$/)
  const control = (path: string) =>
    request.get(`${controlOrigin}/__pg060/${path}`, {
      headers: { "x-pg060-key": key },
    })
  const fixtureResponse = await control("fixture")
  expect(fixtureResponse.status()).toBe(200)
  const fixture = (await fixtureResponse.json()) as {
    owner: { id: string; token: string }
    admin: { id: string; token: string }
    service: { id: string; slug: string; packageId: string }
  }
  const { service } = fixture
  await page.setExtraHTTPHeaders({ "x-pg060-browser-lane": "chromium" })
  const browser: {
    path: string
    method: string
    status: number
    correlation: string | null
    receiptId: string | null
  }[] = []
  page.on("response", (response) => {
    const url = new URL(response.url())
    if (
      url.origin === origin &&
      /^\/api\/(public\/services|client\/service-requests|client\/services)/.test(
        url.pathname,
      )
    ) {
      browser.push({
        path: url.pathname,
        method: response.request().method(),
        status: response.status(),
        correlation: response.headers()["x-correlation-id"] ?? null,
        receiptId: response.headers()["x-pg060-receipt"] ?? null,
      })
    }
  })
  try {
    const list = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/public/services" &&
        response.request().method() === "GET",
    )
    await page.goto("/explore/services")
    const publicList = await list
    expect(publicList.status()).toBe(200)
    expect(
      (
        (await publicList.json()) as { services: { id: string }[] }
      ).services.map(({ id }) => id),
    ).toEqual([service.id])
    await page.goto(`/explore/services/${service.slug}`)
    await expect(
      page.getByRole("heading", {
        name: "Synthetic Website Design",
        exact: true,
      }),
    ).toBeVisible()
    await page.getByRole("link", { name: "Start your Inquiry" }).click()
    for (const [label, value] of [
      ["First name", "Alex"],
      ["Last name", "Rivera"],
      ["Email", "pg060-guest@example.test"],
      ["Contact number", "+639123456789"],
      ["Subject", "Website redesign"],
      ["Message", "Please review the website redesign."],
    ])
      await page.getByLabel(label, { exact: true }).fill(value)
    await page.locator("#inquiry-termsAccepted").check()
    await page.locator("#inquiry-agreed").check()
    const guest = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname ===
          `/api/public/services/${service.id}/inquiries` &&
        response.request().method() === "POST",
    )
    await page
      .getByRole("button", { name: "Send inquiry", exact: true })
      .click()
    const guestResponse = await guest
    expect(guestResponse.status()).toBe(201)
    const { inquiry } = (await guestResponse.json()) as {
      inquiry: { id: string }
    }
    await expect(
      page.getByText(`INQ-${inquiry.id}`, { exact: true }),
    ).toBeVisible()

    const denial = await page.evaluate(async (adminToken) => {
      const anonymous = await fetch("/api/client/services")
      const admin = await fetch("/api/client/services", {
        headers: { authorization: `Bearer ${adminToken}` },
      })
      return { anonymous: anonymous.status, admin: admin.status }
    }, fixture.admin.token)
    expect(denial).toEqual({ anonymous: 401, admin: 403 })

    await page.evaluate(
      (token) => sessionStorage.setItem("nexus.auth.token", token),
      fixture.owner.token,
    )
    await page.goto(`/login?service=${service.id}`)
    await expect(page).toHaveURL(
      new RegExp(`/services\\?service=${service.id}$`),
    )
    await page
      .getByRole("button", { name: "Select Starter", exact: true })
      .click()
    await page.getByRole("button", { name: "Continue to requirements" }).click()
    await page
      .getByRole("textbox", { name: "Project goals", exact: true })
      .fill("Synthetic rewrite goal")
    await page
      .getByRole("textbox", { name: "Project requirements", exact: true })
      .fill("Synthetic rewrite requirements")
    await page
      .getByRole("textbox", { name: "Expected timeline", exact: true })
      .fill("Two weeks")
    await page
      .getByRole("button", { name: "Save requirements", exact: true })
      .click()
    const sent = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/client/service-requests" &&
        response.request().method() === "POST",
    )
    await page
      .getByRole("button", {
        name: "Submit service request for review",
        exact: true,
      })
      .click()
    const sentResponse = await sent
    expect(sentResponse.status()).toBe(201)
    const { serviceRequest } = (await sentResponse.json()) as {
      serviceRequest: { id: string }
    }
    const state = (await (await control("state")).json()) as {
      changed: string[]
      inquiries: object[]
      requests: object[]
      logs: object[]
      receipts: {
        path: string
        method: string
        status: number
        actor: string | null
        correlation: string | null
        receiptId: string
        transport: string
      }[]
    }
    expect(state.inquiries).toEqual([
      expect.objectContaining({
        id: inquiry.id,
        serviceId: service.id,
        termsVersion: "1",
        termsAcceptedAt: expect.any(String),
      }),
    ])
    expect(state.requests).toEqual([
      expect.objectContaining({
        id: serviceRequest.id,
        clientId: fixture.owner.id,
        serviceId: service.id,
        packageId: service.packageId,
        quotedPrice: 1250.5,
      }),
    ])
    expect(state.logs).toEqual([
      expect.objectContaining({
        event: "REQUEST_SUBMITTED",
        actorId: fixture.owner.id,
        subjectId: serviceRequest.id,
      }),
    ])
    expect(state.changed).toEqual([
      "ServiceInquiry",
      "ServiceOperationLog",
      "ServiceRequest",
    ])
    for (const event of browser) {
      expect(event.receiptId).toBeTruthy()
      expect(state.receipts).toContainEqual(
        expect.objectContaining({ ...event, transport: "browser-rewrite" }),
      )
      if (event.path.startsWith("/api/client/"))
        expect(event.correlation).toBeTruthy()
    }
    expect(state.receipts).toContainEqual(
      expect.objectContaining({
        path: `/api/public/services/${service.slug}`,
        method: "GET",
        status: 200,
        transport: "direct",
      }),
    )
  } finally {
    const state = await control("state")
    if (state.ok()) {
      await writeFile(
        info.outputPath("correlated-receipts.json"),
        JSON.stringify(
          {
            sourceRevision: process.env.PG060_SOURCE_REVISION,
            attempt: process.env.PG060_REWRITE_ATTEMPT,
            owner: fixture.owner.id,
            admin: fixture.admin.id,
            service,
            browser,
            independentlyObserved: await state.json(),
          },
          null,
          2,
        ),
      )
    }
  }
})
