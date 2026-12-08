import { expect, test } from "@playwright/test"
import { accountFor, restoreSession } from "../regression-support"

test("PG-057-T017 obsolete list responses cannot replace current request rows", async ({
  page,
}) => {
  await restoreSession(page, "STAFF")
  await page.route("**/api/**", (route) => route.fulfill({ json: {} }))
  const department = { id: "qa-department", name: "QA Department" }
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({
      json: { user: accountFor("STAFF", { headOf: department }) },
    }),
  )
  await page.route("**/api/request-inbox?*", (route) =>
    route.fulfill({
      json: {
        department,
        serviceRequests: [],
        total: 0,
        page: 1,
        pageSize: 10,
      },
    }),
  )
  // A separate browser-side fixture positively resolves an old fetch promise
  // after cancellation, so ignored results are observed apart from abort.
  await page.addInitScript(() => {
    const nativeFetch = window.fetch.bind(window)
    let release: (() => void) | undefined
    window.addEventListener("pg057-release", () => release?.())
    window.fetch = (input, init) => {
      const raw =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.href
            : input.url
      const url = new URL(raw, window.location.href)
      if (url.pathname !== "/api/request-inbox") return nativeFetch(input, init)
      const search =
        url.searchParams.get("search") === "obsolete" &&
        url.searchParams.get("view") === "pending"
          ? "current"
          : url.searchParams.get("search")
      if (search !== "obsolete" && search !== "current")
        return nativeFetch(input, init)
      const record = {
        id: `booking-${search}`,
        referenceNumber: `QA-${search}`,
        title: `Booking ${search}`,
        service: { id: `qa-${search}`, name: `Service ${search}` },
        client: {
          fullName: "QA Client",
          email: "qa@example.com",
          contactNumber: null,
        },
        status: "SUBMITTED",
        acceptedDepartmentId: null,
        acceptedAt: null,
        packageName: search,
        expectedTimeline: "",
        preferredSpecialistName: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      }
      const response = () =>
        Response.json({
          department: { id: "qa-department", name: "QA Department" },
          serviceRequests: [record],
          total: 1,
          page: 1,
          pageSize: 10,
        })
      if (search === "current") return Promise.resolve(response())
      document.documentElement.dataset.pg057Held = "true"
      init?.signal?.addEventListener(
        "abort",
        () => {
          document.documentElement.dataset.pg057Aborted = "true"
        },
        { once: true },
      )
      return new Promise<Response>((resolve) => {
        release = () => {
          document.documentElement.dataset.pg057Delivered = "true"
          resolve(response())
        }
      })
    }
  })
  await page.goto("/request-inbox")
  const search = page.getByRole("searchbox", { name: "Search requests" })
  await search.fill("obsolete")
  await expect(page.locator("html")).toHaveAttribute("data-pg057-held", "true")
  await search.fill("current")
  await expect(page.locator("html")).toHaveAttribute(
    "data-pg057-aborted",
    "true",
  )
  const current = page.getByRole("button", {
    name: "More actions for request booking-current",
    exact: true,
  })
  const obsolete = page.getByRole("button", {
    name: "More actions for request booking-obsolete",
    exact: true,
  })
  await expect(current).toBeVisible()
  await page.evaluate(async () => {
    window.dispatchEvent(new Event("pg057-release"))
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    )
  })
  await expect(page.locator("html")).toHaveAttribute(
    "data-pg057-delivered",
    "true",
  )
  await expect(obsolete).toHaveCount(0)
  await expect(current).toBeVisible()
  await test.step("V085 view replaces an in-flight result", async () => {
    await page.evaluate(() => {
      for (const key of ["pg057Held", "pg057Aborted", "pg057Delivered"])
        delete document.documentElement.dataset[key]
    })
    await search.fill("obsolete")
    await expect(page.locator("html")).toHaveAttribute(
      "data-pg057-held",
      "true",
    )
    const view = page.getByRole("combobox", { name: "Filter requests" })
    await view.click()
    await page.getByRole("option", { name: "Pending", exact: true }).click()
    await expect(page.locator("html")).toHaveAttribute(
      "data-pg057-aborted",
      "true",
    )
    await expect(current).toBeVisible()
    await page.evaluate(async () => {
      window.dispatchEvent(new Event("pg057-release"))
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      )
    })
    await expect(page.locator("html")).toHaveAttribute(
      "data-pg057-delivered",
      "true",
    )
    await expect(obsolete).toHaveCount(0)
    await expect(current).toBeVisible()
    await search.fill("current")
    await view.click()
    await page
      .getByRole("option", { name: "All statuses", exact: true })
      .click()
    await test.info().attach("V085-observation", {
      body: JSON.stringify({
        oldDelivered: true,
        oldApplied: false,
        currentVisible: true,
      }),
      contentType: "application/json",
    })
  })
  await test.step("V086 browser request cancellation is distinct from positive completion", async () => {
    const paused = "**/api/request-inbox?search=cancel-old&*"
    let entered!: () => void
    const started = new Promise<void>((resolve) => {
      entered = resolve
    })
    let finish!: () => void
    const finished = new Promise<void>((resolve) => {
      finish = resolve
    })
    await page.route(paused, async (route) => {
      entered()
      await finished
      try {
        await route.abort()
      } catch {
        // Chromium may already have cancelled the intercepted request.
      }
    })
    const aborted = page.waitForEvent(
      "requestfailed",
      (request) =>
        new URL(request.url()).searchParams.get("search") === "cancel-old",
    )
    try {
      await search.fill("cancel-old")
      await started
      await search.fill("current")
      const request = await aborted
      expect(request.failure()?.errorText).toContain("ERR_ABORTED")
      await expect(current).toBeVisible()
    } finally {
      finish()
    }
  })
  await test.step("V087 drawer close cancels the prior read and reopen shows the current detail", async () => {
    const detailPath = "**/api/request-inbox/booking-current"
    let entered!: () => void
    const started = new Promise<void>((resolve) => {
      entered = resolve
    })
    let finish!: () => void
    const finished = new Promise<void>((resolve) => {
      finish = resolve
    })
    let attempt = 0
    await page.route(detailPath, async (route) => {
      if (++attempt === 1) {
        entered()
        await finished
        try {
          await route.abort()
        } catch {
          // Chromium may already have cancelled the intercepted request.
        }
        return
      }
      const item = {
        id: "booking-current",
        referenceNumber: "QA-current",
        title: "Current booking",
        status: "SUBMITTED",
        packageName: "current",
        acceptedDepartmentId: null,
        acceptedAt: null,
        service: { id: "qa-current", name: "Service current" },
        client: {
          fullName: "QA Client",
          email: "qa@example.com",
          contactNumber: null,
        },
        projectGoals: "Independent current drawer result",
        projectRequirements: "QA requirements",
        additionalDetails: null,
        expectedTimeline: "",
        preferredSpecialistName: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      }
      await route.fulfill({ json: { serviceRequest: item } })
    })
    const cancelled = page.waitForEvent(
      "requestfailed",
      (request) =>
        new URL(request.url()).pathname ===
        "/api/request-inbox/booking-current",
    )
    try {
      await current.click()
      await page.getByRole("menuitem", { name: "Review request" }).click()
      await started
      await page.keyboard.press("Escape")
      await expect(page.getByRole("dialog")).toHaveCount(0)
      expect((await cancelled).failure()?.errorText).toContain("ERR_ABORTED")
      await current.click()
      await page.getByRole("menuitem", { name: "Review request" }).click()
      await expect(
        page.getByRole("dialog").getByText("Independent current drawer result"),
      ).toBeVisible()
    } finally {
      finish()
    }
  })
  await test.step("V087 delayed obsolete drawer payload remains rejected after reopen", async () => {
    await page.getByRole("button", { name: "Close request details" }).click()
    await expect(page.getByRole("dialog")).toHaveCount(0)
    await page.evaluate(() => {
      const prior = window.fetch.bind(window)
      let captured = false
      window.fetch = (input, init) => {
        const raw =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.href
              : input.url
        if (
          captured ||
          new URL(raw, window.location.href).pathname !==
            "/api/request-inbox/booking-current"
        )
          return prior(input, init)
        captured = true
        document.documentElement.dataset.pg057DetailHeld = "true"
        return new Promise<Response>((resolve) => {
          window.addEventListener(
            "pg057-release-detail",
            () => {
              document.documentElement.dataset.pg057DetailDelivered = "true"
              resolve(
                Response.json({
                  serviceRequest: {
                    id: "booking-current",
                    referenceNumber: "QA-current",
                    title: "Obsolete drawer title",
                    status: "SUBMITTED",
                    service: {
                      id: "qa-current",
                      name: "Obsolete drawer service",
                    },
                    projectGoals: "Obsolete drawer result",
                  },
                }),
              )
            },
            { once: true },
          )
        })
      }
    })
    await current.click()
    await page.getByRole("menuitem", { name: "Review request" }).click()
    await expect(page.locator("html")).toHaveAttribute(
      "data-pg057-detail-held",
      "true",
    )
    await page.keyboard.press("Escape")
    await expect(page.getByRole("dialog")).toHaveCount(0)
    await current.click()
    await page.getByRole("menuitem", { name: "Review request" }).click()
    const drawer = page.getByRole("dialog")
    await expect(
      drawer.getByText("Independent current drawer result"),
    ).toBeVisible()
    await page.evaluate(async () => {
      window.dispatchEvent(new Event("pg057-release-detail"))
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      )
    })
    await expect(page.locator("html")).toHaveAttribute(
      "data-pg057-detail-delivered",
      "true",
    )
    await expect(drawer.getByText("Obsolete drawer result")).toHaveCount(0)
    await expect(
      drawer.getByText("Independent current drawer result"),
    ).toBeVisible()
    await test.info().attach("V087-observation", {
      body: JSON.stringify({
        oldDelivered: true,
        staleApplied: false,
        currentDrawerVisible: true,
      }),
      contentType: "application/json",
    })
  })
  await test.step("V088 V089 account teardown suppresses an obsolete list result", async () => {
    await page.getByRole("button", { name: "Close request details" }).click()
    await expect(page.getByRole("dialog")).toHaveCount(0)
    await page.evaluate(() => {
      delete document.documentElement.dataset.pg057Held
      delete document.documentElement.dataset.pg057Delivered
    })
    await search.fill("obsolete")
    await expect(page.locator("html")).toHaveAttribute(
      "data-pg057-held",
      "true",
    )
    await page.getByRole("button", { name: "Account menu" }).click()
    await page.getByRole("menuitem", { name: "Log out", exact: true }).click()
    await expect(page).toHaveURL(/\/(?:internal\/)?login$/)
    await page.evaluate(async () => {
      window.dispatchEvent(new Event("pg057-release"))
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      )
    })
    await expect(page.locator("html")).toHaveAttribute(
      "data-pg057-delivered",
      "true",
    )
    await expect(page.getByRole("main", { name: "Request inbox" })).toHaveCount(
      0,
    )
    expect(
      await page.evaluate(() => sessionStorage.getItem("nexus.auth.token")),
    ).toBeNull()
    await test.info().attach("V089-observation", {
      body: JSON.stringify({
        logout: true,
        obsoleteDelivered: true,
        inboxRemoved: true,
      }),
      contentType: "application/json",
    })
  })
})
