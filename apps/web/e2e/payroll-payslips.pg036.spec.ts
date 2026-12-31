import {
  expect,
  test,
  type Page,
  type Route,
  type Request as BrowserRequest,
} from "@playwright/test"
import { accountFor, restoreSession } from "./regression-support"
import {
  calculationId,
  dialog,
  employeeItem,
  hold,
  mockPayroll,
  payroll,
  pdf,
  previewFrame,
  routePath,
  runDrawer,
  runId,
  runSummary,
  slip,
  toggle,
  viewSlip,
  views,
  windowOf,
} from "./pg036-payroll-support"

const assets = /\/api\/payroll\/(payslips|runs|requests)(?:[/?]|$)/
const pagination = (page: Page, label: string) =>
  page.getByRole("navigation", { name: label })

function observePayrollWrites(page: Page) {
  const writes: string[] = []
  page.on("request", (request) => {
    if (
      assets.test(request.url()) &&
      !["GET", "HEAD"].includes(request.method())
    )
      writes.push(request.method() + " " + new URL(request.url()).pathname)
  })
  return writes
}

const denials = [
  { name: "STAFF", role: "STAFF", landing: /\/module(?:[/?]|$)/ },
  { name: "USER", role: "USER", landing: /\/dashboard(?:[/?]|$)/ },
  { name: "anonymous", role: null, landing: /\/login(?:[/?]|$)/ },
  {
    name: "missing Payroll read",
    role: "ADMIN",
    landing: /\/module(?:[/?]|$)/,
  },
  { name: "inactive account", role: "ADMIN", landing: /\/module(?:[/?]|$)/ },
] as const

for (const variant of denials) {
  test(
    "PG-036-F001-A002-T002 denies document portal entry for " + variant.name,
    async ({ page }) => {
      if (variant.role)
        await restoreSession(page, variant.role, {
          ...(variant.name === "inactive account"
            ? { account: { isActive: false } }
            : {}),
          ...(variant.name === "missing Payroll read"
            ? {
                account: {
                  permissions: accountFor("ADMIN").permissions.filter(
                    (value) => !String(value).includes("payroll"),
                  ),
                },
              }
            : {}),
        })
      const observed: string[] = []
      page.on("request", (req) => {
        if (assets.test(req.url()))
          observed.push(req.method() + " " + new URL(req.url()).pathname)
      })
      await mockPayroll(page, async () => {})
      await page.goto(routePath)
      await expect(page).toHaveURL(variant.landing)
      await expect(
        page.getByRole("heading", {
          name: "Payslips & Payroll History",
          exact: true,
        }),
      ).toHaveCount(0)
      await expect(page.getByText(slip.reference, { exact: true })).toHaveCount(
        0,
      )
      expect(observed).toEqual([])
    },
  )
}

