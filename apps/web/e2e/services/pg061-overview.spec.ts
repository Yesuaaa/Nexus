import { expect, test, type Locator, type Page } from "@playwright/test"
import { randomUUID } from "node:crypto"
import type {
  Service,
  ServicePackage,
} from "../../src/features/services/api/services-api"
import { restoreSession } from "../regression-support"
import { responseGate } from "../support/pg021-response-gate"

const route = "/services/overview"
const timestamp = "2026-01-01T00:00:00.000Z"
const pricing = {
  id: "pg061-template",
  name: "Synthetic fixed",
  pricingModel: "FIXED" as const,
  currency: "PHP",
  amount: "1250.50",
  billingInterval: null,
  isPublic: false,
  createdAt: timestamp,
  updatedAt: timestamp,
}
const departments = {
  design: { id: "design", name: "Design", color: "teal", code: null },
  operations: {
    id: "operations",
    name: "Operations",
    color: "teal",
    code: null,
  },
} satisfies Record<"design" | "operations", Service["departments"][number]>
function pack(
  id: string,
  model: ServicePackage["pricingModel"] = "FIXED",
): ServicePackage {
  return {
    id,
    name: id,
    description: "Synthetic package",
    includedFeatures: [],
    pricingModel: model,
    currency: "PHP",
    amount: "1250.50",
    billingInterval: model === "RECURRING" ? "MONTHLY" : null,
    displayOrder: 0,
    isPricingPublic: false,
    isRecommended: false,
    isActive: true,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
}
function service(id: string, changes: Partial<Service> = {}): Service {
  return {
    id,
    name: id,
    description: "Description only marker",
    iconKey: "design",
    imageUrl: null,
    imageAltText: null,
    clientRequirements: [],
    keyBenefits: [],
    consultationNotes: null,
    requiresConsultation: false,
    requiresAgreement: false,
    requiresPayment: false,
    requiresQuotationApproval: false,
    isActive: true,
    pricingTemplateId: null,
    pricingTemplate: null,
    departments: [],
    packages: [],
    createdAt: timestamp,
    updatedAt: timestamp,
    ...changes,
  }
}
const fixture = [
  service("A", {
    isActive: false,
    requiresConsultation: true,
    requiresAgreement: true,
    departments: [departments.design],
    packages: [
      { ...pack("A1"), isActive: false },
      pack("A2", "RECURRING"),
      pack("A3"),
      pack("A4"),
    ],
  }),
  service("B", {
    requiresAgreement: true,
    requiresPayment: true,
    departments: [departments.design],
    packages: [pack("B1"), pack("B2")],
  }),
  service("C", {
    isActive: false,
    requiresConsultation: true,
    requiresPayment: true,
    departments: [departments.design],
    packages: [pack("C1"), pack("C2"), pack("C3")],
  }),
  service("D", {
    requiresAgreement: true,
    requiresPayment: true,
    requiresQuotationApproval: true,
    departments: [departments.operations],
    pricingTemplateId: pricing.id,
    pricingTemplate: pricing,
  }),
  service("E", { requiresPayment: true }),
  service("F", { departments: [departments.operations] }),
]

const main = (page: Page) =>
  page.getByRole("main", { name: "Service overview", exact: true })
const table = (page: Page) =>
  main(page).getByRole("table", { name: "Service requirements", exact: true })
const figures = (page: Page) =>
  main(page).getByRole("region", { name: "Service figures", exact: true })
const readiness = (page: Page) =>
  main(page).getByRole("region", { name: "Service Readiness", exact: true })
const rowNames = (page: Page) =>
  table(page).locator("tbody tr > td:first-child > span:first-child")
const distribution = (page: Page) =>
  main(page).getByRole("region", { name: "Package Distribution", exact: true })

async function mount(page: Page, services: Service[]) {
  await restoreSession(page, "ADMIN", {
    account: { adminPageAccess: ["services:read"] },
    initialServices: structuredClone(services),
  })
  await page.goto(route)
  await expect(main(page)).toBeVisible()
  await expect(table(page)).toHaveAttribute("aria-busy", "false")
}

async function variants<T extends { id: string }>(
  page: Page,
  lanes: readonly T[],
  verify: (fresh: Page, lane: T) => Promise<void>,
) {
  const errors: unknown[] = []
  for (const lane of lanes) {
    const fresh = await page.context().newPage()
    try {
      await test.step(lane.id, () => verify(fresh, lane), { timeout: 20_000 })
      console.log(`PG-061 ${lane.id} passed`)
    } catch (error) {
      errors.push(new Error(lane.id, { cause: error }))
    } finally {
      await fresh.close()
    }
  }
  if (errors.length)
    throw new AggregateError(errors, "PG-061 concrete variants")
}

test("PG-061 T001 independent portal admission", async ({ page }, info) => {
  info.setTimeout(70_000)
  await variants(
    page,
    [
      { id: "V001", role: undefined, path: "/login" },
      { id: "V002", role: "USER", path: "/dashboard" },
      { id: "V003", role: "STAFF", path: "/module" },
      { id: "V004", role: "ADMIN", path: "/module" },
      { id: "V005", role: "ADMIN", path: route },
      { id: "V006", role: "SUPERADMIN", path: route },
    ] as const,
    async (fresh, lane) => {
      if (lane.role) {
        await restoreSession(fresh, lane.role, {
          initialServices: fixture,
          ...(lane.role === "ADMIN"
            ? {
                account: {
                  adminPageAccess: lane.id === "V005" ? ["services:read"] : [],
                  permissions: lane.id === "V005" ? ["services:read"] : [],
                },
              }
            : {}),
        })
      }
      await fresh.goto(route)
      await expect(fresh).toHaveURL(new RegExp(`${lane.path}(?:\\?|$)`))
      if (lane.path === route) await expect(main(fresh)).toBeVisible()
      else await expect(main(fresh)).toHaveCount(0)
    },
  )
})

test("PG-061 T010 independent numeric and pricing-presence oracles", async ({
  page,
}, info) => {
  info.setTimeout(60_000)
  await variants(
    page,
    [
      { id: "V038", services: fixture, expected: "4 / 6" },
      {
        id: "V039",
        services: [
          service("A", {
            packages: [{ ...pack("inactive"), isActive: false }],
          }),
        ],
        expected: "1 / 1",
      },
      {
        id: "V040",
        services: [
          service("A", {
            pricingTemplate: pricing,
            pricingTemplateId: pricing.id,
          }),
        ],
        expected: "1 / 1",
      },
      {
        id: "V041",
        services: [
          service("A", {
            pricingTemplate: pricing,
            pricingTemplateId: pricing.id,
            packages: [pack("A")],
          }),
        ],
        expected: "1 / 1",
      },
    ],
    async (fresh, lane) => {
      await mount(fresh, lane.services)
      await expect(
        figures(fresh).getByText(lane.expected, { exact: true }),
      ).toBeVisible()
      if (lane.id !== "V038") return
      await expect(figures(fresh).getByText("6", { exact: true })).toBeVisible()
      await expect(
        figures(fresh).getByText("2 inactive", { exact: true }),
      ).toBeVisible()
      await expect(figures(fresh).getByText("9", { exact: true })).toBeVisible()
      await expect(
        readiness(fresh).getByText("67%", { exact: true }),
      ).toBeVisible()
      await expect(readiness(fresh)).toContainText("4 configured · 2 remaining")
      await expect(
        table(fresh).locator("tfoot tr").getByRole("cell"),
      ).toHaveText([
        "Catalog total",
        "2",
        "3",
        "4",
        "1",
        "9",
        "4 of 6 priced",
        "",
      ])
    },
  )
})

test("PG-061 T011 ordered distribution and model precedence", async ({
  page,
}, info) => {
  info.setTimeout(70_000)
  await variants(
    page,
    [
      {
        id: "V042",
        services: fixture,
        bars: ["A: 4 packages", "C: 3 packages", "B: 2 packages"],
      },
      {
        id: "V043",
        services: ["F", "D", "C", "E", "B", "A"].map((id) =>
          service(id, { packages: [pack(id)] }),
        ),
        bars: ["A", "B", "C", "D", "E"].map((id) => `${id}: 1 packages`),
      },
      { id: "V044", services: [fixture[0]], label: "Multiple pricing models" },
      {
        id: "V045",
        services: [
          service("A", {
            packages: [pack("fixed")],
            pricingTemplate: { ...pricing, pricingModel: "HOURLY" },
          }),
        ],
        label: "Fixed Price",
      },
      { id: "V046", services: [fixture[3]], label: "Fixed Price" },
      { id: "V047", services: [fixture[4]], label: "Not configured" },
    ],
    async (fresh, lane) => {
      await mount(fresh, lane.services)
      if (lane.bars)
        await expect
          .poll(() =>
            distribution(fresh)
              .getByRole("progressbar")
              .evaluateAll((nodes) =>
                nodes.map((node) => node.getAttribute("aria-label")),
              ),
          )
          .toEqual(lane.bars)
      if (lane.label)
        await expect(
          table(fresh).getByRole("cell", { name: lane.label, exact: true }),
        ).toBeVisible()
    },
  )
})

async function select(page: Page, name: string, option: string) {
  await main(page).getByRole("combobox", { name, exact: true }).click()
  await page.getByRole("option", { name: option, exact: true }).click()
}

test("PG-061 T012 department options and local intersections", async ({
  page,
}) => {
  await mount(page, fixture)
  const picker = main(page).getByRole("combobox", {
    name: "Filter by department",
  })
  await picker.click()
  await expect(page.getByRole("option")).toHaveText([
    "All departments",
    "Design",
    "Operations",
  ])
  await page.keyboard.press("Escape")
  const search = main(page).getByRole("searchbox", { name: "Search services" })
  await search.fill("  a  ")
  await expect(rowNames(page)).toHaveText(["A"])
  await search.fill("Description only marker")
  await expect(rowNames(page)).toHaveCount(0)
  await search.fill("")
  await select(page, "Filter by pricing", "Pricing configured")
  await expect(rowNames(page)).toHaveText(["B", "D", "A", "C"])
  await select(page, "Filter by pricing", "Pricing not configured")
  await expect(rowNames(page)).toHaveText(["E", "F"])
  await select(page, "Filter by department", "Design")
  await expect(rowNames(page)).toHaveCount(0)
  await expect(
    main(page).getByText("No matching services", { exact: true }),
  ).toBeVisible()
  await expect(figures(page).getByText("4 / 6", { exact: true })).toBeVisible()
})

test("PG-061 T013 local order and page resets do not reload the catalog", async ({
  page,
}) => {
  let requests = 0
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/services") requests += 1
  })
  const ids = Array.from(
    { length: 11 },
    (_, index) => `S${String(index + 1).padStart(2, "0")}`,
  )
  await mount(
    page,
    [...ids].reverse().map((id) =>
      service(id, {
        isActive: id !== "S01",
        departments: id === "S04" ? [departments.operations] : [],
      }),
    ),
  )
  const settled = requests
  await expect(rowNames(page)).toHaveText(ids.slice(1))
  await expect(
    main(page).getByText("Showing 1–10 of 11 services"),
  ).toBeVisible()
  await main(page).getByRole("button", { name: "Page 2", exact: true }).click()
  await expect(rowNames(page)).toHaveText(["S01"])
  await expect(
    main(page).getByText("Showing 11–11 of 11 services"),
  ).toBeVisible()
  await select(page, "Filter by department", "Operations")
  await expect(rowNames(page)).toHaveText(["S04"])
  await expect(main(page).getByText("Showing 1–1 of 1 services")).toBeVisible()
  await expect(
    main(page).getByRole("navigation", { name: "Service pages" }),
  ).toHaveCount(0)
  await main(page).getByRole("button", { name: "Reset filters" }).click()
  await expect(rowNames(page)).toHaveText(ids.slice(1))
  expect(requests).toBe(settled)
})

