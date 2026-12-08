# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: staff-workload\pg063.spec.ts >> PG-063 T021 real cancellation, obsolete delivery and account teardown
- Location: e2e\staff-workload\pg063.spec.ts:481:1

# Error details

```
AggregateError: Independent PG-063 T021 lanes failed
```

```
Error: V159 independent details prerequisite: expect(locator).toBeVisible() failed

Locator: getByRole('dialog').filter({ has: getByRole('button', { name: 'Close workload details', exact: true }) })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog').filter({ has: getByRole('button', { name: 'Close workload details', exact: true }) }) with timeout 5000ms
  - waiting for getByRole('dialog').filter({ has: getByRole('button', { name: 'Close workload details', exact: true }) })

```

```
Error: V160 independent details prerequisite: expect(locator).toBeVisible() failed

Locator: getByRole('dialog').filter({ has: getByRole('button', { name: 'Close workload details', exact: true }) })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog').filter({ has: getByRole('button', { name: 'Close workload details', exact: true }) }) with timeout 5000ms
  - waiting for getByRole('dialog').filter({ has: getByRole('button', { name: 'Close workload details', exact: true }) })

```

# Test source

```ts
  1   | import {
  2   |   expect,
  3   |   test,
  4   |   type Locator,
  5   |   type Page,
  6   |   type Route,
  7   | } from "@playwright/test"
  8   | import { defaultPreferences } from "../../src/features/settings/api/settings-api"
  9   | import type { WorkloadStaff } from "../../src/features/workload/model/workload"
  10  | import { accountFor, regressionAppearance } from "../regression-support"
  11  | 
  12  | const week = "2026-11-09"
  13  | const department = { id: "planning", name: "Planning" }
  14  | const head = { ...accountFor("STAFF"), headOf: department }
  15  | 
  16  | function employee(
  17  |   name: string,
  18  |   status: string,
  19  |   capacity: WorkloadStaff["capacity"],
  20  |   hours: number | null | undefined,
  21  | ): WorkloadStaff {
  22  |   return {
  23  |     id: name.toLowerCase(),
  24  |     fullName: name,
  25  |     position: "Planner",
  26  |     status,
  27  |     profileSpecialties: [],
  28  |     team: null,
  29  |     capacity,
  30  |     assignments:
  31  |       hours === undefined
  32  |         ? []
  33  |         : [
  34  |             {
  35  |               id: `allocation-${name}`,
  36  |               employeeId: name.toLowerCase(),
  37  |               projectId: "planning-project",
  38  |               weeklyHours: hours,
  39  |               allocationStart: week,
  40  |               allocationEnd: null,
  41  |               project: {
  42  |                 id: "planning-project",
  43  |                 name: "Planning Project",
  44  |                 status: "IN_PROGRESS",
  45  |               },
  46  |             },
  47  |           ],
  48  |   }
  49  | }
  50  | 
  51  | const recorded = (scheduledHours: number, timeOffHours = 0) => ({
  52  |   scheduledHours,
  53  |   timeOffHours,
  54  | })
  55  | const cohort = [
  56  |   employee("Alice", "ACTIVE", recorded(40, 8), 10),
  57  |   employee("Bea", "ACTIVE", recorded(20), 18),
  58  |   employee("Cody", "ACTIVE", recorded(8, 8), 4),
  59  |   employee("Dara", "ACTIVE", null, 6),
  60  |   employee("Evan", "ACTIVE", recorded(10), null),
  61  |   employee("Flora", "ON_LEAVE", recorded(40), 100),
  62  |   employee("Gus", "INACTIVE", recorded(40), 100),
  63  | ]
  64  | 
  65  | async function keyboardFocus(page: Page, target: Locator, key = "Tab") {
  66  |   for (let index = 0; index < 100; index += 1) {
  67  |     if (await target.evaluate((element) => element === document.activeElement))
  68  |       return
  69  |     await page.keyboard.press(key)
  70  |   }
  71  |   await expect(target).toBeFocused()
  72  | }
  73  | 
  74  | function laneFailure(id: string, error: unknown) {
> 75  |   return new Error(`${id}: ${error instanceof Error ? error.message : String(error)}`, { cause: error })
      |          ^ Error: V160 independent details prerequisite: expect(locator).toBeVisible() failed
  76  | }
  77  | 
  78  | async function workloadKeyboardFixture(
  79  |   page: Page,
  80  |   onMutation?: (route: Route) => Promise<void>,
  81  | ) {
  82  |   const alice = employee("Alice", "ACTIVE", recorded(40, 8), 10)
  83  |   const bea = employee("Bea", "ACTIVE", recorded(20), undefined)
  84  |   let removed = false
  85  |   const mutationMethods: string[] = []
  86  |   await page.addInitScript(() =>
  87  |     sessionStorage.setItem("nexus.auth.token", "pg063-synthetic"),
  88  |   )
  89  |   await page.clock.setFixedTime(new Date(`${week}T08:00:00Z`))
  90  |   await page.route("**/api/**", async (route) => {
  91  |     const url = new URL(route.request().url())
  92  |     const method = route.request().method()
  93  |     if (url.pathname === "/api/auth/me")
  94  |       return route.fulfill({ json: { user: head } })
  95  |     if (url.pathname === "/api/auth/settings")
  96  |       return route.fulfill({
  97  |         json: {
  98  |           preferences: {
  99  |             ...defaultPreferences,
  100 |             appearance: regressionAppearance,
  101 |           },
  102 |           sessions: [],
  103 |         },
  104 |       })
  105 |     if (url.pathname === "/api/workload") {
  106 |       return route.fulfill({
  107 |         json: {
  108 |           department,
  109 |           week: url.searchParams.get("week"),
  110 |           staff: [
  111 |             { ...alice, assignments: removed ? [] : alice.assignments },
  112 |             bea,
  113 |           ],
  114 |           projects: [
  115 |             {
  116 |               id: "planning-project",
  117 |               name: "Planning Project",
  118 |               requestId: "request-1",
  119 |               request: null,
  120 |               status: "IN_PROGRESS",
  121 |               staff: [],
  122 |             },
  123 |           ],
  124 |         },
  125 |       })
  126 |     }
  127 |     if (url.pathname.startsWith("/api/workload/")) {
  128 |       mutationMethods.push(method)
  129 |       if (onMutation) return onMutation(route)
  130 |       if (method === "DELETE") removed = true
  131 |       return route.fulfill({ json: { saved: true } })
  132 |     }
  133 |     return route.fulfill({ json: { notifications: [], unreadCount: 0 } })
  134 |   })
  135 |   return {
  136 |     reset: () => {
  137 |       removed = false
  138 |     },
  139 |     mutationMethods,
  140 |   }
  141 | }
  142 | 
  143 | async function chooseWorkloadAction(page: Page, name: string, action: string) {
  144 |   const trigger = page.getByRole("button", {
  145 |     name: `More actions for ${name}`,
  146 |     exact: true,
  147 |   })
  148 |   await keyboardFocus(page, trigger)
  149 |   await page.keyboard.press("ArrowDown")
  150 |   const menu = page.getByRole("menu", { name: `Actions for ${name}` })
  151 |   const item = menu.getByRole("menuitem", { name: action, exact: true })
  152 |   await expect(menu).toBeVisible()
  153 |   await expect(item).toBeVisible()
  154 |   const box = await item.boundingBox()
  155 |   expect(box && box.width > 0 && box.height > 0).toBeTruthy()
  156 |   await expect(item).toBeEnabled()
  157 |   await keyboardFocus(page, item, "ArrowDown")
  158 |   await page.keyboard.press("Enter")
  159 |   return trigger
  160 | }
  161 | 
  162 | test("PG-063 T020 keyboard controls and measured responsive layout", async ({
  163 |   page,
  164 | }) => {
  165 |   test.setTimeout(240_000)
  166 |   page.setDefaultTimeout(3000)
  167 |   const fixture = await workloadKeyboardFixture(page)
  168 |   const table = page.getByRole("region", { name: "Staff workload table" })
  169 |   const failures: Error[] = []
  170 |   const widths = [390, 559, 560, 767, 768, 1440]
  171 |   for (const [index, width] of widths.entries()) {
  172 |     await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
  173 |     const layouts = [
  174 |       ["View workload", "Alice"],
  175 |       ["Edit capacity", "Edit weekly capacity"],
```