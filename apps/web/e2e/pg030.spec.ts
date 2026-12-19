import { expect, test, type Page, type Request } from "@playwright/test"
import {
  accountFor,
  configureRegressionTest,
  restoreSession,
} from "./regression-support"

configureRegressionTest()
const selector = (page: Page) =>
  page.getByRole("main", { name: "Workspace selector" })
const card = (page: Page, name: string) =>
  selector(page).getByRole("link", {
    name: "Open " + name + " workspace",
    exact: true,
  })
const carousel = (page: Page) =>
  selector(page).locator('[aria-roledescription="carousel"]')
async function tabTo(page: Page, target: ReturnType<Page["getByRole"]>) {
  for (let i = 0; i < 60; i++) {
    if (await target.evaluate((element) => element === document.activeElement))
      break
    await page.keyboard.press("Tab")
  }
  await expect(target).toBeFocused()
}
async function variants<T>(
  items: readonly T[],
  action: (item: T) => Promise<void>,
) {
  const errors: unknown[] = []
  for (const item of items) {
    try {
      await test.step(String(item), () => action(item))
    } catch (error) {
      errors.push(error)
    }
  }
  if (errors.length)
    throw new AggregateError(errors, "Required variants failed")
}

test("PG-030-F015-A001-T015 defensive empty selector", async ({ page }) => {
  await restoreSession(page, "STAFF", { account: { isActive: false } })
  await page.goto("/module")
  await expect(
    selector(page).getByRole("heading", { name: "Module", exact: true }),
  ).toBeVisible()
  await expect(selector(page).getByRole("status")).toContainText(
    "No workspaces available",
  )
  await expect(selector(page).getByRole("link")).toHaveCount(0)
  await expect(carousel(page)).toHaveCount(0)
  await expect(selector(page).locator('[aria-disabled="true"]')).toHaveCount(0)
  await expect(page).toHaveURL(/\/module$/)
  await tabTo(page, page.getByRole("button", { name: "Account menu" }))
})

test("PG-030-F016-A001-T016 selector storage reset and unavailable storage", async ({
  browser,
  baseURL,
}) => {
  await variants(["available", "throwing"] as const, async (mode) => {
    const page = await browser.newPage({ baseURL })
    try {
      await restoreSession(page, "STAFF", {
        account: { id: "storage-current" },
      })
      await page.addInitScript((mode) => {
        if (sessionStorage.getItem("pg030-storage-ready")) return
        sessionStorage.setItem("pg030-storage-ready", "1")
        sessionStorage.setItem(
          "nexus.workspace.storage-current",
          "administration",
        )
        sessionStorage.setItem(
          "nexus.workspace.storage-other",
          "project-management",
        )
        if (mode === "throwing") {
          for (const key of ["getItem", "setItem", "removeItem"] as const) {
            const original = Storage.prototype[key]
            Storage.prototype[key] = function (
              this: Storage,
              name: string,
              ...args: string[]
            ) {
              if (name.startsWith("nexus.workspace."))
                throw new Error("Synthetic unavailable workspace storage")
              return Reflect.apply(original, this, [name, ...args])
            } as typeof original
          }
        }
      }, mode)
      await page.goto("/module")
      await expect(selector(page)).toBeVisible()
      await expect(page.locator("#app-sidebar")).toHaveCount(0)
      await expect(card(page, "Administration")).toHaveCount(0)
      if (mode === "available") {
        await expect
          .poll(() =>
            page.evaluate(() => [
              sessionStorage.getItem("nexus.workspace.storage-current"),
              sessionStorage.getItem("nexus.workspace.storage-other"),
            ]),
          )
          .toEqual([null, "project-management"])
      }
      await card(page, "Project Management").click()
      await expect(page).toHaveURL(/\/project-workspace$/)
    } finally {
      await page.close()
    }
  })
})

test("PG-030-F017-A001-T017 swipe thresholds and suppressed click", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    baseURL,
    viewport: { width: 1100, height: 844 },
    hasTouch: true,
  })
  try {
    await restoreSession(page, "SUPERADMIN")
    await page.goto("/module")
    const rail = carousel(page)
    const label = rail.locator('[aria-live="polite"]')
    const swipe = async (distance: number) =>
      rail.evaluate((element, delta) => {
        const emit = (type: string, x: number) => {
          const touch = new Touch({
            identifier: 1,
            target: element,
            clientX: x,
            clientY: 150,
          })
          element.dispatchEvent(
            new TouchEvent(type, {
              bubbles: true,
              touches: type === "touchstart" ? [touch] : [],
              changedTouches: [touch],
            }),
          )
        }
        emit("touchstart", 180)
        emit("touchend", 180 - delta)
      }, distance)
    await expect(label).toContainText("Modules 1–5 of 6")
    for (const distance of [39, 40, -39, -40, 41, -41]) {
      await test.step("displacement " + distance, async () => {
        await swipe(distance)
        await expect(label).toContainText(
          distance === 41 ? "Modules 2–6 of 6" : "Modules 1–5 of 6",
        )
      })
    }
    for (let index = 0; index < 6; index++) await swipe(41)
    await expect(label).toContainText("Modules 2–6 of 6")
    await expect(
      rail.getByRole("button", { name: "Next module" }),
    ).toBeDisabled()
    for (let index = 0; index < 7; index++) await swipe(-41)
    await expect(label).toContainText("Modules 1–5 of 6")
    await expect(
      rail.getByRole("button", { name: "Previous module" }),
    ).toBeDisabled()
    const first = card(page, "Service Operations")
    const navigations: string[] = []
    page.on("framenavigated", (frame) => {
      if (frame === page.mainFrame())
        navigations.push(new URL(frame.url()).pathname)
    })
    const suppressed = await first.evaluate(
      (element) =>
        !element.dispatchEvent(
          new MouseEvent("click", { bubbles: true, cancelable: true }),
        ),
    )
    expect(suppressed).toBe(true)
    expect(navigations).toEqual([])
    await expect(page).toHaveURL(/\/module$/)
    await first.tap()
    await expect(page).toHaveURL(/\/services$/)
  } finally {
    await page.close()
  }
})