test("PG-061 T014 measured responsive requirements", async ({ page }, info) => {
  info.setTimeout(70_000)
  await variants(
    page,
    [
      { id: "V060", width: 390 },
      { id: "V061", width: 639 },
      { id: "V062", width: 640 },
      { id: "V063", width: 1440 },
    ],
    async (fresh, lane) => {
      await fresh.setViewportSize({ width: lane.width, height: 900 })
      let catalogGets = 0
      fresh.on("request", (request) => {
        if (
          request.method() === "GET" &&
          new URL(request.url()).pathname === "/api/services"
        )
          catalogGets += 1
      })
      await mount(fresh, fixture)
      const settledGets = catalogGets
      const row = table(fresh)
        .locator("tbody tr")
        .filter({ has: fresh.getByText("A", { exact: true }) })
      const region = main(fresh).getByRole("region", {
        name: "Service Requirements",
        exact: true,
      })
      const dimensions = await fresh.evaluate(() => ({
        width: innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }))
      await info.attach(lane.id, {
        body: JSON.stringify({
          ...dimensions,
          main: await main(fresh).boundingBox(),
          region: await region.boundingBox(),
          filters: await region
            .getByRole("searchbox", { name: "Search services", exact: true })
            .locator("../..")
            .boundingBox(),
          table: await table(fresh).boundingBox(),
          row: await row.boundingBox(),
        }),
        contentType: "application/json",
      })
      expect(dimensions.width).toBe(lane.width)
      expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth)
      const compact = row.getByText(
        "4 packages · Multiple pricing models · Design",
        { exact: true },
      )
      if (lane.width < 640) {
        await expect(compact).toBeVisible()
        for (const index of [5, 6, 7])
          await expect(row.locator("td").nth(index)).toBeHidden()
      } else {
        await expect(compact).toBeHidden()
        for (const name of ["4", "Multiple pricing models", "Design"]) {
          await expect(
            row.getByRole("cell", { name, exact: true }),
          ).toBeVisible()
        }
      }
      for (const [index, name] of [
        "Consultation",
        "Agreement",
        "Payment",
        "Quotation",
      ].entries()) {
        const header = table(fresh).getByRole("columnheader", {
          name,
          exact: true,
        })
        await expect(header).toBeVisible()
        if (lane.width < 640)
          await expect(header.locator("[aria-hidden=true]")).toBeVisible()
        await expect(
          row
            .locator("td")
            .nth(index + 1)
            .getByText(index < 2 ? "Required" : "Not required", {
              exact: true,
            }),
        ).toHaveCount(1)
      }
      expect(catalogGets).toBe(settledGets)
    },
  )
})

