# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: staff-workload\pg063.spec.ts >> PG-063 T022 keyboard validation and draft-preserving retry
- Location: e2e\staff-workload\pg063.spec.ts:280:1

# Error details

```
AggregateError: Independent PG-063 T022 lanes failed
```

```
Error: V161: expect(locator).toBeFocused() failed

Locator: getByRole('dialog', { name: 'Edit weekly capacity' }).getByLabel('Scheduled hours', { exact: true })
Expected: focused
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeFocused" getByRole('dialog', { name: 'Edit weekly capacity' }).getByLabel('Scheduled hours', { exact: true }) with timeout 5000ms
  - waiting for getByRole('dialog', { name: 'Edit weekly capacity' }).getByLabel('Scheduled hours', { exact: true })

```

```
Error: V162: locator.evaluate: Timeout 2500ms exceeded.
Call log:
  - waiting for getByRole('dialog', { name: 'Edit weekly capacity' }).getByLabel('Scheduled hours', { exact: true })

```

```
Error: V163: locator.evaluate: Timeout 2500ms exceeded.
Call log:
  - waiting for getByRole('dialog', { name: 'Edit weekly capacity' }).getByLabel('Scheduled hours', { exact: true })

```

```
Error: V164: locator.evaluate: Timeout 2500ms exceeded.
Call log:
  - waiting for getByRole('dialog', { name: 'Assign staff', exact: true }).getByLabel('Hours per week', { exact: true })

```

```
Error: V165: expect(locator).toBeFocused() failed

Locator:  getByRole('dialog', { name: 'Assign staff', exact: true }).getByRole('combobox', { name: 'Staff', exact: true })
Expected: focused
Received: inactive
Timeout:  5000ms

Call log:
  - Expect "toBeFocused" getByRole('dialog', { name: 'Assign staff', exact: true }).getByRole('combobox', { name: 'Staff', exact: true }) with timeout 5000ms
  - waiting for getByRole('dialog', { name: 'Assign staff', exact: true }).getByRole('combobox', { name: 'Staff', exact: true })
    14 × locator resolved to <button dir="ltr" type="button" role="combobox" aria-label="Staff" data-state="closed" data-placeholder="" aria-required="true" aria-expanded="false" aria-autocomplete="none" class="flex items-center justify-between gap-2 whitespace-nowrap border [body[data-internal-controls=true]_&]:shadow-none ring-offset-background focus:outline-none focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50 [&>span]:min-w-0 [&>span]:line-clamp-1 w-full py-2 h-[34px] min-w-0 rounded-lg border-[col…>…</button>
       - unexpected value "inactive"

```

```
Error: V166: locator.evaluate: Timeout 2500ms exceeded.
Call log:
  - waiting for getByRole('dialog', { name: 'Assign staff', exact: true }).getByRole('combobox', { name: 'Project', exact: true })

```

```
Error: V167: locator.evaluate: Timeout 2500ms exceeded.
Call log:
  - waiting for getByRole('dialog', { name: 'Assign staff', exact: true }).getByRole('combobox', { name: 'Project', exact: true })

```

```
Error: V168: locator.evaluate: Timeout 2500ms exceeded.
Call log:
  - waiting for getByRole('dialog', { name: 'Edit weekly capacity' }).getByLabel('Scheduled hours', { exact: true })

```

# Page snapshot