test("PG-036-F002-A003-T006 debounces latest directory input and reconciles three pages", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  const queries: URL[] = []
  const writes = observePayrollWrites(page)
  const gate = hold()
  const rows = Array.from({ length: 21 }, (_, i) => ({
    ...slip,
    id: "slip-" + i,
    reference: "PG036-WINDOW-" + String(i + 1).padStart(2, "0"),
  }))
  await mockPayroll(page, async (route, url) => {
    if (!url.pathname.endsWith("/payslips")) return
    queries.push(url)
    const pageNumber = Number(url.searchParams.get("page"))
    const search = url.searchParams.get("search")
    const selected = search ? rows.slice(0, 1) : rows
    if (search) await gate.ready
    await route.fulfill({
      json: windowOf(
        selected.slice((pageNumber - 1) * 10, pageNumber * 10),
        selected.length,
        pageNumber,
      ),
    })
    return true
  })
  await page.goto(routePath)
  const first = page.getByText("PG036-WINDOW-01", { exact: true })
  await expect(first).toBeVisible()
  const pages = pagination(page, "Payslip pages")
  const previous = pages.getByRole("button", { name: /Previous/i })
  const next = pages.getByRole("button", { name: /Next/i })
  await expect(previous).toBeDisabled()
  await next.click()
  await expect(page.getByText("PG036-WINDOW-11", { exact: true })).toBeVisible()
  await next.click()
  await expect(page.getByText("PG036-WINDOW-21", { exact: true })).toBeVisible()
  await expect(next).toBeDisabled()
  const input = page.getByPlaceholder(/Search employee, period or reference/)
  await page.clock.install()
  await input.fill("obsolete")
  await input.fill("latest")
  const initial = queries.length
  try {
    await page.clock.runFor(199)
    expect(queries).toHaveLength(initial)
    const outgoing = page.waitForRequest(
      (req) => new URL(req.url()).searchParams.get("search") === "latest",
    )
    await page.clock.runFor(1)
    const target = new URL((await outgoing).url())
    expect(target.searchParams.get("page")).toBe("1")
    await expect(page.getByRole("table")).toHaveAttribute("aria-busy", "true")
    await expect(
      page.getByText("No payslips available.", { exact: true }),
    ).toHaveCount(0)
  } finally {
    gate.release()
  }
  await expect(first).toBeVisible()
  await input.fill("")
  await page.clock.runFor(200)
  await expect(first).toBeVisible()
  await page.getByRole("combobox", { name: /Publication status/ }).click()
  await page.getByRole("option", { name: "Published", exact: true }).click()
  await expect
    .poll(() => queries.at(-1)?.searchParams.get("status"))
    .toBe("published")
  expect(queries.at(-1)?.searchParams.get("page")).toBe("1")
  await expect(page.getByRole("table")).toHaveAttribute("aria-busy", "false")
  expect(writes).toEqual([])
  expect(
    queries
      .filter((q) => q.searchParams.get("search"))
      .map((q) => q.searchParams.get("search")),
  ).toEqual(["latest"])
})

type UrlTracking = { created: string[]; revoked: string[] }
for (const scenario of [
  "wrong MIME",
  "wrong signature",
  "actual abort",
  "delivered obsolete",
] as const) {
  test(
    "PG-036-F003-A004-T012 observes preview lifecycle for " + scenario,
    async ({ page }) => {
      await restoreSession(page, "ADMIN")
      await page.addInitScript(
        ({ ignoreFirstPreviewAbort }) => {
          const track: UrlTracking = { created: [], revoked: [] }
          Object.assign(window, { pg036Preview: track })
          const create = URL.createObjectURL.bind(URL)
          const revoke = URL.revokeObjectURL.bind(URL)
          URL.createObjectURL = (value) => {
            const url = create(value)
            if (value instanceof Blob && value.type === "application/pdf")
              track.created.push(url)
            return url
          }
          URL.revokeObjectURL = (url) => {
            track.revoked.push(url)
            revoke(url)
          }
          const fetcher = window.fetch.bind(window)
          let passes = 0
          window.fetch = (url, options) =>
            fetcher(
              url,
              ignoreFirstPreviewAbort &&
                String(url).endsWith("/preview") &&
                ++passes === 1
                ? { ...options, signal: undefined }
                : options,
            )
        },
        { ignoreFirstPreviewAbort: scenario === "delivered obsolete" },
      )
      const gate = hold()
      let requests = 0
      await mockPayroll(page, async (route) => {
        if (!route.request().url().endsWith("/preview")) return
        if (++requests === 1) {
          if (scenario === "wrong MIME") {
            await route.fulfill({ contentType: "text/plain", body: pdf })
            return true
          }
          if (scenario === "wrong signature") {
            await route.fulfill({
              contentType: "application/pdf",
              body: "Synthetic invalid binary signature",
            })
            return true
          }
          await gate.ready
        }
        await route
          .fulfill({ contentType: "application/pdf", body: pdf })
          .catch((error) => {
            if (scenario !== "actual abort") throw error
          })
        return true
      })
      const tracking = () =>
        page.evaluate(
          () =>
            (window as typeof window & { pg036Preview: UrlTracking })
              .pg036Preview,
        )
      await page.goto(routePath)
      await viewSlip(page).click()
      const button = page.getByRole("button", { name: "Preview PDF" })
      await expect(button).toBeVisible()
      expect(requests).toBe(0)
      const isPreview = (request: BrowserRequest) =>
        request.url().endsWith("/preview")
      const outgoing = page.waitForRequest(isPreview)
      await button.click()
      const oldRequest = await outgoing
      try {
        if (scenario === "wrong MIME" || scenario === "wrong signature") {
          await expect(
            page.getByText("Couldn't load the PDF preview.", {
              exact: true,
            }),
          ).toBeVisible()
          await expect(previewFrame(page)).toHaveCount(0)
          await page.keyboard.press("Escape")
        } else {
          const oldEnd = page.waitForEvent(
            scenario === "actual abort" ? "requestfailed" : "requestfinished",
            { predicate: (req) => req === oldRequest },
          )
          await page.keyboard.press("Escape")
          await expect(
            page.getByRole("dialog", { name: "Payslip PDF preview" }),
          ).toHaveCount(0)
          if (scenario === "actual abort") await oldEnd
          await button.click()
          await expect(previewFrame(page)).toHaveAttribute("src", /^blob:/)
          gate.release()
          await oldEnd
        }
        if (scenario === "wrong MIME" || scenario === "wrong signature")
          await button.click()
        await expect(previewFrame(page)).toHaveAttribute("src", /^blob:/)
        const latest = await previewFrame(page).getAttribute("src")
        expect((await tracking()).created).toEqual([latest])
        await page.keyboard.press("Escape")
        await expect(previewFrame(page)).toHaveCount(0)
        await expect
          .poll(async () => (await tracking()).revoked)
          .toContain(latest)
      } finally {
        gate.release()
      }
    },
  )
}