async function tabTo(page: Page, locator: Locator) {
  for (let index = 0; index < 30; index += 1) {
    if (await locator.evaluate((node) => node === document.activeElement))
      return
    await page.keyboard.press("Tab")
  }
  await expect(locator).toBeFocused()
}

test("PG-061 T015 keyboard filters and management handoff", async ({
  page,
}, info) => {
  info.setTimeout(70_000)
  await variants(
    page,
    [
      { id: "V064", width: 390 },
      { id: "V065", width: 1440 },
    ],
    async (fresh, lane) => {
      await fresh.setViewportSize({ width: lane.width, height: 900 })
      let catalogGets = 0
      fresh.on("request", (request) => {
        if (
          request.method() === "GET" &&
          new URL(request.url()).pathname === "/api/services"
        )
          catalogGets += 1
      })
      await mount(fresh, fixture)
      const baseline = catalogGets
      const department = main(fresh).getByRole("combobox", {
        name: "Filter by department",
        exact: true,
      })
      const pricingPicker = main(fresh).getByRole("combobox", {
        name: "Filter by pricing",
        exact: true,
      })
      const reset = main(fresh).getByRole("button", {
        name: "Reset filters",
        exact: true,
      })
      const list = fresh.getByRole("listbox")
      await expect(reset).toHaveCount(0)
      await tabTo(fresh, department)
      await fresh.keyboard.press("Enter")
      const design = list.getByRole("option", { name: "Design", exact: true })
      await expect(design).toBeVisible()
      await fresh.keyboard.press("Escape")
      await expect(list).toHaveCount(0)
      await expect(department).toBeFocused()
      await fresh.keyboard.press("Enter")
      await fresh.keyboard.press("Home")
      await fresh.keyboard.press("ArrowDown")
      await expect(design).toBeFocused()
      await fresh.keyboard.press("Enter")
      await expect(department).toBeFocused()
      await expect(rowNames(fresh)).toHaveText(["B", "A", "C"])
      await tabTo(fresh, pricingPicker)
      await fresh.keyboard.press("Enter")
      await expect(
        list.getByRole("option", { name: "Pricing configured", exact: true }),
      ).toBeVisible()
      await fresh.keyboard.press("Escape")
      await expect(list).toHaveCount(0)
      await expect(pricingPicker).toBeFocused()
      await tabTo(fresh, reset)
      await fresh.keyboard.press("Enter")
      await expect(reset).toHaveCount(0)
      await expect(rowNames(fresh)).toHaveText(["B", "D", "E", "F", "A", "C"])
      expect(catalogGets).toBe(baseline)
      await expect(
        main(fresh).getByRole("button", {
          name: /edit|delete|create|activate/i,
        }),
      ).toHaveCount(0)
      await fresh.reload()
      await tabTo(
        fresh,
        main(fresh).getByRole("link", { name: "Manage services", exact: true }),
      )
      await fresh.keyboard.press("Enter")
      await expect(fresh).toHaveURL(/\/services$/)
      await expect(main(fresh)).toHaveCount(0)
      const destination = fresh.getByRole("main", {
        name: "Service management",
      })
      await expect(
        destination.getByRole("heading", {
          name: "Service Management",
          exact: true,
        }),
      ).toBeVisible()
      const destinationFocus = await fresh.evaluate(
        () => document.activeElement?.outerHTML,
      )
      await info.attach(`${lane.id}-destination-focus`, {
        body: JSON.stringify(destinationFocus),
        contentType: "application/json",
      })
      await tabTo(
        fresh,
        destination.getByRole("searchbox", {
          name: "Search services",
          exact: true,
        }),
      )
    },
  )
})