```yaml
- generic [active] [ref=f7e1]:
  - generic [ref=f7e3]:
    - complementary "Primary navigation" [ref=f7e4]:
      - generic [ref=f7e5]:
        - generic "Converyn" [ref=f7e7]:
          - img "Converyn" [ref=f7e8]
          - button "Collapse sidebar" [expanded] [ref=f7e9] [cursor=pointer]
        - navigation "Main menu" [ref=f7e12]:
          - paragraph [ref=f7e13]: STAFF ACCESS
          - link "Switch Workspace" [ref=f7e14] [cursor=pointer]:
            - /url: /module
          - paragraph [ref=f7e21]: Project Management
          - link "Staff Workload" [ref=f7e22] [cursor=pointer]:
            - /url: /staff-workload
          - generic [ref=f7e28]:
            - button "Project Workspace" [ref=f7e29] [cursor=pointer]
            - generic [ref=f7e35]:
              - link "Project Workspace overview" [ref=f7e36] [cursor=pointer]:
                - /url: /project-workspace/overview
                - generic [ref=f7e37]: Overview
              - link "Project Workspace Management" [ref=f7e38] [cursor=pointer]:
                - /url: /project-workspace
                - generic [ref=f7e39]: Management
          - link "Project Messages" [ref=f7e40] [cursor=pointer]:
            - /url: /messages?scope=project
          - paragraph [ref=f7e45]: Shared
          - link "Calendar" [ref=f7e47] [cursor=pointer]:
            - /url: /calendar
          - link "Internal Messages" [ref=f7e51] [cursor=pointer]:
            - /url: /messages?mode=internal
    - generic [ref=f7e57]:
      - banner [ref=f7e58]:
        - navigation "Breadcrumb" [ref=f7e59]:
          - list [ref=f7e60]:
            - listitem [ref=f7e61]:
              - link "Home" [ref=f7e62] [cursor=pointer]:
                - /url: /module
            - listitem [ref=f7e67]:
              - generic [ref=f7e70]: Staff Workload
        - generic [ref=f7e71]:
          - button "Switch to dark mode" [ref=f7e72] [cursor=pointer]
          - button "Notifications" [ref=f7e75] [cursor=pointer]
          - button "Account menu" [ref=f7e79] [cursor=pointer]:
            - generic [aria-hidden] [ref=f7e80]: TP
            - generic [ref=f7e81]:
              - generic [ref=f7e82]: Test Person
              - generic [ref=f7e83]: Planning
      - main [ref=f7e86]:
        - generic [ref=f7e87]:
          - generic [ref=f7e88]:
            - heading "Staff Workload" [level=1] [ref=f7e90]
            - paragraph [ref=f7e91]: Monitor capacity, assignments, and availability for Planning.
          - button "Change workload week, starting November 9, 2026" [ref=f7e94] [cursor=pointer]
        - region "Staff workload overview" [ref=f7e98]:
          - article [ref=f7e99]:
            - generic [ref=f7e100]:
              - heading "Total Staff" [level=2] [ref=f7e108]
              - generic [ref=f7e109]:
                - paragraph [ref=f7e110]: "2"
                - paragraph [ref=f7e111]: Staff in your department
          - article [ref=f7e112]:
            - generic [ref=f7e113]:
              - heading "Available" [level=2] [ref=f7e120]
              - generic [ref=f7e121]:
                - paragraph [ref=f7e122]: "2"
                - paragraph [ref=f7e123]: 100% of active staff
          - article [ref=f7e124]:
            - generic [ref=f7e125]:
              - heading "Avg. Utilization" [level=2] [ref=f7e129]
              - generic [ref=f7e130]:
                - paragraph [ref=f7e131]: 19%
                - progressbar "Assigned hours against capacity" [ref=f7e132]
                - paragraph [ref=f7e134]: 10h assigned / 52h capacity
          - article [ref=f7e135]:
            - generic [ref=f7e136]:
              - heading "Overloaded" [level=2] [ref=f7e141]
              - generic [ref=f7e142]:
                - paragraph [ref=f7e143]: "0"
                - paragraph [ref=f7e144]: Within recorded capacity
        - paragraph [ref=f7e145]: Availability reflects weekly capacity estimates, not confirmed free time slots. View workload details for daily HR policy requirements and known scheduling conflicts.
        - region "Staff workload directory" [ref=f7e146]:
          - generic [ref=f7e147]:
            - generic [ref=f7e148]:
              - generic [ref=f7e152]: Search staff
              - searchbox "Search staff" [ref=f7e153]
            - combobox "Filter by team" [ref=f7e155]:
              - generic: All Teams
            - combobox "Filter by availability" [ref=f7e159]:
              - generic: All Availability
            - button "Assign staff 1" [ref=f7e162] [cursor=pointer]:
              - text: Assign staff
              - generic [ref=f7e163]: "1"
          - region "Staff workload table" [ref=f7e164]:
            - table [ref=f7e165]:
              - rowgroup [ref=f7e173]:
                - row [ref=f7e174]:
                  - columnheader "Staff" [ref=f7e175]
                  - columnheader "Skills" [ref=f7e176]
                  - columnheader "Assigned / Capacity" [ref=f7e177]
                  - columnheader "Utilization" [ref=f7e178]
                  - columnheader "Availability" [ref=f7e179]
                  - columnheader "Actions" [ref=f7e180]
              - rowgroup [ref=f7e181]:
                - row [ref=f7e182]:
                  - cell "Alice Planner" [ref=f7e183]:
                    - text: Alice
                    - generic [ref=f7e184]: Planner
                  - cell "—" [ref=f7e185]
                  - cell "10 / 32 hrs" [ref=f7e186]
                  - cell [ref=f7e187]:
                    - text: 31%
                    - progressbar "Alice utilization" [ref=f7e189]
                  - cell "Available Time slots unconfirmed" [ref=f7e191]:
                    - generic [ref=f7e192]: Available
                    - generic [ref=f7e193]: Time slots unconfirmed
                  - cell [ref=f7e194]:
                    - button "More actions for Alice" [ref=f7e196] [cursor=pointer]
                - row [ref=f7e201]:
                  - cell "Bea Planner" [ref=f7e202]:
                    - text: Bea
                    - generic [ref=f7e203]: Planner
                  - cell "—" [ref=f7e204]
                  - cell "0 / 20 hrs" [ref=f7e205]
                  - cell [ref=f7e206]:
                    - text: 0%
                    - progressbar "Bea utilization" [ref=f7e208]
                  - cell "Available Time slots unconfirmed" [ref=f7e209]:
                    - generic [ref=f7e210]: Available
                    - generic [ref=f7e211]: Time slots unconfirmed
                  - cell [ref=f7e212]:
                    - button "More actions for Bea" [ref=f7e214] [cursor=pointer]
          - generic [ref=f7e219]:
            - status [ref=f7e220]: Showing 1–2 of 2
            - navigation "Staff workload pages" [ref=f7e221]:
              - button "Previous page" [disabled] [ref=f7e222]: Prev
              - button "Page 1" [ref=f7e225] [cursor=pointer]: "1"
              - button "Next page" [disabled] [ref=f7e226]: Next
  - button "Open Next.js Dev Tools" [ref=f7e234] [cursor=pointer]
  - alert [ref=f7e238]
  - generic [ref=f7e239]:
    - menu "Actions for Alice":
      - menuitem "View workload"
      - menuitem "Edit capacity"
      - separator
      - menuitem "Assign to project"
      - menuitem "Reassign"
      - menuitem "Unassign"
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
      |          ^ Error: V168: locator.evaluate: Timeout 2500ms exceeded.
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