test("PG-030-F018-A001-T018 responsive strip and carousel boundaries", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000)
  const steps = (["STAFF", "SUPERADMIN"] as const).flatMap((role) =>
    [559, 560, 561, 766, 767, 768].map((width) => ({ role, width })),
  )
  await variants(
    steps.map(({ role, width }) => role + " " + width),
    async (step) => {
      const { role, width } = steps.find(
        (item) => item.role + " " + item.width === step,
      )!
      const page = await browser.newPage({
        baseURL,
        viewport: { width, height: 900 },
        reducedMotion: "reduce",
      })
      try {
        await restoreSession(page, role)
        await page.goto("/module")
        await expect(carousel(page)).toHaveCount(role === "SUPERADMIN" ? 1 : 0)
        const first = card(
          page,
          role === "SUPERADMIN" ? "Service Operations" : "Project Management",
        )
        await tabTo(page, first)
        await expect(first).toBeInViewport()
        const widths = await first.evaluate((element) => {
          const main = element.closest("main")!
          const region = element.closest("section")!
          return {
            cardPadding: getComputedStyle(element.firstElementChild!)
              .paddingTop,
            mainMargin: getComputedStyle(main).marginTop,
            shellPadding: getComputedStyle(main.parentElement!).paddingTop,
            documentOverflow: document.documentElement.scrollWidth > innerWidth,
            regionOverflow: region.scrollWidth > region.clientWidth,
            regionOverflowX: getComputedStyle(region).overflowX,
          }
        })
        expect(widths).toMatchObject({
          cardPadding: width < 560 ? "24px" : "32px",
          mainMargin: width < 767 ? "6px" : "8px",
          shellPadding: width < 767 ? "12px" : "15px",
          documentOverflow: false,
        })
        if (role === "STAFF" && widths.regionOverflow)
          expect(widths.regionOverflowX).toBe("auto")
      } finally {
        await page.close()
      }
    },
  )
})

test("PG-030-F019-A001-T019 account failure, retry and obsolete account response", async ({
  page,
}) => {
  await restoreSession(page, "SUPERADMIN")
  let phase = "failure"
  let release!: () => void
  let arrived!: () => void
  let obsoleteRequest: Request | undefined
  let obsoleteTransport: string | undefined
  let obsoleteFixture: string | undefined
  let held = new Promise<void>((resolve) => {
    release = resolve
  })
  let started = new Promise<void>((resolve) => {
    arrived = resolve
  })
  page.on("requestfailed", (req) => {
    if (req === obsoleteRequest) obsoleteTransport = "requestfailed observed"
  })
  page.on("response", (res) => {
    if (res.request() === obsoleteRequest)
      obsoleteTransport = "response observed"
  })
  await page.route("**/api/auth/me", async (route) => {
    const captured = phase
    if (captured === "obsolete") obsoleteRequest = route.request()
    if (captured === "failure" || captured === "obsolete") {
      arrived()
      await held
    }
    const result =
      captured === "failure"
        ? { status: 503, json: { error: "Synthetic unavailable account" } }
        : {
            json: {
              user:
                captured === "staff"
                  ? accountFor("STAFF", { id: "pg030-staff" })
                  : accountFor("SUPERADMIN", { id: "pg030-superadmin" }),
            },
          }
    try {
      await route.fulfill(result)
      if (captured === "obsolete")
        obsoleteFixture = "late fixture fulfil completed"
    } catch (error) {
      if (captured !== "obsolete") throw error
      obsoleteFixture = "late fixture fulfil rejected after navigation"
    }
  })
  try {
    await page.goto("/module")
    await started
    await expect(page.locator('main[role="status"]')).toHaveText("Loading")
    await expect(selector(page)).toHaveCount(0)
    release()
    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: "We couldn’t load your account" }),
    ).toBeVisible()
    await expect(selector(page)).toHaveCount(0)
    phase = "ready"
    await page.reload()
    await expect(card(page, "Administration")).toBeVisible()
    phase = "obsolete"
    held = new Promise<void>((resolve) => {
      release = resolve
    })
    started = new Promise<void>((resolve) => {
      arrived = resolve
    })
    await page.reload()
    await started
    await page.goto("/explore/services")
    phase = "staff"
    await page.goto("/module")
    await expect(card(page, "Project Management")).toBeVisible()
    await expect(selector(page).getByRole("link")).toHaveCount(2)
    await expect(card(page, "Administration")).toHaveCount(0)
    release()
    await expect.poll(() => obsoleteFixture).toBeDefined()
    await test.info().attach("obsolete account settlement", {
      body: JSON.stringify({
        fixture: obsoleteFixture,
        transport: obsoleteTransport ?? "no event observed",
      }),
      contentType: "text/plain",
    })
    await expect(selector(page).getByRole("link")).toHaveCount(2)
    await expect(card(page, "Administration")).toHaveCount(0)
  } finally {
    release()
  }
})