test("PG-061 T016 transport cancellation, obsolete responses and teardown", async ({
  page,
  request,
}, info) => {
  info.setTimeout(85_000)
  await variants(
    page,
    [
      { id: "V066", status: null },
      { id: "V067", status: 200 },
      { id: "V068", status: 503 },
      { id: "V069", status: null },
    ] as const,
    async (fresh, lane) => {
      if (lane.id === "V066") {
        expect(process.env.PG061_CATALOG_UPSTREAM).toBe("http://127.0.0.1:5274")
        await mount(fresh, fixture)
        const identity = `pg061-${randomUUID()}`
        await fresh.route(
          "**/api/services",
          (route) =>
            route.continue({
              headers: {
                ...route.request().headers(),
                "x-pg061-held-catalog": identity,
              },
            }),
          { times: 1 },
        )
        await fresh.evaluate(() =>
          window.dispatchEvent(new Event("nexus:data-changed")),
        )
        const receipt = async () => {
          const response = await request.get(
            `http://127.0.0.1:5274/__pg061/receipt?lane=${identity}`,
          )
          expect(response.status()).toBe(200)
          return (await response.json()) as {
            received?: boolean
            closed?: boolean
          }
        }
        await expect.poll(async () => (await receipt()).received).toBe(true)
        console.log(`PG-061 V066 upstream received ${identity}`)
        const failed = fresh
          .waitForEvent("requestfailed", {
            timeout: 8_000,
            predicate: (candidate) =>
              new URL(candidate.url()).pathname === "/api/services",
          })
          .catch(() => null)
        await main(fresh)
          .getByRole("link", { name: "Manage services", exact: true })
          .click({ timeout: 5_000 })
        await expect(main(fresh)).toHaveCount(0)
        const failure = (await failed)?.failure()
        await info.attach(lane.id, {
          body: JSON.stringify({
            identity,
            failure,
            upstream: await receipt(),
          }),
          contentType: "application/json",
        })
        expect(failure?.errorText).toContain("ERR_ABORTED")
        return
      }
      if (lane.id === "V069") {
        await mount(fresh, [service("Account A catalog")])
        await expect(rowNames(fresh)).toHaveText(["Account A catalog"])
        const releaseOld = responseGate()
        let observedOld = false
        let settledOld = false
        await fresh.route(
          "**/api/services",
          async (intercept) => {
            observedOld = true
            await releaseOld.promise
            try {
              await intercept.fulfill({
                json: { services: [service("Account A late catalog")] },
              })
            } catch (error) {
              console.log(
                `PG-061 V069 torn-down request release: ${String(error)}`,
              )
            } finally {
              settledOld = true
            }
          },
          { times: 1 },
        )
        const replacement = await fresh.context().newPage()
        try {
          await fresh.evaluate(() =>
            window.dispatchEvent(new Event("nexus:data-changed")),
          )
          await expect.poll(() => observedOld).toBe(true)
          await fresh
            .getByRole("button", { name: "Account menu", exact: true })
            .click({ timeout: 5_000 })
          await fresh
            .getByRole("menuitem", { name: "Log out", exact: true })
            .click({ timeout: 5_000 })
          await expect(fresh).toHaveURL(/\/login$/)
          await expect(main(fresh)).toHaveCount(0)
          expect(
            await fresh.evaluate(() =>
              sessionStorage.getItem("nexus.auth.token"),
            ),
          ).toBeNull()
          await restoreSession(replacement, "SUPERADMIN", {
            initialServices: [service("Account B catalog")],
          })
          await replacement.goto(route)
          await expect(rowNames(replacement)).toHaveText(["Account B catalog"])
          releaseOld.resolve()
          await expect.poll(() => settledOld).toBe(true)
          await expect(rowNames(replacement)).toHaveText(["Account B catalog"])
          await expect(
            main(replacement).getByText(/Account A (?:late )?catalog/),
          ).toHaveCount(0)
        } finally {
          releaseOld.resolve()
          await replacement.close()
        }
        return
      }
      await mount(fresh, fixture)
      await fresh.evaluate(() => {
        const originalFetch = window.fetch.bind(window)
        let first = true
        window.fetch = (input, options) => {
          const url = new URL(
            input instanceof Request ? input.url : String(input),
            location.origin,
          )
          if (
            first &&
            url.origin === location.origin &&
            url.pathname === "/api/services"
          ) {
            first = false
            return originalFetch(input, { ...options, signal: null }).then(
              (response) => {
                const originalJson = response.json.bind(response)
                response.json = async () => {
                  const body = await originalJson()
                  document.documentElement.dataset.pg061ObsoleteJson = String(
                    response.status,
                  )
                  return body
                }
                return response
              },
            )
          }
          return originalFetch(input, options)
        }
      })
      const release = responseGate()
      let calls = 0
      await fresh.route("**/api/services", async (intercept) => {
        calls += 1
        if (calls === 1) {
          await release.promise
          await intercept.fulfill({
            status: lane.status,
            headers: { "x-pg061-response": "obsolete" },
            json:
              lane.status === 200
                ? { services: [service("Obsolete catalog")] }
                : { error: "Obsolete error" },
          })
          return
        }
        await intercept.fulfill({
          json: {
            services: [
              service("Current catalog", { packages: [pack("current")] }),
            ],
          },
        })
      })
      try {
        await fresh.evaluate(() =>
          window.dispatchEvent(new Event("nexus:data-changed")),
        )
        await expect.poll(() => calls, { timeout: 6_000 }).toBe(1)
        await fresh.evaluate(() =>
          window.dispatchEvent(new Event("nexus:data-changed")),
        )
        await expect(rowNames(fresh)).toHaveText(["Current catalog"])
        const delivery = fresh.waitForResponse(
          (response) => response.headers()["x-pg061-response"] === "obsolete",
        )
        release.resolve()
        const obsolete = await delivery
        expect(obsolete.status()).toBe(lane.status)
        expect(await obsolete.finished()).toBeNull()
        await obsolete.body()
        if (lane.status === 200) {
          await expect(fresh.locator("html")).toHaveAttribute(
            "data-pg061-obsolete-json",
            "200",
          )
        }
        await fresh.evaluate(
          () =>
            new Promise<void>((resolve) =>
              requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve()),
              ),
            ),
        )
        await expect(rowNames(fresh)).toHaveText(["Current catalog"])
        await expect(
          readiness(fresh).getByText("100%", { exact: true }),
        ).toBeVisible()
        await expect(main(fresh).getByRole("alert")).toHaveCount(0)
        expect(calls).toBe(2)
      } finally {
        release.resolve()
      }
    },
  )
})

