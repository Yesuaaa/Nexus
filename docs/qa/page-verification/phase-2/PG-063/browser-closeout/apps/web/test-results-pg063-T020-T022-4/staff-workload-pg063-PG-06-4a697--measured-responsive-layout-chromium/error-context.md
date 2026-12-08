# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: staff-workload\pg063.spec.ts >> PG-063 T020 keyboard controls and measured responsive layout
- Location: e2e\staff-workload\pg063.spec.ts:170:1

# Error details

```
AggregateError: Independent PG-063 T020 lanes failed
```

```
Error: V134 390 Edit capacity: expect(locator).toBeVisible() failed

Locator: getByRole('dialog', { name: 'Edit weekly capacity', exact: true })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog', { name: 'Edit weekly capacity', exact: true }) with timeout 5000ms
  - waiting for getByRole('dialog', { name: 'Edit weekly capacity', exact: true })

```

```
Error: V135 390 Assign to project: expect(locator).toBeVisible() failed

Locator: getByRole('dialog', { name: 'Assign staff', exact: true })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog', { name: 'Assign staff', exact: true }) with timeout 5000ms
  - waiting for getByRole('dialog', { name: 'Assign staff', exact: true })

```

```
Error: V136 390 Unassign: expect(locator).toBeVisible() failed

Locator: getByRole('dialog', { name: 'Unassign staff?', exact: true })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog', { name: 'Unassign staff?', exact: true }) with timeout 5000ms
  - waiting for getByRole('dialog', { name: 'Unassign staff?', exact: true })

```

```
Error: V137 559 View workload: expect(locator).toBeVisible() failed

Locator: getByRole('dialog').filter({ has: getByRole('button', { name: 'Close workload details', exact: true }) })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog').filter({ has: getByRole('button', { name: 'Close workload details', exact: true }) }) with timeout 5000ms
  - waiting for getByRole('dialog').filter({ has: getByRole('button', { name: 'Close workload details', exact: true }) })

```

```
Error: V138 559 Edit capacity: expect(locator).toBeVisible() failed

Locator: getByRole('dialog', { name: 'Edit weekly capacity', exact: true })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog', { name: 'Edit weekly capacity', exact: true }) with timeout 5000ms
  - waiting for getByRole('dialog', { name: 'Edit weekly capacity', exact: true })

```

```
Error: V139 559 Assign to project: expect(locator).toBeVisible() failed

Locator: getByRole('dialog', { name: 'Assign staff', exact: true })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog', { name: 'Assign staff', exact: true }) with timeout 5000ms
  - waiting for getByRole('dialog', { name: 'Assign staff', exact: true })

```

```
Error: V140 559 Unassign: expect(locator).toBeVisible() failed

Locator: getByRole('dialog', { name: 'Unassign staff?', exact: true })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog', { name: 'Unassign staff?', exact: true }) with timeout 5000ms
  - waiting for getByRole('dialog', { name: 'Unassign staff?', exact: true })

```

```
Error: V141 560 View workload: expect(locator).toBeVisible() failed

Locator: getByRole('dialog').filter({ has: getByRole('button', { name: 'Close workload details', exact: true }) })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog').filter({ has: getByRole('button', { name: 'Close workload details', exact: true }) }) with timeout 5000ms
  - waiting for getByRole('dialog').filter({ has: getByRole('button', { name: 'Close workload details', exact: true }) })

```

```
Error: V142 560 Edit capacity: expect(locator).toBeVisible() failed

Locator: getByRole('dialog', { name: 'Edit weekly capacity', exact: true })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog', { name: 'Edit weekly capacity', exact: true }) with timeout 5000ms
  - waiting for getByRole('dialog', { name: 'Edit weekly capacity', exact: true })

```

```
Error: V143 560 Assign to project: expect(locator).toBeVisible() failed

Locator: getByRole('dialog', { name: 'Assign staff', exact: true })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog', { name: 'Assign staff', exact: true }) with timeout 5000ms
  - waiting for getByRole('dialog', { name: 'Assign staff', exact: true })

```

```
Error: V144 560 Unassign: expect(locator).toBeVisible() failed

Locator: getByRole('dialog', { name: 'Unassign staff?', exact: true })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog', { name: 'Unassign staff?', exact: true }) with timeout 5000ms
  - waiting for getByRole('dialog', { name: 'Unassign staff?', exact: true })

```

