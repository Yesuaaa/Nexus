import { expect, test, type Page } from "@playwright/test"
import type { Service } from "../../src/features/services/api/services-api"
import { restoreSession } from "../regression-support"
import { responseGate } from "../support/pg021-response-gate"

const timestamp = "2026-01-01T00:00:00.000Z"
const services: (Service & { bookingAvailable: boolean })[] = [
  "Alpha",
  "Beta",
].map((name) => ({
  id: name.toLowerCase(),
  name,
  description: `${name} synthetic service`,
  iconKey: "design",
  imageUrl: null,
  imageAltText: null,
  clientRequirements: [],
  requiresConsultation: false,
  requiresAgreement: true,
  requiresPayment: true,
  requiresQuotationApproval: false,
  consultationNotes: null,
  keyBenefits: [],
  isActive: true,
  bookingAvailable: true,
  pricingTemplateId: null,
  pricingTemplate: null,
  departments: [],
  createdAt: timestamp,
  updatedAt: timestamp,
  packages: [
    {
      id: `${name.toLowerCase()}-starter`,
      name: `${name} Starter`,
      description: "Synthetic package",
      currency: "PHP",
      amount: "1250.50",
      pricingModel: "FIXED",
      billingInterval: null,
      includedFeatures: ["Synthetic feature"],
      isPricingPublic: true,
      isActive: true,
      isRecommended: true,
      displayOrder: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
  ],
}))
const catalog = (page: Page) =>
  page.getByRole("main", { name: "Services catalog" })
const explore = (page: Page, name: string) =>
  catalog(page).getByRole("button", { name: `Explore ${name}`, exact: true })
const selectPlan = (page: Page, name: string) =>
  catalog(page).getByRole("button", {
    name: `Select ${name} Starter`,
    exact: true,
  })
async function enterRequirements(page: Page) {
  await page.getByRole("button", { name: "Continue to requirements" }).click()
  await page
    .getByRole("textbox", { name: "Project goals", exact: true })
    .fill("Synthetic goals")
  await page
    .getByRole("textbox", { name: "Project requirements", exact: true })
    .fill("Synthetic requirements")
  await page
    .getByRole("textbox", { name: "Expected timeline", exact: true })
    .fill("Two weeks")
  await page
    .getByRole("button", { name: "Save requirements", exact: true })
    .click()
}

test("PG-060 T018 client service handoff and account-isolated draft", async ({
  page,
}) => {
  for (const [variant, draft, accountId] of [
    ["V099", undefined, "pg060-owner"],
    ["V100", { serviceId: "alpha", packageId: "alpha-starter" }, "pg060-owner"],
    ["V101", { serviceId: "alpha", packageId: "retired" }, "pg060-owner"],
    ["V102", { serviceId: "removed", packageId: "retired" }, "pg060-owner"],
    [
      "V103",
      { serviceId: "alpha", packageId: "alpha-starter" },
      "pg060-foreign",
    ],
  ] as const) {
    await test.step(variant, async () => {
      const fresh = await page.context().newPage()
      try {
        await restoreSession(fresh, "USER", {
          account: { id: accountId },
          initialServices: services,
        })
        if (draft)
          await fresh.addInitScript(
            (fields) =>
              sessionStorage.setItem(
                "nexus.services.draft.pg060-owner",
                JSON.stringify({
                  ...fields,
                  step: 2,
                  specialistId: null,
                  submissionKey: null,
                  requirements: {
                    goals: "Synthetic retained goals",
                    requirements: "Synthetic retained requirements",
                    expectedTimeline: "Two weeks",
                    additionalDetails: "",
                  },
                }),
              ),
            draft,
          )
        await fresh.goto("/services?service=beta")
        await expect(
          selectPlan(
            fresh,
            variant === "V100" || variant === "V101" ? "Alpha" : "Beta",
          ),
        ).toBeVisible()
        if (variant === "V101") {
          await expect(catalog(fresh)).toContainText(
            "Your package is no longer available.",
          )
          await selectPlan(fresh, "Alpha").click()
          await fresh
            .getByRole("button", { name: "Continue to requirements" })
            .click()
          await expect(
            fresh.getByRole("textbox", { name: "Project goals", exact: true }),
          ).toHaveValue("Synthetic retained goals")
        }
        if (variant === "V102") {
          expect(
            await fresh.evaluate(() =>
              sessionStorage.getItem("nexus.services.draft.pg060-owner"),
            ),
          ).not.toContain('"serviceId":"removed"')
        }
        if (variant === "V103") {
          expect(
            await fresh.evaluate(() =>
              sessionStorage.getItem("nexus.services.draft.pg060-owner"),
            ),
          ).toContain('"serviceId":"alpha"')
        }
      } finally {
        await fresh.close()
      }
    })
  }
  for (const [variant, confirm] of [
    ["V104", true],
    ["V105", false],
  ] as const) {
    await test.step(variant, async () => {
      const fresh = await page.context().newPage()
      try {
        await restoreSession(fresh, "USER", { initialServices: services })
        await fresh.goto("/services")
        await explore(fresh, "Alpha").click()
        await enterRequirements(fresh)
        await fresh.getByRole("button", { name: "Back to packages" }).click()
        await fresh.getByRole("button", { name: "Back to services" }).click()
        await explore(fresh, "Beta").click()
        const dialog = fresh.getByRole("dialog", {
          name: "Start with a different service?",
        })
        await expect(dialog).toBeVisible()
        await dialog
          .getByRole("button", {
            name: confirm ? "Change service" : "Keep current draft",
          })
          .click()
        await expect(dialog).toBeHidden()
        if (confirm) await expect(selectPlan(fresh, "Beta")).toBeVisible()
        else {
          await explore(fresh, "Alpha").click()
          await expect(selectPlan(fresh, "Alpha")).toBeVisible()
        }
      } finally {
        await fresh.close()
      }
    })
  }
})

test("PG-060 T019 late detail responses cannot replace the selected service", async ({
  page,
}) => {
  for (const [variant, status] of [
    ["V106", 200],
    ["V107", 503],
  ] as const) {
    await test.step(variant, async () => {
      const fresh = await page.context().newPage()
      const gate = responseGate()
      try {
        await restoreSession(fresh, "USER", { initialServices: services })
        await fresh.route("**/api/client/services/alpha", async (route) => {
          await gate.promise
          await route.fulfill({
            status,
            json:
              status === 200
                ? { service: services[0] }
                : { error: "Obsolete error" },
          })
        })
        await fresh.goto("/services")
        const sent = fresh.waitForRequest((request) =>
          request.url().endsWith("/api/client/services/alpha"),
        )
        await explore(fresh, "Alpha").click()
        await sent
        await explore(fresh, "Beta").click()
        await expect(selectPlan(fresh, "Beta")).toBeVisible()
        const delivered = fresh.waitForResponse((response) =>
          response.url().endsWith("/api/client/services/alpha"),
        )
        gate.resolve()
        const obsolete = await delivered
        expect(obsolete.status()).toBe(status)
        expect(await obsolete.finished()).toBeNull()
        await obsolete.json()
        await fresh.evaluate(
          () =>
            new Promise<void>((resolve) => {
              requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve()),
              )
            }),
        )
        await expect(selectPlan(fresh, "Beta")).toBeVisible()
        await expect(selectPlan(fresh, "Alpha")).toHaveCount(0)
        await expect(
          fresh.getByText("Obsolete error", { exact: true }),
        ).toHaveCount(0)
      } finally {
        gate.resolve()
        await fresh.close()
      }
    })
  }
  await test.step("V108 component teardown", async () => {
    const gate = responseGate()
    try {
      await restoreSession(page, "USER", { initialServices: services })
      await page.route("**/api/**", async (route) => {
        const request = route.request()
        const pathname = new URL(request.url()).pathname
        if (pathname === "/api/auth/logout") {
          expect(request.method()).toBe("POST")
          await route.fulfill({ status: 204 })
        } else if (!request.headers().authorization) {
          await route.fulfill({
            status: 401,
            json: { error: "Authentication required" },
          })
        } else {
          await route.fallback()
        }
      })
      await page.route("**/api/client/services/alpha", async (route) => {
        await gate.promise
        await route
          .fulfill({ json: { service: services[0] } })
          .catch(() => undefined)
      })
      await page.goto("/services")
      const sent = page.waitForRequest((request) =>
        request.url().endsWith("/api/client/services/alpha"),
      )
      await explore(page, "Alpha").click()
      await sent
      await page
        .getByRole("button", { name: "Account menu", exact: true })
        .click()
      const logout = page.waitForResponse(
        (response) => new URL(response.url()).pathname === "/api/auth/logout",
      )
      await page.getByRole("menuitem", { name: "Log out", exact: true }).click()
      expect((await logout).status()).toBe(204)
      gate.resolve()
      await expect(page).toHaveURL(/\/login(?:\?|$)/)
      expect(
        await page.evaluate(() => sessionStorage.getItem("nexus.auth.token")),
      ).toBeNull()
      await expect(catalog(page)).toHaveCount(0)
      await expect(selectPlan(page, "Alpha")).toHaveCount(0)
    } finally {
      gate.resolve()
    }
  })
})