test("PG-061 T017 pending refresh, retained failure and retry", async ({
  page,
}) => {
  await mount(page, fixture)
  const pending = responseGate()
  const received = responseGate()
  const release = responseGate()
  let requests = 0
  await page.route("**/api/services", async (intercept) => {
    requests += 1
    if (requests === 1) {
      received.resolve()
      await pending.promise
      await intercept.fulfill({
        status: 503,
        json: { message: "Synthetic unavailable" },
      })
      return
    }
    await release.promise
    await intercept.fulfill({ json: { services: [service("Retry catalog")] } })
  })
  try {
    await test.step("V070", async () => {
      await page.evaluate(() =>
        window.dispatchEvent(new Event("nexus:data-changed")),
      )
      await received.promise
      await expect(rowNames(page)).toHaveText(["B", "D", "E", "F", "A", "C"])
      await expect(
        figures(page).getByText("4 / 6", { exact: true }),
      ).toBeVisible()
    })
    pending.resolve()
    await test.step("V071", async () => {
      await expect(main(page).getByRole("alert")).toBeVisible()
      await expect(rowNames(page)).toHaveText(["B", "D", "E", "F", "A", "C"])
      await expect(
        figures(page).getByText("4 / 6", { exact: true }),
      ).toBeVisible()
    })
    await test.step("V072", async () => {
      release.resolve()
      await main(page)
        .getByRole("button", { name: "Try again", exact: true })
        .click()
      await expect(rowNames(page)).toHaveText(["Retry catalog"])
      await expect(main(page).getByRole("alert")).toHaveCount(0)
      expect(requests).toBe(2)
    })
  } finally {
    pending.resolve()
    release.resolve()
  }
})
