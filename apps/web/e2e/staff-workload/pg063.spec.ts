import {
  expect,
  test,
  type Locator,
  type Page,
  type Route,
} from "@playwright/test"
import { defaultPreferences } from "../../src/features/settings/api/settings-api"
import type { WorkloadStaff } from "../../src/features/workload/model/workload"
import { accountFor, regressionAppearance } from "../regression-support"

const week = "2026-11-09"
const department = { id: "planning", name: "Planning" }
const head = { ...accountFor("STAFF"), headOf: department }

function employee(
  name: string,
  status: string,
  capacity: WorkloadStaff["capacity"],
  hours: number | null | undefined,
): WorkloadStaff {
  return {
    id: name.toLowerCase(),
    fullName: name,
    position: "Planner",
    status,
    profileSpecialties: [],
    team: null,
    capacity,
    assignments:
      hours === undefined
        ? []
        : [
            {
              id: `allocation-${name}`,
              employeeId: name.toLowerCase(),
              projectId: "planning-project",
              weeklyHours: hours,
              allocationStart: week,
              allocationEnd: null,
              project: {
                id: "planning-project",
                name: "Planning Project",
                status: "IN_PROGRESS",
              },
            },
          ],
  }
}

const recorded = (scheduledHours: number, timeOffHours = 0) => ({
  scheduledHours,
  timeOffHours,
})
const cohort = [
  employee("Alice", "ACTIVE", recorded(40, 8), 10),
  employee("Bea", "ACTIVE", recorded(20), 18),
  employee("Cody", "ACTIVE", recorded(8, 8), 4),
  employee("Dara", "ACTIVE", null, 6),
  employee("Evan", "ACTIVE", recorded(10), null),
  employee("Flora", "ON_LEAVE", recorded(40), 100),
  employee("Gus", "INACTIVE", recorded(40), 100),
]

test("PG-063 targeted removal navigation supporting checks", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(90_000)
  const failures: Error[] = []
  for (const width of [390, 559, 560, 767, 768, 1440]) {
    const context = await browser.newContext({
      baseURL,
      reducedMotion: "reduce",
      viewport: { width, height: width === 390 ? 844 : 900 },
    })
    const page = await context.newPage()
    page.setDefaultTimeout(3500)
    try {
      await test.step(`${width}px removal and continued keyboard navigation`, async () => {
        await workloadKeyboardFixture(page)
        await page.goto("/staff-workload", { timeout: 45_000 })
        await page
          .getByRole("button", { name: "More actions for Alice", exact: true })
          .click()
        await page
          .getByRole("menuitem", { name: "Unassign", exact: true })
          .click()
        const dialog = page.getByRole("dialog", {
          name: "Unassign staff?",
          exact: true,
        })
        await keyboardFocus(
          page,
          dialog.getByRole("button", { name: "Unassign staff", exact: true }),
        )
        const removal = page.waitForResponse(
          (response) =>
            response.request().method() === "DELETE" &&
            new URL(response.url()).pathname.endsWith("/allocation-Alice"),
        )
        await page.keyboard.press("Enter")
        expect((await removal).status()).toBe(200)
        await expect(dialog).toHaveCount(0)
        const focus = await page.evaluate(
          () =>
            document.activeElement?.getAttribute("aria-label") ??
            document.activeElement?.tagName,
        )
        const surviving = page.getByRole("button", {
          name: "More actions for Bea",
          exact: true,
        })
        await keyboardFocus(page, surviving)
        await page.keyboard.press("ArrowDown")
        await expect(
          page.getByRole("menu", { name: "Actions for Bea" }),
        ).toBeVisible()
        console.log(
          `PG-063 supporting ${width}px removal verified; focus after removal: ${focus}`,
        )
      })
    } catch (error) {
      failures.push(laneFailure(String(width), error))
    } finally {
      await context.close()
    }
  }
  if (failures.length)
    throw new AggregateError(failures, "Independent removal navigation")
})

test("PG-063 targeted assignment validation supporting checks", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(90_000)
  const failures: Error[] = []
  for (const id of ["V164", "V166", "V167"] as const) {
    const context = await browser.newContext({
      baseURL,
      reducedMotion: "reduce",
    })
    const page = await context.newPage()
    page.setDefaultTimeout(3500)
    try {
      await test.step(id, async () => {
        const fixture = await workloadKeyboardFixture(page)
        await page.goto("/staff-workload", { timeout: 45_000 })
        await page
          .getByRole("button", { name: "More actions for Alice", exact: true })
          .click()
        await page
          .getByRole("menuitem", { name: "Assign to project", exact: true })
          .click()
        const dialog = page.getByRole("dialog", {
          name: "Assign staff",
          exact: true,
        })
        const project = dialog.getByRole("combobox", {
          name: "Project",
          exact: true,
        })
        if (id !== "V164") {
          await project.click()
          await page.getByRole("option", { name: /Planning Project/ }).click()
        }
        const hours = dialog.locator('input[name="weeklyHours"]')
        await keyboardFocus(page, hours)
        await page.keyboard.press("Control+a")
        await page.keyboard.type(id === "V166" ? "0" : "10")
        const date = dialog.locator('input[name="endDate"]')
        await expect(date).toHaveValue("")
        await date.fill(week)
        if (id === "V167") {
          await keyboardFocus(page, date)
          await page.keyboard.press("ArrowLeft")
          await page.keyboard.press("ArrowDown")
          expect(
            await date.evaluate(
              (input: HTMLInputElement) => input.validity.rangeUnderflow,
            ),
          ).toBe(true)
        }
        await keyboardFocus(
          page,
          dialog.getByRole("button", { name: "Confirm assignment" }),
        )
        await page.keyboard.press("Enter")
        expect(fixture.mutationMethods).toEqual([])
        const expectedFocus =
          id === "V164" ? project : id === "V166" ? hours : date
        await expect(expectedFocus).toBeFocused()
        await expect(dialog.locator("[data-field-error]")).toBeVisible()
        console.log(`PG-063 supporting ${id} verified`)
      })
    } catch (error) {
      failures.push(laneFailure(id, error))
    } finally {
      await context.close()
    }
  }
  if (failures.length)
    throw new AggregateError(failures, "Independent assignment validation")
})