test("PG-060 T020 cold submit feedback and one in-flight request", async ({
  page,
}) => {
  const cold = await page.context().newPage()
  try {
    await restoreSession(cold, "USER", {
      account: { id: "pg060-owner" },
      initialServices: services,
    })
    await cold.addInitScript(() =>
      sessionStorage.setItem(
        "nexus.services.draft.pg060-other",
        "protected sentinel",
      ),
    )
    await cold.route("**/api/client/services/alpha/specialists", (route) =>
      route.fulfill({ json: { specialists: [] } }),
    )
    await cold.route("**/api/client/service-requests", (route) =>
      route.fulfill({
        status: 201,
        json: {
          serviceRequest: {
            id: "pg060-cold",
            referenceNumber: "SR-PG060-COLD",
            status: "SUBMITTED",
            createdAt: timestamp,
          },
        },
      }),
    )
    await cold.goto("/services")
    await explore(cold, "Alpha").click()
    await enterRequirements(cold)
    await cold
      .getByRole("button", {
        name: "Submit service request for review",
        exact: true,
      })
      .click()
    await expect
      .soft(cold.getByText("SR-PG060-COLD", { exact: true }))
      .toBeVisible()
    await expect
      .soft(
        cold.getByText("Service request submitted for review", { exact: true }),
      )
      .toBeVisible()
    await expect.soft(cold.locator("#request-submitted-heading")).toBeFocused()
    expect
      .soft(
        await cold.evaluate(() =>
          sessionStorage.getItem("nexus.services.draft.pg060-owner"),
        ),
      )
      .toBeNull()
    expect
      .soft(
        await cold.evaluate(() =>
          sessionStorage.getItem("nexus.services.draft.pg060-other"),
        ),
      )
      .toBe("protected sentinel")
  } finally {
    await cold.close()
  }
  await restoreSession(page, "USER", {
    account: { id: "pg060-owner" },
    initialServices: services,
  })
  await page.addInitScript(() =>
    sessionStorage.setItem(
      "nexus.services.draft.pg060-other",
      "protected sentinel",
    ),
  )
  await page.route("**/api/client/services/alpha/specialists", (route) =>
    route.fulfill({ json: { specialists: [] } }),
  )
  const delayed = responseGate()
  const submissions: { submissionKey: string }[] = []
  await page.route("**/api/client/service-requests", async (route) => {
    submissions.push(
      route.request().postDataJSON() as { submissionKey: string },
    )
    if (submissions.length === 1) {
      await route.fulfill({
        status: 503,
        json: { error: "Synthetic submission error" },
      })
      return
    }
    await delayed.promise
    await route.fulfill({
      status: 201,
      json: {
        serviceRequest: {
          id: "pg060-request",
          referenceNumber: "SR-PG060",
          status: "SUBMITTED",
          createdAt: timestamp,
        },
      },
    })
  })
  try {
    await page.goto("/services")
    await explore(page, "Alpha").click()
    await enterRequirements(page)
    const send = page.getByRole("button", {
      name: "Submit service request for review",
      exact: true,
    })
    await send.click()
    await expect(
      catalog(page)
        .getByRole("alert")
        .filter({ hasText: /^Synthetic submission error$/ }),
    ).toBeVisible()
    await expect
      .soft(page.getByText("Request not confirmed", { exact: true }))
      .toBeVisible()
    await send.press("Enter")
    await page.keyboard.press("Enter")
    await expect.poll(() => submissions.length).toBe(2)
    await expect(
      page.getByRole("button", { name: "Submitting request…", exact: true }),
    ).toBeDisabled()
    expect(submissions[1].submissionKey).toBe(submissions[0].submissionKey)
    delayed.resolve()
    await expect(page.getByText("SR-PG060", { exact: true })).toBeVisible()
    await expect
      .soft(
        page.getByText("Service request submitted for review", { exact: true }),
      )
      .toBeVisible()
    await expect(page.locator("#request-submitted-heading")).toBeFocused()
    expect(
      await page.evaluate(() =>
        sessionStorage.getItem("nexus.services.draft.pg060-owner"),
      ),
    ).toBeNull()
    expect(
      await page.evaluate(() =>
        sessionStorage.getItem("nexus.services.draft.pg060-other"),
      ),
    ).toBe("protected sentinel")
    expect(submissions).toHaveLength(2)
  } finally {
    delayed.resolve()
  }
})