for (const width of [559, 560, 561]) {
  test(
    "PG-036-F003-A005-T013 keyboard and responsive controls at " +
      width +
      " CSS pixels",
    async ({ page }) => {
      await page.setViewportSize({ width, height: 850 })
      await restoreSession(page, "ADMIN")
      await mockPayroll(page, async () => {})
      await page.goto(routePath)
      await expect(viewSlip(page)).toBeVisible()
      const sample = await views(page).evaluate((node) => ({
        viewport: innerWidth,
        toggleWidth: node.getBoundingClientRect().width,
        parentWidth: node.parentElement!.getBoundingClientRect().width,
        toolbarDisplay: getComputedStyle(node.parentElement!).display,
        toggleMargin: getComputedStyle(node).marginLeft,
        localOverflow: document.querySelector(
          'section[aria-label="Payslips"] table',
        )!.parentElement!.scrollWidth,
        tableWidth: document
          .querySelector('section[aria-label="Payslips"] table')!
          .getBoundingClientRect().width,
        documentOverflow: document.documentElement.scrollWidth - innerWidth,
      }))
      expect.soft(sample.viewport).toBe(width)
      expect.soft(sample.documentOverflow).toBeLessThanOrEqual(0)
      expect.soft(sample.tableWidth).toBeGreaterThanOrEqual(680)
      expect
        .soft(sample.localOverflow)
        .toBeGreaterThanOrEqual(sample.tableWidth)
      if (width < 560) {
        expect.soft(sample.toolbarDisplay).toBe("grid")
        expect.soft(sample.toggleMargin).toBe("0px")
        expect
          .soft(Math.abs(sample.toggleWidth - sample.parentWidth))
          .toBeLessThanOrEqual(1)
      } else {
        expect.soft(sample.toolbarDisplay).toBe("flex")
        expect.soft(sample.toggleWidth).toBeLessThan(sample.parentWidth)
      }
      for (
        let i = 0;
        i < 35 &&
        !(await viewSlip(page).evaluate(
          (node) => document.activeElement === node,
        ));
        ++i
      )
        await page.keyboard.press("Tab")
      await expect(viewSlip(page)).toBeFocused()
      await page.keyboard.press("Enter")
      const preview = page.getByRole("button", { name: "Preview PDF" })
      for (
        let i = 0;
        i < 15 &&
        !(await preview.evaluate((node) => document.activeElement === node));
        ++i
      )
        await page.keyboard.press("Tab")
      await expect(preview).toBeFocused()
      await page.keyboard.press("Enter")
      await expect(previewFrame(page)).toBeVisible()
      await page.keyboard.press("Escape")
      await expect(previewFrame(page)).toHaveCount(0)
      await expect.soft(preview).toBeFocused()
      await page.keyboard.press("Escape")
      await expect.soft(viewSlip(page)).toBeFocused()
      await runDrawer(page, false)
      const close = dialog(page).getByRole("button", {
        name: "Close payslip details",
        exact: true,
      })
      await expect(close).toBeVisible()
      const generate = dialog(page).getByRole("button", {
        name: "Generate payslips",
      })
      const publish = dialog(page).getByRole("button", {
        name: "Publish payslips",
      })
      await expect(generate).toBeEnabled()
      await expect(publish).toBeVisible()
      for (const control of [close, generate, publish]) {
        await expect
          .poll(() =>
            control.evaluate((node) => {
              const bounds = node.getBoundingClientRect()
              return bounds.left >= 0 && bounds.right <= innerWidth + 1
            }),
          )
          .toBe(true)
      }
      await close.click()
      await expect(dialog(page)).toHaveCount(0)
    },
  )
}

