import { expect, test, type Page, type Route } from "@playwright/test"
import { restoreSession } from "./regression-support"
import type { WorkloadStaff } from "../src/features/workload/model/workload"

const path = "/module/project-management/workload"
const service = "**/api/administrative-workload?**"
const fixed = new Date("2026-11-09T12:00:00Z")
const week = "2026-11-09"
const departments = [
  { id: "alpha", name: "Alpha" },
  { id: "bravo", name: "Bravo" },
]
const staff: WorkloadStaff[] = Array.from({ length: 11 }, (_, index) => {
  const id = `staff-${index + 1}`
  const named = ["Alice", "Bea", "Cora"][index]
  const capacity =
    [
      { scheduledHours: 40, timeOffHours: 8 },
      { scheduledHours: 20, timeOffHours: 0 },
      { scheduledHours: 0, timeOffHours: 0 },
    ][index] ?? null
  return {
    id,
    fullName: named ?? `Staff ${String(index + 1).padStart(2, "0")}`,
    status: index === 9 ? "ON_LEAVE" : index === 10 ? "INACTIVE" : "ACTIVE",
    position: index === 1 ? "Specialist" : null,
    profileSpecialties: index === 1 ? ["Research"] : ["Planning"],
    department: departments[index % 2],
    team: { id: "team", name: "Synthetic team" },
    capacity,
    assignments:
      index < 2
        ? [
            {
              id: `assignment-${id}`,
              projectId: "project",
              employeeId: id,
              weeklyHours: index === 0 ? 36 : 10,
              allocationStart: null,
              allocationEnd: null,
              project: {
                id: "project",
                name: "Synthetic assigned project",
                status: "ON_HOLD",
              },
            },
          ]
        : [],
  }
})
const query = (route: Route) =>
  new URL(route.request().url()).searchParams.get("week")
const region = (page: Page) =>
  page.getByRole("region", { name: "Staff workload table" })
const row = (page: Page, name: string) =>
  region(page)
    .getByRole("row")
    .filter({ has: page.getByText(name, { exact: true }) })
function reply(route: Route, rows = staff, read = true) {
  return route.fulfill({
    json: {
      department: null,
      departments,
      week: query(route),
      staff: rows,
      projects: [],
      capabilities: {
        read,
        manageCapacity: false,
        assign: false,
        reassign: false,
        unassign: false,
        updateAvailability: false,
      },
    },
  })
}
function latch() {
  let release!: () => void
  const ready = new Promise<void>((resolve) => {
    release = resolve
  })
  return { release, ready }
}
async function open(page: Page, handler: (route: Route) => Promise<void>) {
  await restoreSession(page, "SUPERADMIN")
  await page.route(service, handler)
  await page.goto(path)
}
function select(page: Page, label: string) {
  return page.getByRole("combobox", { name: `Filter by ${label}`, exact: true })
}
async function choose(page: Page, label: string, option: string) {
  await select(page, label).click()
  await page.getByRole("option", { name: option, exact: true }).click()
}
function weekTrigger(page: Page) {
  return page.getByRole("button", { name: /^Change workload week/ })
}
async function laterWeek(page: Page) {
  await weekTrigger(page).press("Enter")
  await expect(page.getByRole("grid")).toBeVisible()
  await expect(page.locator("[data-calendar-focus=true]")).toBeFocused()
  const focused = await page
    .locator("[data-calendar-focus=true]")
    .getAttribute("data-date")
  if (!focused) throw new Error("Missing calendar day")
  const target = new Date(focused + "T00:00:00Z")
  target.setUTCDate(target.getUTCDate() + 7)
  await page.keyboard.press("ArrowDown")
  await expect(
    page.locator(`[data-date="${target.toISOString().slice(0, 10)}"]`),
  ).toBeFocused()
  await page.keyboard.press("Enter")
}
async function drawer(page: Page, name: string) {
  await row(page, name)
    .getByRole("button", { name: `More actions for ${name}` })
    .click()
  await page.getByRole("menuitem", { name: "View workload" }).click()
  return page.getByRole("dialog")
}