test("PG-063 targeted dialog containment supporting checks", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000)
  const failures: Error[] = []
  for (const width of [390, 559, 560, 767, 768, 1440]) {
    const context = await browser.newContext({
      baseURL,
      reducedMotion: "reduce",
      viewport: { width, height: width === 390 ? 844 : 900 },
    })
    const page = await context.newPage()
    page.setDefaultTimeout(3500)
    try {
      await workloadKeyboardFixture(page)
      await page.goto("/staff-workload", { timeout: 45_000 })
      const opener = page.getByRole("button", {
        name: "More actions for Alice",
        exact: true,
      })
      for (const [action, title] of [
        ["Edit capacity", "Edit weekly capacity"],
        ["Assign to project", "Assign staff"],
        ["Unassign", "Unassign staff?"],
      ] as const) {
        for (const dismiss of ["Escape", "Cancel"] as const) {
          const id = `${width} ${action} ${dismiss}`
          try {
            await test.step(id, async () => {
              await opener.click()
              await page
                .getByRole("menuitem", { name: action, exact: true })
                .click()
              const dialog = page.getByRole("dialog", {
                name: title,
                exact: true,
              })
              await expect(dialog).toBeVisible()
              for (const key of ["Tab", "Shift+Tab"]) {
                await page.keyboard.press(key)
                await expect
                  .poll(() =>
                    dialog.evaluate((el) =>
                      el.contains(document.activeElement),
                    ),
                  )
                  .toBe(true)
              }
              if (dismiss === "Cancel") {
                await keyboardFocus(
                  page,
                  dialog.getByRole("button", { name: "Cancel", exact: true }),
                )
              }
              await page.keyboard.press(
                dismiss === "Cancel" ? "Enter" : "Escape",
              )
              await expect(dialog).toHaveCount(0)
              await expect(opener).toBeFocused()
              console.log(`PG-063 supporting ${id} verified`)
            })
          } catch (error) {
            failures.push(laneFailure(id, error))
            await page.goto("/staff-workload", { timeout: 45_000 })
          }
        }
      }
    } finally {
      await context.close()
    }
  }
  if (failures.length)
    throw new AggregateError(
      failures,
      "Independent dialog containment observations",
    )
})

test("PG-063 targeted details and replacement supporting checks", async ({
  page,
}) => {
  test.setTimeout(65_000)
  let replacement = false
  await page.addInitScript(() =>
    sessionStorage.setItem("nexus.auth.token", "pg063-synthetic"),
  )
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === "/api/auth/me")
      return route.fulfill({
        json: {
          user: replacement
            ? {
                ...head,
                id: "replacement-head",
                fullName: "Replacement Head",
                headOf: { id: "replacement", name: "Replacement" },
              }
            : head,
        },
      })
    if (path === "/api/auth/settings")
      return route.fulfill({
        json: {
          preferences: {
            ...defaultPreferences,
            appearance: regressionAppearance,
          },
          sessions: [],
        },
      })
    if (path === "/api/workload")
      return route.fulfill({
        json: {
          department: replacement
            ? { id: "replacement", name: "Replacement" }
            : department,
          week: new URL(route.request().url()).searchParams.get("week"),
          projects: [],
          staff: [
            employee(
              replacement ? "Replacement Staff" : "Alice",
              "ACTIVE",
              recorded(40),
              undefined,
            ),
          ],
        },
      })
    return route.fulfill({ json: { notifications: [], unreadCount: 0 } })
  })
  const opener = page.getByRole("button", {
    name: "More actions for Alice",
    exact: true,
  })
  const details = page.getByRole("dialog").filter({
    has: page.getByRole("button", { name: "Close workload details" }),
  })
  async function prepareDetails() {
    await opener.click()
    await page
      .getByRole("menuitem", { name: "View workload", exact: true })
      .click()
    await expect(
      details.getByRole("heading", { name: "Alice", exact: true }),
    ).toBeVisible()
  }
  await page.goto("/staff-workload", { timeout: 45_000 })
  await test.step("V159 independently opened details Escape and focus", async () => {
    await prepareDetails()
    await page.keyboard.press("Escape")
    await expect(details).toHaveCount(0)
    await expect(opener).toBeFocused()
  })
  await test.step("V160 replacement account remount clears open details", async () => {
    await prepareDetails()
    replacement = true
    const fresh = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/api/workload",
    )
    await page.reload()
    expect((await fresh).status()).toBe(200)
    await expect(
      page
        .getByRole("region", { name: "Staff workload table" })
        .getByText("Replacement Staff", { exact: true }),
    ).toBeVisible()
    await expect(
      page
        .getByRole("button", { name: "Account menu" })
        .getByText("Replacement Head", { exact: true }),
    ).toBeVisible()
    await expect(opener).toHaveCount(0)
    await expect(details).toHaveCount(0)
  })
})