```
Error: V145 767 View workload: expect(locator).toBeVisible() failed

Locator: getByRole('dialog').filter({ has: getByRole('button', { name: 'Close workload details', exact: true }) })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog').filter({ has: getByRole('button', { name: 'Close workload details', exact: true }) }) with timeout 5000ms
  - waiting for getByRole('dialog').filter({ has: getByRole('button', { name: 'Close workload details', exact: true }) })

```

```
Error: V146 767 Edit capacity: expect(locator).toBeVisible() failed

Locator: getByRole('dialog', { name: 'Edit weekly capacity', exact: true })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog', { name: 'Edit weekly capacity', exact: true }) with timeout 5000ms
  - waiting for getByRole('dialog', { name: 'Edit weekly capacity', exact: true })

```

```
Error: V147 767 Assign to project: expect(locator).toBeVisible() failed

Locator: getByRole('dialog', { name: 'Assign staff', exact: true })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog', { name: 'Assign staff', exact: true }) with timeout 5000ms
  - waiting for getByRole('dialog', { name: 'Assign staff', exact: true })

```

```
Error: V148 767 Unassign: expect(locator).toBeVisible() failed

Locator: getByRole('dialog', { name: 'Unassign staff?', exact: true })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog', { name: 'Unassign staff?', exact: true }) with timeout 5000ms
  - waiting for getByRole('dialog', { name: 'Unassign staff?', exact: true })

```

```
Error: V149 768 View workload: expect(locator).toBeVisible() failed

Locator: getByRole('dialog').filter({ has: getByRole('button', { name: 'Close workload details', exact: true }) })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog').filter({ has: getByRole('button', { name: 'Close workload details', exact: true }) }) with timeout 5000ms
  - waiting for getByRole('dialog').filter({ has: getByRole('button', { name: 'Close workload details', exact: true }) })

```

```
Error: V150 768 Edit capacity: expect(locator).toBeVisible() failed

Locator: getByRole('dialog', { name: 'Edit weekly capacity', exact: true })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog', { name: 'Edit weekly capacity', exact: true }) with timeout 5000ms
  - waiting for getByRole('dialog', { name: 'Edit weekly capacity', exact: true })

```

```
Error: V151 768 Assign to project: expect(locator).toBeVisible() failed

Locator: getByRole('dialog', { name: 'Assign staff', exact: true })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog', { name: 'Assign staff', exact: true }) with timeout 5000ms
  - waiting for getByRole('dialog', { name: 'Assign staff', exact: true })

```

```
Error: V152 768 Unassign: expect(locator).toBeVisible() failed

Locator: getByRole('dialog', { name: 'Unassign staff?', exact: true })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog', { name: 'Unassign staff?', exact: true }) with timeout 5000ms
  - waiting for getByRole('dialog', { name: 'Unassign staff?', exact: true })

```

```
Error: V153 1440 View workload: expect(locator).toBeVisible() failed

Locator: getByRole('dialog').filter({ has: getByRole('button', { name: 'Close workload details', exact: true }) })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog').filter({ has: getByRole('button', { name: 'Close workload details', exact: true }) }) with timeout 5000ms
  - waiting for getByRole('dialog').filter({ has: getByRole('button', { name: 'Close workload details', exact: true }) })

```

```
Error: V154 1440 Edit capacity: expect(locator).toBeVisible() failed

Locator: getByRole('dialog', { name: 'Edit weekly capacity', exact: true })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog', { name: 'Edit weekly capacity', exact: true }) with timeout 5000ms
  - waiting for getByRole('dialog', { name: 'Edit weekly capacity', exact: true })

```

```
Error: V155 1440 Assign to project: expect(locator).toBeVisible() failed

Locator: getByRole('dialog', { name: 'Assign staff', exact: true })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog', { name: 'Assign staff', exact: true }) with timeout 5000ms
  - waiting for getByRole('dialog', { name: 'Assign staff', exact: true })

```