test("PG-044-T018 calculates full-roster KPIs and filters/paginates only the local table", async ({
  page,
}) => {
  const requested: (string | null)[] = []
  await page.clock.setFixedTime(fixed)
  await open(page, (route) => {
    requested.push(query(route))
    return reply(route)
  })
  const overview = page.getByLabel("Staff workload overview")
  await expect(overview.getByText("88%", { exact: true })).toBeVisible()
  await expect(
    overview.getByText("46h assigned / 52h capacity", { exact: true }),
  ).toBeVisible()
  await expect(overview.getByText("11", { exact: true })).toBeVisible()
  await expect(
    overview.getByText("11% of active staff", { exact: true }),
  ).toHaveCount(2)
  await expect(
    overview.getByText("Staff in your department", { exact: true }),
  ).toBeVisible()
  await expect(region(page).locator("tbody tr")).toHaveCount(10)
  expect(requested.length).toBeGreaterThan(0)
  expect([...new Set(requested)]).toEqual([week])
  const initialRequests = requested.length
  await expect(
    region(page).locator("tbody tr td:first-child > span"),
  ).toHaveText(staff.slice(0, 10).map(({ fullName }) => fullName))
  await page.getByRole("button", { name: "Next page" }).click()
  await expect(row(page, "Staff 11")).toBeVisible()
  await expect(region(page).locator("tbody tr")).toHaveCount(1)
  await page.getByRole("button", { name: "Previous page" }).click()
  await expect(row(page, "Alice")).toBeVisible()
  const details = await drawer(page, "Alice")
  await expect(
    details.getByRole("heading", { name: "Alice", exact: true }),
  ).toBeVisible()
  await details.getByRole("button", { name: "Close workload details" }).click()
  await expect(details).toHaveCount(0)
  await page.getByRole("button", { name: "Next page" }).click()
  await expect(row(page, "Staff 11")).toBeVisible()
  await choose(page, "department", "Bravo")
  await expect(
    page.getByText("Showing 1–5 of 5", { exact: true }),
  ).toBeVisible()
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await choose(page, "employee", "Bea")
  await choose(page, "team", "Synthetic team")
  await choose(page, "availability", "Available")
  const search = page.getByRole("searchbox", { name: "Search staff" })
  for (const input of ["  bEA ", "SPECIALIST", " Research "]) {
    await search.fill(input)
    await expect(row(page, "Bea")).toBeVisible()
    await expect(row(page, "Alice")).toHaveCount(0)
  }
  await choose(page, "department", "Alpha")
  await expect(select(page, "employee")).toHaveText("All employees")
  await expect(
    region(page).getByText("No staff match these filters."),
  ).toBeVisible()
  await expect(overview.getByText("88%", { exact: true })).toBeVisible()
  expect(requested).toHaveLength(initialRequests)
})