test("PG-036-F004-A003-T016 retains exact generation errors and retries the selected run", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  const owner = hold()
  let generated = 0
  const posts: [string, string | null][] = []
  await mockPayroll(page, async (route, url) => {
    if (url.pathname.endsWith("/runs/" + runId)) {
      await route.fulfill({ json: runSummary(generated) })
      return true
    }
    if (url.pathname.endsWith("/generate-payslips")) {
      posts.push([url.pathname, route.request().postData()])
      if (posts.length === 1) {
        await owner.ready
        await route.fulfill({
          status: 409,
          json: { error: "Synthetic generation conflict" },
        })
      } else {
        generated = 2
        await route.fulfill({ json: { total: 2, changed: 2 } })
      }
      return true
    }
  })
  await runDrawer(page)
  await expect(
    dialog(page).getByRole("button", { name: "Publish payslips" }),
  ).toBeDisabled()
  const generate = dialog(page).getByRole("button", {
    name: "Generate payslips",
    exact: true,
  })
  const confirm = page.getByRole("dialog", { name: "Generate payslips?" })
  await generate.click()
  await expect(confirm).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(confirm).toHaveCount(0)
  expect(posts).toEqual([])
  await generate.click()
  try {
    await confirm.getByRole("button", { name: "Generate", exact: true }).click()
    await expect(confirm.getByRole("button", { name: /Saving/ })).toBeDisabled()
    await page.keyboard.press("Escape")
    await expect(confirm).toBeVisible()
  } finally {
    owner.release()
  }
  await expect(confirm.getByText("Synthetic generation conflict")).toBeVisible()
  await confirm.getByRole("button", { name: "Generate", exact: true }).click()
  await expect(
    dialog(page).getByRole("button", { name: "Payslips generated" }),
  ).toBeDisabled()
  expect(posts).toEqual(
    Array.from({ length: 2 }, () => [
      payroll + "/runs/" + runId + "/generate-payslips",
      null,
    ]),
  )
})