test("a booking edited after a lost response is never booked twice", async ({
  page,
}) => {
  await restoreSession(page, "USER", { initialServices: services })
  await page.route("**/api/client/services/alpha/specialists", (route) =>
    route.fulfill({ json: { specialists: [] } }),
  )
  const submissions: { submissionKey: string; goals: string }[] = []
  await page.route("**/api/client/service-requests", async (route) => {
    submissions.push(
      route.request().postDataJSON() as {
        submissionKey: string
        goals: string
      },
    )
    if (submissions.length === 1) return route.abort()
    if (submissions.length === 2)
      return route.fulfill({
        status: 409,
        json: {
          error:
            "This request was already submitted with different details. Start a new request to make changes.",
          code: "REQUEST_ALREADY_SUBMITTED",
        },
      })
    return route.fulfill({
      status: 201,
      json: {
        serviceRequest: {
          id: "second-request",
          referenceNumber: "SR-SECOND",
          status: "SUBMITTED",
          createdAt: timestamp,
        },
      },
    })
  })
  await page.goto("/services")
  await explore(page, "Alpha").click()
  await enterRequirements(page)
  const send = page.getByRole("button", {
    name: "Submit service request for review",
    exact: true,
  })
  const alert = catalog(page).getByRole("alert")
  await send.click()
  await expect(alert).toContainText("couldn’t confirm that your request was")
  await page
    .getByRole("textbox", { name: "Project goals", exact: true })
    .fill("Edited goals")
  await send.click()
  await expect(
    alert.getByRole("link", { name: "Booked Requests" }),
  ).toHaveAttribute("href", "/service-requests")
  expect(submissions[1].submissionKey).toBe(submissions[0].submissionKey)
  await alert.getByRole("button", { name: "Start a new request" }).click()
  await expect(alert).toHaveCount(0)
  await send.click()
  await expect(page.getByText("SR-SECOND", { exact: true })).toBeVisible()
  expect(submissions[2].submissionKey).not.toBe(submissions[0].submissionKey)
  expect(submissions[2].goals).toBe("Edited goals")
})