test("PG-044-T019 week normalization, pending, retry, and auth recovery", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-11-08T16:15:00Z"))
  const hold = latch()
  const nextHold = latch()
  const nextStarted = latch()
  let nextReleased = false
  let mode: "initial" | "recover" | "denied" | "no-read" = "initial"
  const requests: (string | null)[] = []
  await open(page, async (route) => {
    requests.push(query(route))
    if (mode === "initial") {
      await hold.ready
      return route.fulfill({
        status: 500,
        json: { error: "Synthetic workload error" },
      })
    }
    if (mode === "denied")
      return route.fulfill({
        status: 403,
        json: { error: "Synthetic access revoked" },
      })
    if (query(route) === "2026-11-16" && !nextReleased) {
      nextStarted.release()
      await nextHold.ready
    }
    return reply(
      route,
      query(route) === week ? staff : [{ ...staff[1], fullName: "Next week" }],
      mode !== "no-read",
    )
  })
  try {
    await expect(region(page).getByRole("table")).toHaveAttribute(
      "aria-busy",
      "true",
    )
    await expect(row(page, "Alice")).toHaveCount(0)
    hold.release()
    await expect(
      page.getByText("Synthetic workload error", { exact: true }),
    ).toBeVisible()
    mode = "recover"
    await page.getByRole("button", { name: /retry|try again/i }).click()
    await expect(row(page, "Alice")).toBeVisible()
    expect(requests.length).toBeGreaterThanOrEqual(2)
    expect([...new Set(requests)]).toEqual([week])
    await laterWeek(page)
    await nextStarted.ready
    await expect(region(page).getByRole("table")).toHaveAttribute(
      "aria-busy",
      "true",
    )
    await expect(row(page, "Alice")).toHaveCount(0)
    nextReleased = true
    nextHold.release()
    await expect(row(page, "Next week")).toBeVisible()
    await expect(row(page, "Alice")).toHaveCount(0)
    expect(requests.at(-1)).toBe("2026-11-16")
    await expect(
      page
        .getByLabel("Staff workload overview")
        .getByText("50%", { exact: true }),
    ).toBeVisible()
    await drawer(page, "Next week")
    mode = "denied"
    await page.evaluate(() =>
      window.dispatchEvent(new Event("nexus:data-changed")),
    )
    await expect(
      page.getByText("Synthetic access revoked", { exact: true }),
    ).toBeVisible()
    await expect(page.getByRole("dialog")).toHaveCount(0)
    await expect(row(page, "Next week")).toHaveCount(0)
    mode = "no-read"
    await page.getByRole("button", { name: /retry|try again/i }).click()
    await expect(
      region(page).getByText(
        "No staff with active logins in the organization.",
      ),
    ).toBeVisible()
    await expect(row(page, "Next week")).toHaveCount(0)
  } finally {
    hold.release()
    nextHold.release()
  }
})

test("PG-044-T020 observes actual abort and positive obsolete body delivery separately", async ({
  page,
}) => {
  await page.clock.setFixedTime(fixed)
  await page.addInitScript(() => {
    const realFetch = window.fetch.bind(window)
    let held = false
    window.fetch = async (input, init) => {
      const old = String(input).includes(
        "/api/administrative-workload?week=2026-11-09",
      )
      const mode = sessionStorage.getItem("pg044-workload-mode")
      if (old && mode === "deliver" && !held) {
        held = true
        const response = await realFetch(input, { ...init, signal: null })
        const data = await response.clone().json()
        document.documentElement.dataset.workloadDelivered =
          data.staff[0].fullName
        return response
      }
      try {
        return await realFetch(input, init)
      } catch (error) {
        if (
          init?.signal?.aborted &&
          error instanceof DOMException &&
          error.name === "AbortError" &&
          String(input).includes("/api/administrative-workload?")
        ) {
          document.documentElement.dataset.workloadAbort = String(input)
        }
        throw error
      }
    }
  })
  const started = latch()
  const release = latch()
  let hold = true
  await open(page, async (route) => {
    if (query(route) === week && hold) {
      started.release()
      await release.ready
      return reply(route, [{ ...staff[0], fullName: "Obsolete row" }])
    }
    return reply(route, [{ ...staff[1], fullName: "Current row" }])
  })
  try {
    await started.ready
    await laterWeek(page)
    await expect(row(page, "Current row")).toBeVisible()
    await expect(page.locator("html")).toHaveAttribute(
      "data-workload-abort",
      /week=2026-11-09/,
    )
  } finally {
    release.release()
  }
  hold = false
  const delivered = latch()
  const oldStarted = latch()
  await page.unroute(service)
  await page.route(service, async (route) => {
    if (query(route) === week) {
      oldStarted.release()
      await delivered.ready
      return reply(route, [{ ...staff[0], fullName: "Obsolete row" }])
    }
    return reply(route, [{ ...staff[1], fullName: "Current row" }])
  })
  await page.evaluate(() =>
    sessionStorage.setItem("pg044-workload-mode", "deliver"),
  )
  await page.reload()
  try {
    await oldStarted.ready
    await laterWeek(page)
    const details = await drawer(page, "Current row")
    delivered.release()
    await expect(page.locator("html")).toHaveAttribute(
      "data-workload-delivered",
      "Obsolete row",
    )
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    )
    await expect(
      page.locator("tbody tr").filter({ hasText: "Obsolete row" }),
    ).toHaveCount(0)
    await expect(
      page.locator("tbody tr").filter({ hasText: "Current row" }),
    ).toHaveCount(1)
    await expect(
      details.getByRole("heading", { name: "Current row" }),
    ).toBeVisible()
    await expect(
      page
        .getByLabel("Staff workload overview")
        .getByText("50%", { exact: true }),
    ).toBeVisible()
    await details
      .getByRole("button", { name: "Close workload details" })
      .click()
  } finally {
    delivered.release()
  }
  await expect(page.getByRole("dialog")).toHaveCount(0)
  expect((await page.request.get("/module/service-operations")).status()).toBe(
    200,
  )
  const navigation = latch()
  const unmount = latch()
  await page.unroute(service)
  await page.route(service, async (route) => {
    navigation.release()
    await unmount.ready
    return reply(route)
  })
  try {
    await page.evaluate(() =>
      window.dispatchEvent(new Event("nexus:data-changed")),
    )
    await navigation.ready
    await page
      .getByRole("link", { name: "Service Operations", exact: true })
      .click()
    await expect(page).toHaveURL(/\/module\/service-operations$/)
    await expect(page.locator("html")).toHaveAttribute(
      "data-workload-abort",
      /week=2026-11-16/,
    )
    await expect(
      page.getByRole("heading", { name: "Staff Workload" }),
    ).toHaveCount(0)
  } finally {
    unmount.release()
  }
})