test("PG-036-F005-A004-T021 regenerates only a manageable draft and recovers the preview", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  const gate = hold()
  const posts: [string, string | null][] = []
  let published = false
  let generatedAt = slip.generatedAt
  await page.addInitScript(() => {
    const release: string[] = []
    Object.assign(window, { pg036RegenerateRevoked: release })
    const revoke = URL.revokeObjectURL.bind(URL)
    URL.revokeObjectURL = (url) => {
      release.push(url)
      revoke(url)
    }
  })
  const handler = async (route: Route, url: URL) => {
    if (url.pathname.endsWith("/items")) {
      await route.fulfill({
        json: {
          ...windowOf([employeeItem(1, true, published, generatedAt)]),
          calculationId,
        },
      })
      return true
    }
    if (url.pathname.endsWith("/runs/" + runId + "/items/pg036-item-1")) {
      await route.fulfill({
        json: employeeItem(1, true, published, generatedAt),
      })
      return true
    }
    if (url.pathname.endsWith("/regenerate")) {
      posts.push([url.pathname, route.request().postData()])
      if (posts.length === 1) {
        await gate.ready
        await route.fulfill({
          status: 409,
          json: { error: "Synthetic draft conflict" },
        })
      } else {
        generatedAt = "2071-02-01T08:00:00.000Z"
        await route.fulfill({
          json: { id: slip.id, reference: slip.reference, generatedAt },
        })
      }
      return true
    }
  }
  await mockPayroll(page, handler)
  const review = async () => {
    await runDrawer(page)
    await dialog(page).getByRole("tab", { name: "Employees" }).click()
    await dialog(page)
      .getByRole("button", { name: "Review payslip for " + slip.employeeName })
      .click()
    await expect(previewFrame(page)).toHaveAttribute("src", /^blob:/)
  }
  await review()
  const original = await previewFrame(page).getAttribute("src")
  const regenerate = dialog(page).getByRole("button", {
    name: "Regenerate PDF",
    exact: true,
  })
  try {
    await regenerate.click()
    await expect(
      dialog(page).getByRole("button", { name: /Regenerating/ }),
    ).toBeDisabled()
  } finally {
    gate.release()
  }
  const conflict = page.getByRole("group", {
    name: "Couldn't regenerate the payslip",
  })
  await expect(conflict).toBeVisible()
  await conflict.hover()
  await expect(conflict.getByText("Synthetic draft conflict")).toBeVisible()
  await expect(previewFrame(page)).toHaveAttribute("src", original!)
  await regenerate.click()
  await expect(page.getByText("Payslip regenerated")).toBeVisible()
  await expect(previewFrame(page)).not.toHaveAttribute("src", original!)
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as typeof window & { pg036RegenerateRevoked: string[] })
            .pg036RegenerateRevoked,
      ),
    )
    .toContain(original)
  published = true
  await review()
  await expect(regenerate).toHaveCount(0)
  await restoreSession(page, "SUPERADMIN")
  await mockPayroll(page, handler)
  published = false
  await review()
  await expect(regenerate).toHaveCount(0)
  expect(posts).toEqual(
    Array.from({ length: 2 }, () => [
      payroll + "/payslips/" + slip.id + "/regenerate",
      null,
    ]),
  )
})

