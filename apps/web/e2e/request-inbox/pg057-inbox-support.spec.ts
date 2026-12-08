import { expect, test, type Page } from "@playwright/test"
import { accountFor, restoreSession } from "../regression-support"

const department = { id: "qa-support", name: "QA Support" }
function item(id: string, status = "SUBMITTED") {
  return {
    id,
    status,
    referenceNumber: `QA-${id}`,
    title: "QA Booking",
    service: { id: "service-support", name: "QA Support Service" },
    client: {
      fullName: "QA Client",
      email: "qa@example.com",
      contactNumber: "09000000000",
    },
    acceptedDepartmentId: null,
    acceptedAt: null,
    packageName: "QA package",
    preferredSpecialistName: null,
    expectedTimeline: "QA timeline",
    projectGoals: `QA goals ${id}`,
    projectRequirements: "QA requirements",
    additionalDetails: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  }
}
type Item = ReturnType<typeof item>
async function session(page: Page) {
  await restoreSession(page, "STAFF")
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({
      json: { user: accountFor("STAFF", { headOf: department }) },
    }),
  )
}
const trigger = (page: Page, id: string) =>
  page.getByRole("button", {
    name: `More actions for request ${id}`,
    exact: true,
  })

test("PG-057 supporting Chromium observations for directory, drawer and decisions", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(90_000)
  async function lane(name: string, run: (page: Page) => Promise<void>) {
    await test.step(name, async () => {
      const context = await browser.newContext({ baseURL })
      try {
        const page = await context.newPage()
        await session(page)
        await run(page)
      } catch (error) {
        expect
          .soft(
            false,
            `${name}: ${error instanceof Error ? error.message : "lane failed"}`,
          )
          .toBe(true)
      } finally {
        await context.close()
      }
    })
  }
  await lane(
    "T013 V069 V071 A052 initial failure, explicit retry, empty",
    async (page) => {
      let failed = true
      await page.route("**/api/request-inbox?*", (route) =>
        failed
          ? route.fulfill({
              status: 503,
              json: { error: "Synthetic first load failure" },
            })
          : route.fulfill({
              json: {
                department,
                serviceRequests: [],
                total: 0,
                page: 1,
                pageSize: 10,
              },
            }),
      )
      await page.goto("/request-inbox")
      const section = page.getByRole("region", { name: "Department bookings" })
      await expect(section.getByRole("alert")).toContainText(
        "Synthetic first load failure",
        { timeout: 5000 },
      )
      failed = false
      await section.getByRole("button", { name: "Try again" }).click()
      await expect(
        section.getByText("No requests match this view."),
      ).toBeVisible({ timeout: 5000 })
      await test.info().attach("V069-observation", {
        body: JSON.stringify({ initial: 503, retry: 200, empty: true }),
        contentType: "application/json",
      })
    },
  )
  await lane(
    "T013 V068 V070 A050 A053 sort/filter params and last-page recovery",
    async (page) => {
      const observed: {
        page: number
        view: string | null
        sort: string | null
        dir: string | null
      }[] = []
      let shrank = false
      await page.route("**/api/request-inbox?*", (route) => {
        const query = new URL(route.request().url()).searchParams
        const pageNumber = Number(query.get("page"))
        if (pageNumber === 3) shrank = true
        observed.push({
          page: pageNumber,
          view: query.get("view"),
          sort: query.get("sortBy"),
          dir: query.get("sortDir"),
        })
        return route.fulfill({
          json: {
            department,
            serviceRequests:
              pageNumber === 3 ? [] : [item(`directory-page-${pageNumber}`)],
            total: shrank ? 12 : 21,
            page: pageNumber,
            pageSize: 10,
          },
        })
      })
      await page.goto("/request-inbox")
      await page.getByRole("button", { name: "Page 3", exact: true }).click()
      await expect(trigger(page, "directory-page-2")).toBeVisible()
      expect(observed.some(({ page }) => page === 3)).toBe(true)
      expect(observed[observed.length - 1].page).toBe(2)
      await page.getByRole("combobox", { name: "Filter requests" }).click()
      await page.getByRole("option", { name: "Pending", exact: true }).click()
      await expect
        .poll(() => observed.at(-1))
        .toMatchObject({ view: "pending", page: 1 })
      await page
        .getByRole("button", { name: "Sort by reference", exact: true })
        .click()
      await expect
        .poll(() => observed.at(-1))
        .toMatchObject({
          view: "pending",
          page: 1,
          sort: "reference",
          dir: "asc",
        })
      await test.info().attach("V070-observation", {
        body: JSON.stringify(observed),
        contentType: "application/json",
      })
    },
  )
  await lane(
    "T014 V074 A054 A055 direct exact query with same-prefix row",
    async (page) => {
      const wanted = item("qa-direct")
      const neighbor = item("qa-direct-other")
      await page.route("**/api/request-inbox?*", (route) =>
        route.fulfill({
          json: {
            department,
            serviceRequests: [neighbor, wanted],
            total: 2,
            page: 1,
            pageSize: 10,
          },
        }),
      )
      await page.route("**/api/request-inbox/qa-direct*", (route) =>
        route.fulfill({
          json: {
            serviceRequest: route.request().url().endsWith(wanted.id)
              ? wanted
              : neighbor,
          },
        }),
      )
      await page.goto("/request-inbox?request=qa-direct")
      const drawer = page.getByRole("dialog")
      await expect(drawer).toContainText("QA goals qa-direct")
      await expect(drawer).not.toContainText("QA goals qa-direct-other")
      await page.goto("/request-inbox?request=bad.id")
      await expect(trigger(page, neighbor.id)).toBeVisible()
      await expect(drawer).toHaveCount(0)
    },
  )
  for (const width of [390, 1440]) {
    await lane(`T014 V072 V075 A056–A058 A100 ${width}px`, async (page) => {
      await page.setViewportSize({ width, height: 950 })
      const one = item("qa-one")
      const two = item("qa-two")
      await page.route("**/api/request-inbox?*", (route) =>
        route.fulfill({
          json: {
            department,
            serviceRequests: [one, two],
            total: 2,
            page: 1,
            pageSize: 10,
          },
        }),
      )
      await page.route("**/api/request-inbox/qa-*", (route) =>
        route.fulfill({
          json: {
            serviceRequest: route.request().url().endsWith("qa-one")
              ? one
              : two,
          },
        }),
      )
      await page.goto("/request-inbox")
      const table = page.getByRole("table", { name: "Department requests" })
      const bounds = await table.boundingBox()
      expect(bounds).not.toBeNull()
      expect(bounds?.width ?? 0).toBeGreaterThan(0)
      expect(bounds?.width ?? 0).toBeLessThanOrEqual(width)
      const opener = trigger(page, two.id)
      await opener.focus()
      await page.keyboard.press("Enter")
      const review = page.getByRole("menuitem", { name: "Review request" })
      await expect(review).toBeVisible()
      await review.press("Enter")
      const drawer = page.getByRole("dialog")
      await expect(drawer).toContainText("QA-qa-two", { timeout: 5000 })
      await expect(drawer).toContainText("QA goals qa-two")
      await expect(
        drawer.getByRole("button", { name: "Close request details" }),
      ).toBeVisible()
      await page.keyboard.press("Escape")
      await expect(drawer).toHaveCount(0)
      await test.info().attach(`V072-${width}-observation`, {
        body: JSON.stringify({
          width,
          tableWidth: bounds?.width,
          target: two.id,
          active: await page.evaluate(() => document.activeElement?.id),
        }),
        contentType: "application/json",
      })
      await expect(opener).toBeFocused({ timeout: 4000 })
    })
  }
  await lane("T015 V078 V079 V080 decline, cancel and delete", async (page) => {
    let row: Item | null = item("qa-decision")
    const writes: string[] = []
    await page.route("**/api/request-inbox?*", (route) =>
      route.fulfill({
        json: {
          department,
          serviceRequests: row ? [row] : [],
          total: row ? 1 : 0,
          page: 1,
          pageSize: 10,
        },
      }),
    )
    await page.route("**/api/request-inbox/qa-decision**", async (route) => {
      const method = route.request().method()
      if (method === "POST") {
        writes.push("decline")
        row = item("qa-decision", "CLOSED")
      }
      if (method === "DELETE") {
        writes.push("delete")
        row = null
        await route.fulfill({ status: 204 })
      } else {
        await route.fulfill({ json: { serviceRequest: row } })
      }
    })
    await page.goto("/request-inbox")
    await trigger(page, "qa-decision").click()
    await page.getByRole("menuitem", { name: "Review request" }).click()
    await page
      .getByRole("button", { name: "Decline request", exact: true })
      .click()
    await page
      .getByRole("dialog", { name: "Decline this request?" })
      .getByRole("button", { name: "Cancel", exact: true })
      .click()
    expect(writes).toEqual([])
    await page
      .getByRole("button", { name: "Decline request", exact: true })
      .click()
    await page
      .getByRole("dialog", { name: "Decline this request?" })
      .getByRole("button", { name: "Decline request", exact: true })
      .click()
    await expect(page.getByRole("dialog")).toContainText(
      "This booking is no longer awaiting acceptance.",
    )
    await page.getByRole("button", { name: "Close request details" }).click()
    await trigger(page, "qa-decision").click()
    await page.getByRole("menuitem", { name: "Delete request" }).click()
    await page
      .getByRole("dialog", { name: "Delete this request?" })
      .getByRole("button", { name: "Delete request" })
      .click()
    await expect(trigger(page, "qa-decision")).toHaveCount(0)
    expect(writes).toEqual(["decline", "delete"])
  })
  await lane(
    "T014 V073 A058 measured table container threshold",
    async (page) => {
      await page.setViewportSize({ width: 1150, height: 900 })
      await page.route("**/api/request-inbox?*", (route) =>
        route.fulfill({
          json: {
            department,
            serviceRequests: [item("qa-threshold")],
            total: 1,
            page: 1,
            pageSize: 10,
          },
        }),
      )
      await page.goto("/request-inbox")
      const table = page.getByRole("table", { name: "Department requests" })
      const control = trigger(page, "qa-threshold")
      await expect(control).toBeVisible()
      const measurements = []
      for (const desired of [799, 800, 801]) {
        let width = 1150
        let measured = 0
        for (let index = 0; index < 8; index++) {
          await page.setViewportSize({ width, height: 900 })
          measured = (await table.boundingBox())?.width ?? 0
          if (Math.abs(measured - desired) < 0.55) break
          width += Math.round(desired - measured)
        }
        measurements.push({ desired, viewport: width, measured })
        expect.soft(Math.abs(measured - desired)).toBeLessThan(0.55)
        await control.focus()
        await expect(control).toBeFocused()
      }
      await test.info().attach("V073-observation", {
        body: JSON.stringify(measurements),
        contentType: "application/json",
      })
    },
  )
  for (const status of [403, 404, 409]) {
    await lane(
      `T015 V082-${status} V083 A059 A062 guarded accept recovery`,
      async (page) => {
        const target = item("qa-guarded")
        let posted = 0
        let listReads = 0
        let detailReads = 0
        let replied = false
        let release!: () => void
        const gate = new Promise<void>((resolve) => {
          release = resolve
        })
        await page.route("**/api/request-inbox?*", (route) => {
          listReads++
          return route.fulfill({
            json: {
              department,
              serviceRequests: replied ? [] : [target],
              total: replied ? 0 : 1,
              page: 1,
              pageSize: 10,
            },
          })
        })
        await page.route("**/api/request-inbox/qa-guarded", (route) => {
          detailReads++
          return replied
            ? route.fulfill({
                status: 404,
                json: { error: "QA request no longer visible" },
              })
            : route.fulfill({ json: { serviceRequest: target } })
        })
        await page.route(
          "**/api/request-inbox/qa-guarded/accept",
          async (route) => {
            posted++
            await gate
            replied = true
            await route.fulfill({
              status,
              json: { error: "QA guarded refusal" },
            })
          },
        )
        await page.goto("/request-inbox")
        await trigger(page, target.id).click()
        await page.getByRole("menuitem", { name: "Review request" }).click()
        const control = page.getByRole("button", {
          name: "Accept request",
          exact: true,
        })
        const before = { listReads, detailReads }
        try {
          await control.click()
          await expect(
            page.getByRole("button", { name: /Accepting/ }),
          ).toBeDisabled()
          await expect.poll(() => posted).toBe(1)
          await page.keyboard.press("Enter")
        } finally {
          release()
        }
        await expect(
          page.getByRole("dialog").getByText("QA request no longer visible"),
        ).toBeVisible({ timeout: 5000 })
        await expect(trigger(page, target.id)).toHaveCount(0)
        expect(listReads).toBeGreaterThan(before.listReads)
        expect(detailReads).toBeGreaterThan(before.detailReads)
        expect(posted).toBe(1)
        await test.info().attach(`V082-${status}-observation`, {
          body: JSON.stringify({ posted, status, listReads, detailReads }),
          contentType: "application/json",
        })
      },
    )
  }
  await lane(
    "T012 V066 supporting ADMIN heading and read denial",
    async (page) => {
      let readCount = 0
      await page.route("**/api/auth/me", (route) =>
        route.fulfill({
          json: { user: accountFor("ADMIN", { headOf: department }) },
        }),
      )
      await page.route("**/api/request-inbox?*", (route) => {
        readCount++
        return route.fulfill({
          status: 403,
          json: { error: "QA no authority" },
        })
      })
      await page.goto("/request-inbox")
      await expect(page).toHaveURL(/\/module$/)
      await expect(
        page.getByRole("heading", { name: "Request Inbox", exact: true }),
      ).toHaveCount(0)
      await expect(
        page.getByRole("link", { name: "Request Inbox", exact: true }),
      ).toHaveCount(0)
      expect(readCount).toBe(0)
      await test.info().attach("V066-observation", {
        body: JSON.stringify({ denied: true, readCount }),
        contentType: "application/json",
      })
    },
  )
  for (const operation of ["accept", "delete"] as const) {
    await lane(
      `T015 V081-${operation} A061 retry after temporary failure`,
      async (page) => {
        let current: Item | null = item(
          "qa-retry",
          operation === "delete" ? "CLOSED" : "SUBMITTED",
        )
        const statuses: number[] = []
        await page.route("**/api/request-inbox?*", (route) =>
          route.fulfill({
            json: {
              department,
              serviceRequests: current ? [current] : [],
              total: current ? 1 : 0,
              page: 1,
              pageSize: 10,
            },
          }),
        )
        await page.route("**/api/request-inbox/qa-retry**", async (route) => {
          if (route.request().method() === "GET") {
            await route.fulfill({ json: { serviceRequest: current } })
            return
          }
          if (!statuses.length) {
            statuses.push(503)
            await route.fulfill({
              status: 503,
              json: { error: "QA temporary failure" },
            })
            return
          }
          if (operation === "delete") {
            statuses.push(204)
            current = null
            await route.fulfill({ status: 204 })
          } else {
            statuses.push(200)
            current = {
              ...item("qa-retry", "UNDER_REVIEW"),
              acceptedDepartmentId: null,
            }
            await route.fulfill({ json: { serviceRequest: current } })
          }
        })
        await page.goto("/request-inbox")
        await trigger(page, "qa-retry").click()
        await page
          .getByRole("menuitem", {
            name: operation === "delete" ? "Delete request" : "Review request",
          })
          .click()
        const button = page.getByRole("dialog").getByRole("button", {
          name: operation === "delete" ? "Delete request" : "Accept request",
          exact: true,
        })
        await button.click()
        await expect(
          page.getByText("QA temporary failure").first(),
        ).toBeVisible()
        await expect(page.locator("#request-actions-qa-retry")).toBeVisible()
        await expect(button).toBeEnabled()
        await button.click()
        await expect
          .poll(() => statuses)
          .toEqual([503, operation === "delete" ? 204 : 200])
        if (operation === "delete")
          await expect(trigger(page, "qa-retry")).toHaveCount(0)
        else
          await expect(
            page
              .getByRole("dialog")
              .getByRole("button", { name: "Start conversation" }),
          ).toBeVisible()
        await test.info().attach(`V081-${operation}-observation`, {
          body: JSON.stringify({ statuses, retryWasEnabled: true }),
          contentType: "application/json",
        })
      },
    )
  }
})