const widths = [
  390, 399, 400, 401, 449, 450, 451, 559, 560, 561, 639, 640, 641, 766, 767,
  768, 769, 1049, 1050, 1051, 1440,
]

test("PG-044-T021 all keyboard actions at every required responsive width", async ({
  page,
}) => {
  test.setTimeout(480000)
  await page.clock.setFixedTime(fixed)
  await open(page, (route) => reply(route))
  const failures: string[] = []
  for (const width of widths) {
    let checkpoint = "setup"
    try {
      await test.step(`${width}px all actions`, async () => {
        await page.setViewportSize({ width, height: 900 })
        await page.reload()
        await expect(row(page, "Alice")).toBeVisible()
        const keyboard = page.keyboard
        const tabTo = async (target: ReturnType<Page["getByRole"]>) => {
          for (let index = 0; index < 45; index++) {
            if (
              await target.evaluate(
                (element) => element === document.activeElement,
              )
            )
              return
            await keyboard.press("Tab")
          }
          await expect(target).toBeFocused()
        }
        checkpoint = "week activation and focus"
        await tabTo(weekTrigger(page))
        await laterWeek(page)
        await expect(weekTrigger(page)).toHaveAccessibleName(/November 16/)
        await expect(weekTrigger(page)).toBeFocused()
        await keyboard.press("Enter")
        await expect(page.getByRole("grid")).toBeVisible()
        await keyboard.press("Escape")
        await expect(weekTrigger(page)).toBeFocused()
        checkpoint = "search input"
        const search = page.getByRole("searchbox", { name: "Search staff" })
        await tabTo(search)
        await keyboard.type("Alice")
        await expect(row(page, "Alice")).toBeVisible()
        await expect(row(page, "Bea")).toHaveCount(0)
        await keyboard.press("ControlOrMeta+a")
        await keyboard.press("Backspace")
        for (const [label, choice] of [
          ["department", "Alpha"],
          ["employee", "Alice"],
          ["team", "Synthetic team"],
          ["availability", "Available"],
        ]) {
          checkpoint = `keyboard filter ${label}`
          const control = select(page, label)
          await tabTo(control)
          await keyboard.press("Space")
          await expect(
            page.getByRole("option", { name: choice, exact: true }),
          ).toBeVisible()
          await keyboard.press("Home")
          await expect(page.getByRole("option").first()).toBeFocused()
          await keyboard.press("ArrowDown")
          const option = page.getByRole("option", { name: choice, exact: true })
          await expect(option).toBeFocused()
          await keyboard.press("Enter")
          await expect(control).toHaveText(choice)
        }
        checkpoint = "reset filters"
        // Reset filters through the same keyboard mechanism before pagination.
        for (const label of ["department", "team", "availability"]) {
          const control = select(page, label)
          await tabTo(control)
          await keyboard.press("Space")
          const first = page.getByRole("option").first()
          await expect(first).toBeVisible()
          await keyboard.press("Home")
          await expect(first).toBeFocused()
          await keyboard.press("Enter")
        }
        checkpoint = "table focus and horizontal scrolling"
        await tabTo(region(page))
        const scrollable = await region(page).evaluate(
          (element) => element.scrollWidth > element.clientWidth,
        )
        if (scrollable) {
          await keyboard.press("ArrowRight")
          await expect
            .poll(() => region(page).evaluate((element) => element.scrollLeft))
            .toBeGreaterThan(0)
        }
        checkpoint = "next and previous pagination"
        const next = page.getByRole("button", { name: "Next page" })
        await tabTo(next)
        await keyboard.press("Enter")
        await expect(row(page, "Staff 11")).toBeVisible()
        const previous = page.getByRole("button", { name: "Previous page" })
        await tabTo(previous)
        await keyboard.press("Enter")
        checkpoint = "showing action column by keyboard"
        await expect(row(page, "Alice")).toBeVisible()
        await tabTo(region(page))
        const remaining = () =>
          region(page).evaluate(
            (element) =>
              element.scrollWidth - element.clientWidth - element.scrollLeft,
          )
        if ((await remaining()) > 1) {
          for (let move = 0; move < 25 && (await remaining()) > 1; move++) {
            await keyboard.press("ArrowRight")
          }
          await expect.poll(remaining).toBeLessThanOrEqual(1)
        }
        checkpoint = "row action and drawer dismissal"
        const more = row(page, "Alice").getByRole("button", {
          name: "More actions for Alice",
        })
        await tabTo(more)
        await expect(more).toBeFocused()
        await keyboard.press("ArrowDown")
        await expect(
          page.getByRole("menu", { name: "Actions for Alice" }),
        ).toBeVisible()
        await keyboard.press("Home")
        const action = page.getByRole("menuitem", { name: "View workload" })
        await expect(action).toBeFocused()
        await keyboard.press("Enter")
        await expect(page.getByRole("dialog")).toBeVisible()
        await keyboard.press("Escape")
        await expect(page.getByRole("dialog")).toHaveCount(0)
        checkpoint = "focus restoration and toolbar after dismissal"
        await expect(more).toBeFocused()
        await tabTo(search)
        await keyboard.type("Alice")
        await expect(row(page, "Alice")).toBeVisible()
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true)
      })
      console.log(`PG044 keyboard ${width}px all approved actions completed`)
    } catch (error) {
      failures.push(`${width} ${checkpoint}: ${String(error)}`)
      console.log(
        `PG044 keyboard ${width}px FAILED at ${checkpoint}: ${String(error)}`,
      )
      if (checkpoint !== "row action and drawer dismissal") continue
      const observations = await page.evaluate(() => ({
        active: document.activeElement?.getAttribute("aria-label"),
        expanded: document
          .querySelector('[aria-label="More actions for Alice"]')
          ?.getAttribute("aria-expanded"),
        menus: [...document.querySelectorAll<HTMLElement>('[role="menu"]')].map(
          (menu) => ({
            label: menu.getAttribute("aria-label"),
            visibility: getComputedStyle(menu).visibility,
            text: menu.textContent,
            hidden: menu.hidden,
          }),
        ),
      }))
      console.log(
        `PG044 keyboard ${width}px menu observation ${JSON.stringify(observations)}`,
      )
      try {
        await test.step(`${width}px supplemental pointer entry, keyboard dismissal and restoration`, async () => {
          await page.keyboard.press("Escape")
          const details = await drawer(page, "Alice")
          await expect(
            details.getByRole("heading", { name: "Alice", exact: true }),
          ).toBeVisible()
          await page.keyboard.press("Escape")
          await expect(details).toHaveCount(0)
          const more = row(page, "Alice").getByRole("button", {
            name: "More actions for Alice",
          })
          await expect(more).toBeFocused()
          const search = page.getByRole("searchbox", { name: "Search staff" })
          for (let move = 0; move < 45; move++) {
            if (
              await search.evaluate(
                (element) => element === document.activeElement,
              )
            )
              break
            await page.keyboard.press("Tab")
          }
          await expect(search).toBeFocused()
          await page.keyboard.type("Alice")
          await expect(row(page, "Alice")).toBeVisible()
          expect(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          ).toBe(true)
        })
        console.log(
          `PG044 keyboard ${width}px supplemental dismissal, restore, toolbar and overflow verified; keyboard menu failed`,
        )
      } catch (supplementalError) {
        failures.push(`${width} supplemental: ${String(supplementalError)}`)
        console.log(
          `PG044 keyboard ${width}px supplemental checks failed: ${String(supplementalError)}`,
        )
      }
    }
  }
  expect(failures).toEqual([])
})