test("PG-036-F007-A002-T029 filters and scopes the administrative request drawer", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  const held = hold()
  const urls: URL[] = []
  const writes = observePayrollWrites(page)
  const rows = Array.from({ length: 12 }, (_, index) => ({
    id: "pg036-concern-" + index,
    type: index ? "MISSING_PAYSLIP" : "PAYSLIP_CORRECTION",
    status: index === 1 ? "CLOSED" : index ? "RESOLVED" : "OPEN",
    createdAt: slip.generatedAt,
    updatedAt: slip.generatedAt,
    needsFinancialCorrection: false,
    withdrawnAt: index === 1 ? slip.generatedAt : null,
    withdrawnBy: index === 1 ? "fixture" : null,
    employee: {
      fullName: "Synthetic Requester " + index,
      employeeId: "QA-" + index,
    },
    payslip: index ? null : { id: slip.id, reference: slip.reference },
    messages: [
      {
        id: "initial-" + index,
        isAdmin: false,
        body: "Synthetic concern " + index,
        createdAt: slip.generatedAt,
      },
    ],
  }))
  let failList = true
  const handler = async (route: Route, url: URL) => {
    if (url.pathname.endsWith("/requests")) {
      urls.push(url)
      if (failList) {
        failList = false
        await route.fulfill({
          status: 500,
          json: { error: "Synthetic request list failed" },
        })
      } else {
        const page = Number(url.searchParams.get("page"))
        const status = url.searchParams.get("status")
        const type = url.searchParams.get("type")
        const match = rows.filter(
          (row) =>
            (!status || row.status === status) && (!type || row.type === type),
        )
        await route.fulfill({
          json: windowOf(
            match.slice((page - 1) * 10, page * 10),
            match.length,
            page,
          ),
        })
      }
      return true
    }
    if (url.pathname.includes("/requests/")) {
      const row = rows.find((row) => url.pathname.endsWith("/" + row.id))!
      if (!row) throw Error("Missing synthetic request fixture")
      if (row === rows[0]) await held.ready
      await route.fulfill({ json: { ...row, activity: [] } })
      return true
    }
  }
  await mockPayroll(page, handler)
  await page.goto(routePath)
  await toggle(page, "Payroll Requests").click()
  await expect(page.getByText("Synthetic request list failed")).toBeVisible()
  await expect(
    page.getByRole("button", { name: /^(Retry|Try again)$/i }),
  ).toHaveCount(0)
  await toggle(page, "Payslips").click()
  await toggle(page, "Payroll Requests").click()
  await expect(
    page.getByText("Synthetic Requester 0", { exact: true }),
  ).toBeVisible()
  await expect(page.getByPlaceholder(/Search concerns/)).toHaveCount(0)
  const next = page.getByRole("button", { name: /Next page/i })
  await next.click()
  await expect(
    page.getByText("Synthetic Requester 11", { exact: true }),
  ).toBeVisible()
  await page.getByRole("combobox", { name: /Request status/ }).click()
  await page.getByRole("option", { name: "Open", exact: true }).click()
  await expect.poll(() => urls.at(-1)?.search).toContain("page=1&status=OPEN")
  await page.getByRole("combobox", { name: /Request type/ }).click()
  await page
    .getByRole("option", { name: "Payslip correction", exact: true })
    .click()
  await expect
    .poll(() => urls.at(-1)?.searchParams.get("type"))
    .toBe("PAYSLIP_CORRECTION")
  const openCase = (index: number) =>
    page
      .getByRole("row")
      .filter({
        has: page.getByText("Synthetic Requester " + index, { exact: true }),
      })
      .getByRole("button", { name: /View/ })
  try {
    await openCase(0).click()
    await expect(page.getByRole("dialog")).toContainText("Synthetic concern 0")
  } finally {
    held.release()
  }
  await page.keyboard.press("Escape")
  await page.getByRole("combobox", { name: /Request status/ }).click()
  await page.getByRole("option", { name: "All statuses", exact: true }).click()
  await page.getByRole("combobox", { name: /Request type/ }).click()
  await page.getByRole("option", { name: "All types", exact: true }).click()
  await openCase(2).click()
  await expect(page.getByRole("dialog")).toContainText("Synthetic concern 2")
  await expect(page.getByRole("button", { name: "Save response" })).toHaveCount(
    0,
  )
  await restoreSession(page, "SUPERADMIN")
  await mockPayroll(page, handler)
  await page.goto(routePath)
  await toggle(page, "Payroll Requests").click()
  await openCase(1).click()
  await expect(page.getByRole("dialog")).not.toContainText(
    "Synthetic concern 0",
  )
  await expect(page.getByRole("button", { name: "Save response" })).toHaveCount(
    0,
  )
  expect(writes).toEqual([])
})