test("a package withdrawn while the form is open reloads the current packages", async ({
  page,
}) => {
  await restoreSession(page, "USER", { initialServices: services })
  await page.route("**/api/client/services/alpha/specialists", (route) =>
    route.fulfill({ json: { specialists: [] } }),
  )
  await page.goto("/services")
  await explore(page, "Alpha").click()
  await enterRequirements(page)
  const renewed = {
    ...services[0],
    packages: [
      {
        ...services[0].packages[0],
        id: "alpha-renewed",
        name: "Alpha Renewed",
      },
    ],
  }
  await page.route("**/api/client/services/alpha", (route) =>
    route.fulfill({ json: { service: renewed } }),
  )
  await page.route("**/api/client/service-requests", (route) =>
    route.fulfill({
      status: 409,
      json: {
        error:
          "This package is no longer available. Go back and choose a current package.",
      },
    }),
  )
  await page
    .getByRole("button", {
      name: "Submit service request for review",
      exact: true,
    })
    .click()
  await expect(
    catalog(page).getByRole("button", { name: "Select Alpha Renewed" }),
  ).toBeVisible()
  await expect(catalog(page)).toContainText(
    "Your package is no longer available.",
  )
})

test("PG-060 T025 portal distinguishes anonymous client and management admission", async ({
  page,
}) => {
  const variants = [
    ["V132", undefined, undefined, "/login"],
    ["V133", "USER", undefined, "/services"],
    ["V134", "STAFF", undefined, "/module"],
    ["V135", "ADMIN", [], "/module"],
    ["V136", "ADMIN", ["services:read"], "/services"],
    ["V137", "SUPERADMIN", undefined, "/services"],
  ] as const
  for (const [variant, role, permissions, destination] of variants) {
    await test.step(variant, async () => {
      const fresh = await page.context().newPage()
      try {
        if (role)
          await restoreSession(
            fresh,
            role,
            permissions
              ? {
                  account: { permissions: [...permissions] },
                  initialServices: services,
                }
              : { initialServices: services },
          )
        await fresh.goto("/services")
        await expect(fresh).toHaveURL(new RegExp(`${destination}(?:\\?|$)`))
        if (destination === "/services") {
          await expect(
            fresh.getByRole("main", {
              name: role === "USER" ? "Services catalog" : "Service management",
            }),
          ).toBeVisible()
        } else {
          await expect(catalog(fresh)).toHaveCount(0)
          await expect(
            fresh.getByRole("main", { name: "Service management" }),
          ).toHaveCount(0)
        }
      } finally {
        await fresh.close()
      }
    })
  }
  for (const [variant, error] of [
    ["V138", "Invalid or expired session"],
    ["V139", "Account is disabled"],
  ] as const) {
    await test.step(variant, async () => {
      const fresh = await page.context().newPage()
      try {
        await restoreSession(fresh, "USER", { initialServices: services })
        await fresh.route(/\/api\/auth\/(me|refresh)$/, (route) =>
          route.fulfill({ status: 401, json: { error } }),
        )
        await fresh.goto("/services")
        await expect(fresh).toHaveURL(/\/login(?:\?|$)/)
        await expect(catalog(fresh)).toHaveCount(0)
        await expect(
          fresh.getByRole("main", { name: "Service management" }),
        ).toHaveCount(0)
      } finally {
        await fresh.close()
      }
    })
  }
})