test("PG-044-T022 distinguishes empty and inert workload states", async ({
  page,
}) => {
  await page.clock.setFixedTime(fixed)
  let state: WorkloadStaff[] = []
  await open(page, (route) => reply(route, state))
  await expect(
    region(page).getByText("No staff with active logins in the organization."),
  ).toBeVisible()
  await expect(
    page.getByLabel("Staff workload overview").getByText("No staff yet"),
  ).toBeVisible()
  const literal = "<pg044-marker>Synthetic literal</pg044-marker>"
  state = [
    {
      ...staff[0],
      fullName: literal,
      profileSpecialties: [literal],
      department: { id: "alpha", name: literal },
      capacity: { scheduledHours: 8, timeOffHours: 8 },
      assignments: [],
    },
  ]
  await page.reload()
  await expect(
    row(page, literal).getByText("Unavailable", { exact: true }),
  ).toBeVisible()
  await expect(
    row(page, literal).getByText("0 / 0 hrs", { exact: true }),
  ).toBeVisible()
  await expect(page.locator("pg044-marker")).toHaveCount(0)
  const dialog = await drawer(page, literal)
  await expect(dialog.getByRole("heading", { name: literal })).toBeVisible()
  await expect(
    dialog.getByRole("button", { name: /assign|edit|save/i }),
  ).toHaveCount(0)
  await dialog.getByRole("button", { name: "Close workload details" }).click()
  await page.getByRole("searchbox", { name: "Search staff" }).fill("no match")
  await expect(
    region(page).getByText("No staff match these filters."),
  ).toBeVisible()
  state = [
    {
      ...staff[0],
      capacity: { scheduledHours: 8, timeOffHours: 0 },
      assignments: staff[0].assignments.map((assignment) => ({
        ...assignment,
        weeklyHours: null,
        project: { ...assignment.project, name: literal },
      })),
    },
  ]
  await page.reload()
  await expect(
    row(page, "Alice").getByText("Needs setup", { exact: true }),
  ).toBeVisible()
  await expect(
    row(page, "Alice").getByText("Unrecorded / 8 hrs", { exact: true }),
  ).toBeVisible()
  const unknown = await drawer(page, "Alice")
  await expect(unknown.getByText(literal, { exact: true })).toBeVisible()
  await expect(
    unknown.getByText("Hours need recording", { exact: true }),
  ).toBeVisible()
  await expect(page.locator("pg044-marker")).toHaveCount(0)
  await unknown.getByRole("button", { name: "Close workload details" }).click()
  const longName =
    "Synthetic " + "long employee department project name ".repeat(7).trim()
  state = [
    {
      ...staff[0],
      fullName: longName,
      department: { id: "alpha", name: longName },
      assignments: staff[0].assignments.map((assignment) => ({
        ...assignment,
        project: { ...assignment.project, name: longName },
      })),
    },
  ]
  await page.reload()
  for (const width of widths) {
    await test.step(`supporting long-text layout ${width}px`, async () => {
      await page.setViewportSize({ width, height: 900 })
      const record = row(page, longName)
      await expect(record.getByText(longName, { exact: true })).toBeVisible()
      await expect(
        record.getByText("Overloaded", { exact: true }),
      ).toBeVisible()
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true)
      console.log(`PG044 long text ${width}px verified`)
    })
  }
})