test("PG-063 targeted capacity dialog supporting checks", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(90_000)
  const failures: Error[] = []
  for (const id of ["V163", "V168"] as const) {
    const context = await browser.newContext({
      baseURL,
      reducedMotion: "reduce",
    })
    const page = await context.newPage()
    page.setDefaultTimeout(3500)
    let release!: () => void
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    const writes: unknown[] = []
    try {
      await test.step(id, async () => {
        await workloadKeyboardFixture(page, async (route) => {
          writes.push(route.request().postDataJSON())
          if (id === "V168" && writes.length === 1) {
            await held
            return route.fulfill({
              status: 409,
              json: { error: "Synthetic capacity conflict" },
            })
          }
          return route.fulfill({ json: { saved: true } })
        })
        await page.goto("/staff-workload", { timeout: 45_000 })
        // Pointer setup opens the real dialog. Only downstream keyboard predicates are scored here.
        await page
          .getByRole("button", { name: "More actions for Alice" })
          .click()
        await page.getByRole("menuitem", { name: "Edit capacity" }).click()
        const dialog = page.getByRole("dialog", {
          name: "Edit weekly capacity",
        })
        const scheduled = dialog.locator('input[name="scheduledHours"]')
        const timeOff = dialog.locator('input[name="timeOffHours"]')
        const save = dialog.getByRole("button", { name: "Save capacity" })
        async function type(field: Locator, value: string) {
          await keyboardFocus(page, field)
          await page.keyboard.press("Control+a")
          await page.keyboard.type(value)
        }
        async function submit() {
          await keyboardFocus(page, save)
          await page.keyboard.press("Enter")
        }
        await type(scheduled, id === "V163" ? "8" : "36")
        await type(timeOff, id === "V163" ? "9" : "4")
        await submit()
        if (id !== "V168") {
          const invalid = timeOff
          await expect(invalid).toBeFocused()
          expect(
            await invalid.evaluate(
              (input: HTMLInputElement) => input.validity.rangeOverflow,
            ),
          ).toBe(true)
          await expect(dialog.locator("[data-field-error]")).toBeVisible()
          expect(writes).toEqual([])
          return
        }
        await expect.poll(() => writes.length).toBe(1)
        await expect(
          dialog.getByRole("button", { name: "Saving…" }),
        ).toBeDisabled()
        release()
        await expect(dialog.getByRole("alert")).toHaveText(
          "Synthetic capacity conflict",
        )
        await expect(scheduled).toHaveValue("36")
        await expect(timeOff).toHaveValue("4")
        await submit()
        await expect(dialog).toHaveCount(0)
        expect(writes).toEqual(
          Array(2).fill({
            employeeId: "alice",
            week,
            scheduledHours: 36,
            timeOffHours: 4,
          }),
        )
      })
      console.log(`PG-063 supporting ${id} verified`)
    } catch (error) {
      failures.push(laneFailure(id, error))
    } finally {
      release()
      await context.close()
    }
  }
  if (failures.length)
    throw new AggregateError(failures, "Independent capacity dialog checks")
})

async function keyboardFocus(page: Page, target: Locator, key = "Tab") {
  for (let index = 0; index < 100; index += 1) {
    if (await target.evaluate((element) => element === document.activeElement))
      return
    await page.keyboard.press(key)
  }
  await expect(target).toBeFocused()
}

function laneFailure(id: string, error: unknown) {
  return new Error(
    `${id}: ${error instanceof Error ? error.message : String(error)}`,
    { cause: error },
  )
}

async function workloadKeyboardFixture(
  page: Page,
  onMutation?: (route: Route) => Promise<void>,
) {
  const alice = employee("Alice", "ACTIVE", recorded(40, 8), 10)
  const bea = employee("Bea", "ACTIVE", recorded(20), undefined)
  let removed = false
  const mutationMethods: string[] = []
  await page.addInitScript(() =>
    sessionStorage.setItem("nexus.auth.token", "pg063-synthetic"),
  )
  await page.clock.setFixedTime(new Date(`${week}T08:00:00Z`))
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url())
    const method = route.request().method()
    if (url.pathname === "/api/auth/me")
      return route.fulfill({ json: { user: head } })
    if (url.pathname === "/api/auth/settings")
      return route.fulfill({
        json: {
          preferences: {
            ...defaultPreferences,
            appearance: regressionAppearance,
          },
          sessions: [],
        },
      })
    if (url.pathname === "/api/workload") {
      return route.fulfill({
        json: {
          department,
          week: url.searchParams.get("week"),
          staff: [
            { ...alice, assignments: removed ? [] : alice.assignments },
            bea,
          ],
          projects: [
            {
              id: "planning-project",
              name: "Planning Project",
              requestId: "request-1",
              request: null,
              status: "IN_PROGRESS",
              staff: [],
            },
          ],
        },
      })
    }
    if (url.pathname.startsWith("/api/workload/")) {
      mutationMethods.push(method)
      if (onMutation) return onMutation(route)
      if (method === "DELETE") removed = true
      return route.fulfill({ json: { saved: true } })
    }
    return route.fulfill({ json: { notifications: [], unreadCount: 0 } })
  })
  return {
    reset: () => {
      removed = false
    },
    mutationMethods,
  }
}

