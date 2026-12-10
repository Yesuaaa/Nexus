import { expect, type Page } from "@playwright/test"
import type { ServiceRequestSummary } from "../../src/features/services/api/client-services-api"
import { accountFor, restoreSession } from "../regression-support"

export const routePath = "/service-requests"
export const apiPath = "/api/client/service-requests"
export const readPattern = "**/api/client/service-requests?*"
export const time = "2026-11-12T00:30:00.000Z"

export function row(
  id: string,
  extras: Partial<ServiceRequestSummary> = {},
): ServiceRequestSummary {
  return {
    id,
    referenceNumber: `QA-${id}`,
    title: `Synthetic ${id}`,
    status: "SUBMITTED",
    service: { id: "pg059-service", name: `Service ${id}` },
    package: null,
    packageName: "Synthetic package",
    preferredSpecialist: null,
    preferredSpecialistName: null,
    projectGoals: `Goal ${id}`,
    projectRequirements: `Brief ${id}`,
    expectedTimeline: "One week",
    additionalDetails: null,
    description: "Synthetic details",
    pricingModel: "FIXED",
    quotedPrice: "25000",
    currency: "PHP",
    billingInterval: null,
    createdAt: time,
    updatedAt: time,
    ...extras,
  }
}
export const payload = (
  requests: ServiceRequestSummary[],
  total = requests.length,
  page = 1,
) => ({
  requests,
  total,
  page,
  pageSize: 10,
  summary: { total, pending: total, inProgress: 0, completed: 0, cancelled: 0 },
})

export async function user(page: Page) {
  await restoreSession(page, "USER")
}

export const history = (page: Page) =>
  page.getByRole("main", { name: "Booked requests" })
export const findRow = (page: Page, id: string) =>
  history(page)
    .getByRole("row")
    .filter({ hasText: `QA-${id}` })

export async function openRow(page: Page, id: string, action = "View request") {
  await findRow(page, id)
    .getByRole("button", { name: /More actions for/ })
    .click()
  await page.getByRole("menuitem", { name: action, exact: true }).click()
}

export async function verifyPg059Admission(page: Page) {
  await user(page)
  await page.route(readPattern, (route) => route.fulfill({ json: payload([]) }))
  await page.goto(routePath)
  await expect(
    history(page).getByRole("heading", { name: "Booked Requests" }),
  ).toBeVisible()
  for (const [label, role, headOf] of [
    ["V009", null, null],
    ["V011 current head", "STAFF", { id: "d", name: "Synthetic" }],
    ["V011 former head", "STAFF", null],
  ] as const) {
    await page.evaluate((authenticated) => {
      if (authenticated) {
        sessionStorage.setItem("nexus.auth.token", "test-session")
      } else {
        sessionStorage.removeItem("nexus.auth.token")
        sessionStorage.removeItem("nexus.auth.refreshToken")
      }
    }, Boolean(role))
    await page.unroute(readPattern)
    let reads = 0
    await page.route(readPattern, (route) => {
      reads++
      return route.fulfill({ json: payload([]) })
    })
    await page.route("**/api/auth/me", (route) =>
      role
        ? route.fulfill({ json: { user: accountFor(role, { headOf }) } })
        : route.fulfill({
            status: 401,
            json: { error: "Authentication required" },
          }),
    )
    await page.goto(routePath)
    await expect(page, label).toHaveURL(role ? /\/module$/ : /\/login$/)
    expect(reads, label).toBe(0)
  }
}

export async function verifyPg059Refresh(page: Page) {
  let ready = true
  let shrink = false
  const seen: number[] = []
  await page.route(readPattern, (route) => {
    const p = Number(new URL(route.request().url()).searchParams.get("page"))
    seen.push(p)
    return route.fulfill({
      json: shrink
        ? payload(p === 1 ? [row("only")] : [], 1, p)
        : ready
          ? payload(p === 1 ? [row("visible")] : [row("last")], 11, p)
          : payload([]),
    })
  })
  await page.goto(routePath)
  await openRow(page, "visible")
  await expect(page.getByRole("dialog")).toContainText("Goal visible")
  expect(seen.length).toBeGreaterThanOrEqual(2)
  ready = false
  await page.evaluate(() =>
    window.dispatchEvent(new Event("nexus:data-changed")),
  )
  await expect(page.getByRole("dialog")).toHaveCount(0)
  ready = true
  await page.goto(routePath)
  await page.getByRole("button", { name: "Next page", exact: true }).click()
  await expect(findRow(page, "last")).toBeVisible()
  shrink = true
  await page.evaluate(() =>
    window.dispatchEvent(new Event("nexus:data-changed")),
  )
  await expect(findRow(page, "only")).toBeVisible()
  await expect(page.getByText("Showing 1–1 of 1")).toBeVisible()
  expect(seen.slice(-2)).toEqual([2, 1])
}