```
Error: V156 1440 Unassign: expect(locator).toBeVisible() failed

Locator: getByRole('dialog', { name: 'Unassign staff?', exact: true })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog', { name: 'Unassign staff?', exact: true }) with timeout 5000ms
  - waiting for getByRole('dialog', { name: 'Unassign staff?', exact: true })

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
> 75  |   return new Error(
      |          ^ Error: V156 1440 Unassign: expect(locator).toBeVisible() failed
  76  |     `${id}: ${error instanceof Error ? error.message : String(error)}`,
  77  |     { cause: error },
  78  |   )
  79  | }
  80  | 
  81  | async function workloadKeyboardFixture(
  82  |   page: Page,
  83  |   onMutation?: (route: Route) => Promise<void>,
  84  | ) {
  85  |   const alice = employee("Alice", "ACTIVE", recorded(40, 8), 10)
  86  |   const bea = employee("Bea", "ACTIVE", recorded(20), undefined)
  87  |   let removed = false
  88  |   const mutationMethods: string[] = []
  89  |   await page.addInitScript(() =>
  90  |     sessionStorage.setItem("nexus.auth.token", "pg063-synthetic"),
  91  |   )
  92  |   await page.clock.setFixedTime(new Date(`${week}T08:00:00Z`))
  93  |   await page.route("**/api/**", async (route) => {
  94  |     const url = new URL(route.request().url())
  95  |     const method = route.request().method()
  96  |     if (url.pathname === "/api/auth/me")
  97  |       return route.fulfill({ json: { user: head } })
  98  |     if (url.pathname === "/api/auth/settings")
  99  |       return route.fulfill({
  100 |         json: {
  101 |           preferences: {
  102 |             ...defaultPreferences,
  103 |             appearance: regressionAppearance,
  104 |           },
  105 |           sessions: [],
  106 |         },
  107 |       })
  108 |     if (url.pathname === "/api/workload") {
  109 |       return route.fulfill({
  110 |         json: {
  111 |           department,
  112 |           week: url.searchParams.get("week"),
  113 |           staff: [
  114 |             { ...alice, assignments: removed ? [] : alice.assignments },
  115 |             bea,
  116 |           ],
  117 |           projects: [
  118 |             {
  119 |               id: "planning-project",
  120 |               name: "Planning Project",
  121 |               requestId: "request-1",
  122 |               request: null,
  123 |               status: "IN_PROGRESS",
  124 |               staff: [],
  125 |             },
  126 |           ],
  127 |         },
  128 |       })
  129 |     }
  130 |     if (url.pathname.startsWith("/api/workload/")) {
  131 |       mutationMethods.push(method)
  132 |       if (onMutation) return onMutation(route)
  133 |       if (method === "DELETE") removed = true
  134 |       return route.fulfill({ json: { saved: true } })
  135 |     }
  136 |     return route.fulfill({ json: { notifications: [], unreadCount: 0 } })
  137 |   })
  138 |   return {
  139 |     reset: () => {
  140 |       removed = false
  141 |     },
  142 |     mutationMethods,
  143 |   }
  144 | }
  145 | 
  146 | async function chooseWorkloadAction(
  147 |   page: Page,
  148 |   name: string,
  149 |   action: string,
  150 |   activation = "Enter",
  151 | ) {
  152 |   const trigger = page.getByRole("button", {
  153 |     name: `More actions for ${name}`,
  154 |     exact: true,
  155 |   })
  156 |   await keyboardFocus(page, trigger)
  157 |   await page.keyboard.press("ArrowDown")
  158 |   const menu = page.getByRole("menu", { name: `Actions for ${name}` })
  159 |   const item = menu.getByRole("menuitem", { name: action, exact: true })
  160 |   await expect(menu).toBeVisible()
  161 |   await expect(item).toBeVisible()
  162 |   const box = await item.boundingBox()
  163 |   expect(box && box.width > 0 && box.height > 0).toBeTruthy()
  164 |   await expect(item).toBeEnabled()
  165 |   await keyboardFocus(page, item, "ArrowDown")
  166 |   await page.keyboard.press(activation)
  167 |   return trigger
  168 | }
  169 | 
  170 | test("PG-063 T020 keyboard controls and measured responsive layout", async ({
  171 |   context,
  172 | }) => {
  173 |   test.setTimeout(240_000)
  174 |   const failures: Error[] = []
  175 |   const widths = [390, 559, 560, 767, 768, 1440]
```