async function chooseWorkloadAction(
  page: Page,
  name: string,
  action: string,
  activation = "Enter",
) {
  const trigger = page.getByRole("button", {
    name: `More actions for ${name}`,
    exact: true,
  })
  await keyboardFocus(page, trigger)
  await page.keyboard.press("ArrowDown")
  const menu = page.getByRole("menu", { name: `Actions for ${name}` })
  const item = menu.getByRole("menuitem", { name: action, exact: true })
  await expect(menu).toBeVisible()
  await expect(item).toBeVisible()
  const box = await item.boundingBox()
  expect(box && box.width > 0 && box.height > 0).toBeTruthy()
  await expect(item).toBeEnabled()
  await keyboardFocus(page, item, "ArrowDown")
  await page.keyboard.press(activation)
  return trigger
}

test("PG-063 T020 keyboard controls and measured responsive layout", async ({
  context,
}) => {
  test.setTimeout(240_000)
  const failures: Error[] = []
  const widths = [390, 559, 560, 767, 768, 1440]
  for (const [index, width] of widths.entries()) {
    const layouts = [
      ["View workload", "Alice"],
      ["Edit capacity", "Edit weekly capacity"],
      ["Assign to project", "Assign staff"],
      ["Unassign", "Unassign staff?"],
    ]
    for (const [offset, [action, title]] of layouts.entries()) {
      const id = `V${133 + index * 4 + offset}`
      const page = await context.newPage()
      try {
        await test.step(`${id} ${width} ${action}`, async () => {
          page.setDefaultTimeout(3000)
          await page.setViewportSize({
            width,
            height: width === 390 ? 844 : 900,
          })
          await workloadKeyboardFixture(page)
          const table = page.getByRole("region", {
            name: "Staff workload table",
          })
          await page.goto("/staff-workload", { timeout: 45_000 })
          await expect(table.getByText("Alice", { exact: true })).toBeVisible()
          const geometry = await table.evaluate((el) => ({
            documentWidth: document.documentElement.clientWidth,
            documentScroll: document.documentElement.scrollWidth,
            tableClient: el.clientWidth,
            tableScroll: el.scrollWidth,
            viewport: innerWidth,
          }))
          expect(geometry.viewport).toBe(width)
          expect(geometry.documentScroll).toBe(geometry.documentWidth)
          if (offset === 0 && width < 850) {
            await keyboardFocus(page, table)
            expect(geometry.tableScroll).toBeGreaterThan(geometry.tableClient)
            await page.keyboard.press("ArrowRight")
            await expect
              .poll(() => table.evaluate((el) => el.scrollLeft))
              .toBeGreaterThan(0)
          }
          const trigger = await chooseWorkloadAction(page, "Alice", action)
          const dialog =
            offset === 0
              ? page.getByRole("dialog").filter({
                  has: page.getByRole("button", {
                    name: "Close workload details",
                    exact: true,
                  }),
                })
              : page.getByRole("dialog", { name: title, exact: true })
          await expect(dialog).toBeVisible()
          const focusedInside = () =>
            dialog.evaluate((el) => el.contains(document.activeElement))
          if (offset !== 0) {
            await expect.poll(focusedInside).toBe(true)
            await page.keyboard.press("Tab")
            await expect.poll(focusedInside).toBe(true)
            await page.keyboard.press("Shift+Tab")
            await expect.poll(focusedInside).toBe(true)
          }
          await page.keyboard.press("Escape")
          await expect(dialog).toHaveCount(0)
          await expect(trigger).toBeFocused()
          if (offset === 0) return
          await chooseWorkloadAction(page, "Alice", action)
          const cancel = dialog.getByRole("button", {
            name: "Cancel",
            exact: true,
          })
          await keyboardFocus(page, cancel)
          await page.keyboard.press("Enter")
          await expect(dialog).toHaveCount(0)
          await expect(trigger).toBeFocused()
          if (offset === 3) {
            await chooseWorkloadAction(page, "Alice", action)
            const confirm = dialog.getByRole("button", {
              name: "Unassign staff",
              exact: true,
            })
            await keyboardFocus(page, confirm)
            const deletion = page.waitForResponse(
              (response) =>
                response.request().method() === "DELETE" &&
                new URL(response.url()).pathname.endsWith("/allocation-Alice"),
            )
            await page.keyboard.press("Enter")
            expect((await deletion).status()).toBe(200)
            await expect(dialog).toHaveCount(0)
            const focus = await page.evaluate(
              () => document.activeElement?.outerHTML ?? "",
            )
            await test.info().attach(`${id}-geometry-and-focus`, {
              body: JSON.stringify({ geometry, focus }),
              contentType: "application/json",
            })
            await keyboardFocus(
              page,
              page.getByRole("button", {
                name: "More actions for Bea",
                exact: true,
              }),
            )
            await expect(
              page.getByRole("button", {
                name: "More actions for Bea",
                exact: true,
              }),
            ).toBeFocused()
          }
        })
      } catch (error) {
        failures.push(laneFailure(`${id} ${width} ${action}`, error))
      } finally {
        await page.close()
      }
    }
  }
  if (failures.length)
    throw new AggregateError(failures, "Independent PG-063 T020 lanes failed")
})