export async function verifyPg059Cancellation(page: Page) {
  let current = row("cancel")
  let attempts = 0
  let release!: () => void
  const wait = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(readPattern, (route) =>
    route.fulfill({
      json: payload([
        current,
        row("accepted", { acceptedDepartmentId: "d", status: "UNDER_REVIEW" }),
        row("activated", {
          status: "ACTIVATED",
          project: { id: "activated-project" },
        }),
      ]),
    }),
  )
  await page.route(
    "**/api/client/service-requests/cancel/cancel",
    async (route) => {
      attempts++
      expect(route.request().method()).toBe("POST")
      if (attempts === 1) {
        await wait
        return route.fulfill({
          status: 503,
          json: { error: "Synthetic unavailable" },
        })
      }
      current = { ...current, status: "CANCELLED" }
      return route.fulfill({ json: { success: true } })
    },
  )
  try {
    await page.goto(routePath)
    await openRow(page, "cancel", "Cancel request")
    const dialog = page.getByRole("dialog")
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click()
    await expect(dialog).toHaveCount(0)
    expect(attempts).toBe(0)
    await openRow(page, "cancel", "Cancel request")
    const submit = dialog.getByRole("button", {
      name: "Cancel request",
      exact: true,
    })
    await submit.click()
    await expect(
      dialog.getByRole("button", { name: /Cancelling/ }),
    ).toBeDisabled()
    expect(attempts).toBe(1)
    release()
    await expect(dialog.getByRole("alert")).toContainText(
      "Synthetic unavailable",
    )
    await submit.click()
    await expect(dialog).toHaveCount(0)
    await expect(findRow(page, "cancel")).toContainText("Cancelled")
    expect(attempts).toBe(2)
    // An activated request is cancelled from its project instead.
    for (const [id, shown, hidden] of [
      ["accepted", "Cancel request", "Go to project to cancel"],
      ["activated", "Go to project to cancel", "Cancel request"],
    ]) {
      await findRow(page, id)
        .getByRole("button", { name: /More actions for/ })
        .click()
      await expect(page.getByRole("menuitem", { name: shown })).toBeVisible()
      await expect(page.getByRole("menuitem", { name: hidden })).toHaveCount(0)
      await page.keyboard.press("Escape")
    }
  } finally {
    release()
  }
}

export async function verifyPg059CopyAndWorkspace(page: Page) {
  const accepted = row("a", {
    acceptedDepartmentId: "d",
    status: "UNDER_REVIEW",
  })
  const waiting = row("b", { referenceNumber: null })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (value: string) => {
          if (document.documentElement.dataset.pg059Reject === "1")
            throw new Error("synthetic clipboard rejection")
          document.documentElement.dataset.pg059Copy = value
        },
      },
    })
  })
  await page.route(readPattern, (route) =>
    route.fulfill({ json: payload([accepted, waiting]) }),
  )
  await page.goto(routePath)
  const b = history(page).getByRole("row").filter({ hasText: "Service b" })
  for (const [id, element] of [
    ["a", findRow(page, "a")],
    ["b", b],
  ] as const) {
    await element.getByRole("button", { name: /More actions for/ }).click()
    await page.getByRole("menuitem", { name: "View request" }).click()
    await expect(
      page.getByRole("link", { name: "Open request workspace" }),
    ).toHaveAttribute("href", `/messages?request=${id}`)
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Close", exact: true })
      .click()
    await element.getByRole("button", { name: /More actions for/ }).click()
    await page.getByRole("menuitem", { name: "Copy reference" }).click()
    await expect(page.locator("html")).toHaveAttribute(
      "data-pg059-copy",
      id === "a" ? "QA-a" : "b",
    )
    console.log(
      JSON.stringify({
        variant: "V068",
        id,
        clipboard: id === "a" ? "QA-a" : "b",
        viewport: await page.locator("[data-sileo-viewport]").count(),
      }),
    )
    await expect
      .soft(page.getByText("Reference copied", { exact: true }).last())
      .toBeVisible()
  }
  await page.evaluate(() => {
    document.documentElement.dataset.pg059Reject = "1"
  })
  await openRow(page, "a", "Copy reference")
  console.log(
    JSON.stringify({
      variant: "V069",
      viewport: await page.locator("[data-sileo-viewport]").count(),
    }),
  )
  await expect
    .soft(page.getByText("Could not copy reference", { exact: true }))
    .toBeVisible()
}