test("PG-060 T022 catalog aborts transport and rejects delivered stale responses", async ({
  page,
}, info) => {
  info.setTimeout(90_000)
  const record = (name: string) => ({
    id: "service-1",
    slug: "test-service",
    name,
    description: "Synthetic",
    iconKey: "design",
    imageUrl: null,
    imageAltText: null,
    clientRequirements: [],
    keyBenefits: [],
    pricing: null,
    packages: [],
  })
  const listing = (name: string, requestedPage = 1) => ({
    services: [record(name)],
    total: 13,
    pageSize: 12,
    page: requestedPage,
  })
  const failures: unknown[] = []
  for (const [variant, status] of [
    ["V117", 0],
    ["V118", 200],
    ["V119", 503],
  ] as const) {
    const fresh = await page.context().newPage()
    const hold = responseGate()
    try {
      if (status !== 0) {
        await fresh.addInitScript(() => {
          const fetchOriginal = window.fetch.bind(window)
          window.fetch = (input, init) => {
            const value = input instanceof Request ? input.url : String(input)
            const url = new URL(value, location.href)
            if (
              url.pathname === "/api/public/services" &&
              url.searchParams.get("q") === "obsolete"
            ) {
              return fetchOriginal(input, { ...init, signal: undefined })
            }
            return fetchOriginal(input, init)
          }
        })
      }
      await fresh.route("**/api/public/services?*", async (route) => {
        const query = new URL(route.request().url()).searchParams.get("q")
        if (query === "obsolete") {
          await hold.promise
          await route
            .fulfill({
              status: status || 200,
              json:
                status === 503
                  ? { error: "Obsolete failure" }
                  : listing("Obsolete service"),
            })
            .catch((error: unknown) => {
              if (status !== 0) throw error
            })
          return
        }
        await route.fulfill({
          json: listing(
            query === "current" ? "Current service" : "Test Service",
          ),
        })
      })
      await fresh.goto("/explore/services")
      const search = fresh.getByRole("searchbox", { name: "Search services" })
      const isObsolete = (url: string) => {
        const parsed = new URL(url)
        return (
          parsed.pathname === "/api/public/services" &&
          parsed.searchParams.get("q") === "obsolete"
        )
      }
      const started = fresh.waitForRequest(
        (request) => isObsolete(request.url()),
        { timeout: 7000 },
      )
      await search.fill("obsolete")
      await started
      const finished =
        status === 0
          ? fresh.waitForEvent("requestfailed", {
              predicate: (request) => isObsolete(request.url()),
              timeout: 7000,
            })
          : fresh.waitForResponse((response) => isObsolete(response.url()), {
              timeout: 7000,
            })
      void finished.catch(() => undefined)
      await search.fill("current")
      await expect(
        fresh.getByRole("link", { name: "View details for Current service" }),
      ).toBeVisible()
      if (status === 0) {
        const failed = await finished
        expect("failure" in failed && failed.failure()?.errorText).toMatch(
          /aborted|cancelled/i,
        )
        hold.resolve()
      } else {
        hold.resolve()
        const delivered = await finished
        expect("status" in delivered && delivered.status()).toBe(status)
        if ("json" in delivered) await delivered.json()
        await fresh.evaluate(
          () =>
            new Promise<void>((resolve) => {
              requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve()),
              )
            }),
        )
      }
      await expect(
        fresh.getByRole("link", { name: "View details for Current service" }),
      ).toBeVisible()
      await expect(
        fresh.getByRole("link", { name: "View details for Obsolete service" }),
      ).toHaveCount(0)
      await expect(
        fresh.getByText("Obsolete failure", { exact: true }),
      ).toHaveCount(0)
      console.log(
        `PG-060 T022/${variant}: obsolete transport and current result observed`,
      )
    } catch (error) {
      failures.push(new Error(variant, { cause: error }))
    } finally {
      hold.resolve()
      await fresh.close()
    }
  }
  for (const [variant, retry] of [
    ["V120", true],
    ["V121", false],
  ] as const) {
    const fresh = await page.context().newPage()
    try {
      let recoveryEnabled = !retry
      await fresh.route("**/api/public/services?*", async (route) => {
        const params = new URL(route.request().url()).searchParams
        await route.fulfill(
          !recoveryEnabled
            ? { status: 503, json: { error: "Synthetic catalog failure" } }
            : {
                json: listing("Test Service", Number(params.get("page") ?? 1)),
              },
        )
      })
      await fresh.goto("/explore/services")
      if (retry) {
        const retryControl = fresh.getByRole("button", {
          name: "Try again",
          exact: true,
        })
        await expect(retryControl).toBeVisible()
        recoveryEnabled = true
        await retryControl.click()
        await expect(
          fresh.getByRole("link", { name: "View details for Test Service" }),
        ).toBeVisible()
      } else {
        await fresh
          .getByRole("searchbox", { name: "Search services" })
          .fill("Test")
        await expect(fresh).toHaveURL("/explore/services?q=Test")
        await fresh.getByRole("button", { name: "Next page" }).click()
        await expect(
          fresh.getByRole("button", { name: "Page 2" }),
        ).toHaveAttribute("aria-current", "page")
        await fresh
          .getByRole("link", { name: "View details for Test Service" })
          .click()
        await fresh.getByRole("link", { name: "Go Back" }).click()
        await expect(fresh).toHaveURL("/explore/services?q=Test&page=2")
        await expect(
          fresh.getByRole("searchbox", { name: "Search services" }),
        ).toHaveValue("Test")
        await expect(
          fresh.getByRole("button", { name: "Page 2" }),
        ).toHaveAttribute("aria-current", "page")
      }
      console.log(`PG-060 T022/${variant}: recovery verified`)
    } catch (error) {
      console.error(
        `PG-060 T022/${variant}`,
        error instanceof Error ? error.message : String(error),
      )
      failures.push(new Error(variant, { cause: error }))
    } finally {
      await fresh.close()
    }
  }
  if (failures.length)
    throw new AggregateError(failures, "PG-060 public catalog recovery")
})