test("PG-063 T022 keyboard validation and draft-preserving retry", async ({
  context,
}) => {
  test.setTimeout(150_000)
  let page = await context.newPage()
  let fixture: Awaited<ReturnType<typeof workloadKeyboardFixture>>
  const payloads: unknown[] = []
  let pendingLane = false
  let releaseFailure: (() => void) | undefined
  const firstResponse = new Promise<void>((resolve) => {
    releaseFailure = resolve
  })
  const handleMutation = async (route: Route) => {
    payloads.push(route.request().postDataJSON() as unknown)
    if (!pendingLane)
      return route.fulfill({
        status: 400,
        json: { error: "Unexpected invalid mutation" },
      })
    if (payloads.length === 1) {
      await firstResponse
      return route.fulfill({
        status: 409,
        json: { error: "Synthetic capacity conflict" },
      })
    }
    return route.fulfill({ json: { saved: true } })
  }
  const failures: Error[] = []
  const ready = async () => {
    await page?.close()
    page = await context.newPage()
    page.setDefaultTimeout(2500)
    fixture = await workloadKeyboardFixture(page, handleMutation)
    await page.goto("/staff-workload", { timeout: 45_000 })
    await expect(
      page
        .getByRole("region", { name: "Staff workload table" })
        .getByText("Alice", { exact: true }),
    ).toBeVisible()
  }
  async function enter(target: Locator, value: string) {
    await keyboardFocus(page, target)
    await page.keyboard.press("Control+a")
    await page.keyboard.press("Backspace")
    if (value) await page.keyboard.type(value)
  }
  async function submit(button: Locator) {
    await keyboardFocus(page, button)
    await page.keyboard.press("Enter")
  }
  async function openCapacity() {
    await ready()
    await chooseWorkloadAction(page, "Alice", "Edit capacity", "Space")
    return page.getByRole("dialog", { name: "Edit weekly capacity" })
  }
  const attempts = [
    ["V161", "", null, "Scheduled hours"],
    ["V162", "169", null, "Scheduled hours"],
    ["V163", "8", "9", "Time off / holiday hours"],
  ] as const
  for (const [id, scheduled, timeOff, focus] of attempts) {
    try {
      await test.step(id, async () => {
        const dialog = await openCapacity()
        const before = fixture.mutationMethods.length
        await enter(
          dialog.getByLabel("Scheduled hours", { exact: true }),
          scheduled,
        )
        if (timeOff !== null)
          await enter(
            dialog.getByLabel("Time off / holiday hours", { exact: true }),
            timeOff,
          )
        await submit(
          dialog.getByRole("button", { name: "Save capacity", exact: true }),
        )
        expect(fixture.mutationMethods).toHaveLength(before)
        const field = dialog.locator(
          focus === "Scheduled hours"
            ? 'input[name="scheduledHours"]'
            : 'input[name="timeOffHours"]',
        )
        await expect(field).toBeFocused()
        expect(
          await field.evaluate((input: HTMLInputElement) => ({
            valid: input.validity.valid,
            message: input.validationMessage,
          })),
        ).toEqual({ valid: false, message: expect.any(String) })
      })
    } catch (error) {
      failures.push(laneFailure(id, error))
    }
  }
  for (const [id, focus] of [
    ["V164", "Project"],
    ["V165", "Staff"],
    ["V166", "Hours per week"],
    ["V167", "End date"],
  ] as const) {
    try {
      await test.step(id, async () => {
        await ready()
        if (id === "V165") {
          await submit(page.getByRole("button", { name: /^Assign staff \d+$/ }))
          await submit(
            page
              .getByRole("dialog", { name: "Staffing attention" })
              .getByRole("button", { name: "Assign staff", exact: true }),
          )
        } else {
          await chooseWorkloadAction(
            page,
            "Alice",
            "Assign to project",
            "Space",
          )
        }
        const dialog = page.getByRole("dialog", {
          name: "Assign staff",
          exact: true,
        })
        const before = fixture.mutationMethods.length
        if (id === "V166" || id === "V167") {
          const trigger = dialog.getByRole("combobox", {
            name: "Project",
            exact: true,
          })
          await submit(trigger)
          const option = page.getByRole("option", { name: /Planning Project/ })
          await keyboardFocus(page, option, "ArrowDown")
          await page.keyboard.press("Enter")
        }
        await enter(
          dialog.getByLabel("Hours per week", { exact: true }),
          id === "V166" ? "0" : "10",
        )
        if (id === "V167") {
          const date = dialog.getByLabel("End date", { exact: true })
          await date.fill(week)
          await keyboardFocus(page, date)
          await page.keyboard.press("ArrowLeft")
          await page.keyboard.press("ArrowDown")
          expect(
            await date.evaluate(
              (input: HTMLInputElement) => input.validity.rangeUnderflow,
            ),
          ).toBe(true)
        }
        await submit(
          dialog.getByRole("button", {
            name: "Confirm assignment",
            exact: true,
          }),
        )
        expect(fixture.mutationMethods).toHaveLength(before)
        const target =
          id === "V164" || id === "V165"
            ? dialog.getByRole("combobox", { name: focus, exact: true })
            : dialog.locator(
                focus === "Hours per week"
                  ? 'input[name="weeklyHours"]'
                  : 'input[name="endDate"]',
              )
        await expect(target).toBeFocused()
      })
    } catch (error) {
      failures.push(laneFailure(id, error))
    }
  }
  try {
    await test.step("V168 one pending request and successful retry", async () => {
      pendingLane = true
      payloads.length = 0
      const dialog = await openCapacity()
      const scheduled = dialog.getByLabel("Scheduled hours", { exact: true })
      await enter(scheduled, "36")
      await enter(
        dialog.getByLabel("Time off / holiday hours", { exact: true }),
        "4",
      )
      await submit(
        dialog.getByRole("button", { name: "Save capacity", exact: true }),
      )
      await expect.poll(() => payloads.length).toBe(1)
      await expect(
        dialog.getByRole("button", { name: "Saving…" }),
      ).toBeDisabled()
      releaseFailure?.()
      await expect(dialog.getByRole("alert")).toHaveText(
        "Synthetic capacity conflict",
      )
      await expect(scheduled).toHaveValue("36")
      await expect(
        dialog.getByLabel("Time off / holiday hours", { exact: true }),
      ).toHaveValue("4")
      await submit(
        dialog.getByRole("button", { name: "Save capacity", exact: true }),
      )
      await expect(dialog).toHaveCount(0)
      expect(payloads).toEqual(
        Array(2).fill({
          employeeId: "alice",
          week,
          scheduledHours: 36,
          timeOffHours: 4,
        }),
      )
    })
  } catch (error) {
    failures.push(laneFailure("V168", error))
  } finally {
    releaseFailure?.()
    await page?.close()
  }
  if (failures.length)
    throw new AggregateError(failures, "Independent PG-063 T022 lanes failed")
})

test("PG-063 T021 real cancellation, obsolete delivery and account teardown", async ({
  page,
}) => {
  test.setTimeout(130_000)
  page.setDefaultTimeout(5000)
  const middle = "2026-11-16"
  const current = "2026-11-23"
  const upstream = process.env.PG063_MOCK_STUB
  const failures: Error[] = []
  for (const [id, obsoleteStatus] of [
    ["V157", 0],
    ["V158", 200],
    ["V159", 503],
    ["V160", 200],
  ] as const) {
    const tab = await page.context().newPage()
    tab.setDefaultTimeout(5000)
    let release!: () => void
    const released = new Promise<void>((resolve) => {
      release = resolve
    })
    let arrived = false
    try {
      await test.step(id, async () => {
        let actor = head
        let replacement = false
        const staffFor = (name: string) => [
          employee(name, "ACTIVE", recorded(20), undefined),
        ]
        await tab.clock.setFixedTime(new Date(`${week}T08:00:00Z`))
        await tab.addInitScript(
          ({ ignore, middleWeek }) => {
            sessionStorage.setItem("nexus.auth.token", "pg063-synthetic")
            if (!ignore) return
            const normal = window.fetch.bind(window)
            window.fetch = (input, init) => {
              const path = input instanceof Request ? input.url : String(input)
              if (path.includes("/api/workload") && path.includes(middleWeek)) {
                const withoutAbort = { ...init, signal: null }
                return normal(input, withoutAbort)
              }
              return normal(input, init)
            }
          },
          { ignore: obsoleteStatus !== 0, middleWeek: middle },
        )
        await tab.route("**/api/**", async (route) => {
          const url = new URL(route.request().url())
          if (url.pathname === "/api/auth/me")
            return route.fulfill({ json: { user: actor } })
          if (url.pathname === "/api/auth/settings")
            return route.fulfill({
              json: {
                preferences: {
                  ...defaultPreferences,
                  appearance: regressionAppearance,
                },
                sessions: [],
              },
            })
          if (url.pathname === "/api/workload") {
            const requested = url.searchParams.get("week")
            if (requested === middle && !replacement) {
              arrived = true
              if (obsoleteStatus === 0) return route.continue()
              await released
              return route.fulfill({
                status: obsoleteStatus,
                json:
                  obsoleteStatus === 200
                    ? {
                        department,
                        week: middle,
                        staff: staffFor("Obsolete Employee"),
                        projects: [],
                      }
                    : { error: "Obsolete error" },
              })
            }
            return route.fulfill({
              json: {
                department: actor.headOf,
                week: requested,
                projects: [],
                staff: staffFor(
                  replacement
                    ? "Replacement Staff"
                    : requested === current
                      ? "Current Staff"
                      : "Alice",
                ),
              },
            })
          }
          return route.fulfill({ json: { notifications: [], unreadCount: 0 } })
        })
        const table = tab.getByRole("region", { name: "Staff workload table" })
        const opener = () =>
          tab.getByRole("button", { name: /^Change workload week, starting / })
        async function chooseNextWeek(day: number) {
          await keyboardFocus(tab, opener())
          await tab.keyboard.press("Enter")
          const calendar = tab.getByRole("dialog", { name: "Choose a date" })
          await expect(calendar).toBeVisible()
          const target = calendar.getByRole("button", {
            name: `Monday, November ${day}, 2026`,
            exact: true,
          })
          const base = calendar.getByRole("button", {
            name: `Monday, November ${day - 7}, 2026`,
            exact: true,
          })
          await keyboardFocus(tab, base)
          await keyboardFocus(tab, target, "ArrowDown")
          await tab.keyboard.press("Enter")
        }
        await tab.goto("/staff-workload", { timeout: 45_000 })
        await expect(table.getByText("Alice", { exact: true })).toBeVisible()
        const details = tab.getByRole("dialog").filter({
          has: tab.getByRole("button", {
            name: "Close workload details",
            exact: true,
          }),
        })
        try {
          await chooseWorkloadAction(tab, "Alice", "View workload")
          await expect(details).toBeVisible()
        } catch (error) {
          failures.push(
            laneFailure(`${id} independent details prerequisite`, error),
          )
        }
        await tab.keyboard.press("Escape")
        const startingWeek = opener()
        await keyboardFocus(tab, startingWeek)
        await tab.keyboard.press("Enter")
        await tab.keyboard.press("Escape")
        await expect(startingWeek).toBeFocused()
        await chooseNextWeek(16)
        await expect.poll(() => arrived, { timeout: 5000 }).toBe(true)
        await expect(details).toHaveCount(0)
        await expect(opener()).toHaveAccessibleName(/November 16, 2026/)
        if (id === "V160") {
          replacement = true
          actor = {
            ...head,
            id: "replacement-head",
            headOf: { id: "replacement", name: "Replacement" },
          }
          await tab.reload()
          await expect(
            table.getByText("Replacement Staff", { exact: true }),
          ).toBeVisible()
          release()
          await expect(
            table.getByText("Obsolete Employee", { exact: true }),
          ).toHaveCount(0)
          await expect(table.getByText("Alice", { exact: true })).toHaveCount(0)
          return
        }
        if (obsoleteStatus === 0) {
          if (
            !upstream ||
            !/^http:\/\/127\.0\.0\.1:[1-9]\d{3,4}$/.test(upstream)
          )
            throw new Error("Owned hold-capable stub was not verified")
          await expect
            .poll(async () =>
              (await tab.request.get(`${upstream}/__pg063/held`)).status(),
            )
            .toBe(204)
          const aborted = tab.waitForEvent(
            "requestfailed",
            (request) =>
              new URL(request.url()).searchParams.get("week") === middle,
          )
          await chooseNextWeek(23)
          expect((await aborted).failure()?.errorText).toContain("ERR_ABORTED")
        } else {
          await chooseNextWeek(23)
          await expect(
            table.getByText("Current Staff", { exact: true }),
          ).toBeVisible()
          const delivered = tab.waitForResponse(
            (response) =>
              new URL(response.url()).searchParams.get("week") === middle,
          )
          release()
          const response = await delivered
          expect(response.status()).toBe(obsoleteStatus)
          expect(await response.finished()).toBeNull()
          expect(await response.json()).toHaveProperty(
            obsoleteStatus === 200 ? "staff" : "error",
          )
        }
        await expect(opener()).toHaveAccessibleName(/November 23, 2026/)
        await expect(
          table.getByText("Current Staff", { exact: true }),
        ).toBeVisible()
        await expect(
          table.getByText("Obsolete Employee", { exact: true }),
        ).toHaveCount(0)
        await expect(
          tab.getByText("Obsolete error", { exact: true }),
        ).toHaveCount(0)
      })
    } catch (error) {
      failures.push(laneFailure(id, error))
    } finally {
      release()
      await tab.close()
    }
  }
  if (failures.length)
    throw new AggregateError(failures, "Independent PG-063 T021 lanes failed")
})

test("PG-063 T006 shows department-wide workload metrics", async ({ page }) => {
  let staff: WorkloadStaff[] = cohort
  await page.clock.setFixedTime(new Date(`${week}T08:00:00Z`))
  await page.addInitScript(() =>
    sessionStorage.setItem("nexus.auth.token", "pg063-synthetic"),
  )
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === "/api/auth/me") return route.fulfill({ json: { user: head } })
    if (path === "/api/auth/settings")
      return route.fulfill({
        json: {
          preferences: {
            ...defaultPreferences,
            appearance: regressionAppearance,
          },
          sessions: [],
        },
      })
    if (path === "/api/workload")
      return route.fulfill({
        json: { department, week, staff, projects: [] },
      })
    return route.fulfill({ json: { notifications: [], unreadCount: 0 } })
  })
  const cards = page.getByRole("region", { name: "Staff workload overview" })
  const meter = cards.getByRole("progressbar", {
    name: "Assigned hours against capacity",
  })
  const table = page.getByRole("region", { name: "Staff workload table" })
  async function load(rows: WorkloadStaff[]) {
    staff = rows
    const response = page.waitForResponse(
      (candidate) =>
        new URL(candidate.url()).pathname === "/api/workload" &&
        candidate.status() === 200,
    )
    await page.goto("/staff-workload")
    await response
    await expect(cards).toHaveAttribute("aria-busy", "false")
  }
  async function exactCards(expected: readonly [string, string, string][]) {
    await expect(cards.getByRole("article")).toHaveCount(expected.length)
    for (const [name, value, caption] of expected) {
      const card = cards.getByRole("article").filter({
        has: page.getByRole("heading", { name, exact: true }),
      })
      await expect(card.getByText(value, { exact: true })).toBeVisible()
      await expect(card.getByText(caption, { exact: true })).toBeVisible()
    }
  }
  const weighted = (total: string): [string, string, string][] => [
    ["Total Staff", total, "Staff in your department"],
    ["Available", "1", "20% of active staff"],
    ["Avg. Utilization", "62%", "32h assigned / 52h capacity"],
    ["Overloaded", "1", "20% of active staff"],
  ]
  await test.step("V062 weighted eligible population and exact card data", async () => {
    await load(cohort)
    await exactCards(weighted("7"))
    await expect(cards).toContainText("Total Staff")
    await expect(cards).toContainText("7")
    await expect(
      cards.getByText("20% of active staff", { exact: true }),
    ).toHaveCount(2)
    await expect(cards.getByText("62%", { exact: true })).toBeVisible()
    await expect(
      cards.getByText("32h assigned / 52h capacity", { exact: true }),
    ).toBeVisible()
    await expect(meter).toHaveAttribute("aria-valuenow", "32")
    await expect(meter).toHaveAttribute("aria-valuemax", "52")
  })
  await test.step("V063 empty cohort", async () => {
    await load([])
    await exactCards([
      ["Total Staff", "0", "No staff yet"],
      ["Available", "0", "No active staff"],
      ["Avg. Utilization", "—", "Record capacity to calculate"],
      ["Overloaded", "0", "Within recorded capacity"],
    ])
    await expect(cards.getByText("No staff yet", { exact: true })).toBeVisible()
    await expect(
      cards.getByText("Record capacity to calculate", { exact: true }),
    ).toBeVisible()
    await expect(cards.getByText("—", { exact: true })).toBeVisible()
    await expect(meter).toHaveAttribute("aria-valuemax", "0")
  })
  await test.step("V064 zero capacity with overload", async () => {
    await load([cohort[2]])
    await exactCards([
      ["Total Staff", "1", "Staff in your department"],
      ["Available", "0", "0% of active staff"],
      ["Avg. Utilization", "—", "4h assigned / 0h capacity"],
      ["Overloaded", "1", "100% of active staff"],
    ])
    await expect(
      cards.getByText("4h assigned / 0h capacity", { exact: true }),
    ).toBeVisible()
    await expect(cards.getByText("—", { exact: true })).toBeVisible()
    await expect(meter).toHaveAttribute("aria-valuenow", "0")
    await expect(meter).toHaveAttribute("aria-valuemax", "0")
  })
  await test.step("V065 unknown assignments and missing capacity stay out of recorded cohort", async () => {
    await load(cohort.slice(3, 5))
    await exactCards([
      ["Total Staff", "2", "Staff in your department"],
      ["Available", "0", "0% of active staff"],
      ["Avg. Utilization", "—", "Record capacity to calculate"],
      ["Overloaded", "0", "Within recorded capacity"],
    ])
    await expect(
      cards.getByText("Record capacity to calculate", { exact: true }),
    ).toBeVisible()
    await expect(table.getByText("Needs setup", { exact: true })).toHaveCount(2)
    await expect(meter).toHaveAttribute("aria-valuenow", "0")
  })
  await test.step("V066 filtering and paging preserve department-wide metrics", async () => {
    await load([
      ...cohort,
      ...Array.from({ length: 10 }, (_, i) =>
        employee(`Zed ${i + 1}`, "INACTIVE", null, undefined),
      ),
    ])
    await expect(cards.getByText("17", { exact: true })).toBeVisible()
    await exactCards(weighted("17"))
    await page.getByRole("button", { name: "Next page" }).click()
    await expect(table.getByText("Alice", { exact: true })).toHaveCount(0)
    await exactCards(weighted("17"))
    await expect(cards.getByText("62%", { exact: true })).toBeVisible()
    await page.getByRole("searchbox", { name: "Search staff" }).fill("Alice")
    await expect(table.getByText("Alice", { exact: true })).toBeVisible()
    await exactCards(weighted("17"))
    await expect(cards.getByText("17", { exact: true })).toBeVisible()
    await expect(cards.getByText("62%", { exact: true })).toBeVisible()
  })
})
