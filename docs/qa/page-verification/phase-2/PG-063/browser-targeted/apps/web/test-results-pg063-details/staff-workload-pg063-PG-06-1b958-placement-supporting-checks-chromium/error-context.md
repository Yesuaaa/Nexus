# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: staff-workload\pg063.spec.ts >> PG-063 targeted details and replacement supporting checks
- Location: e2e\staff-workload\pg063.spec.ts:65:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('button', { name: /Replacement Head/ })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('button', { name: /Replacement Head/ }) with timeout 5000ms
  - waiting for getByRole('button', { name: /Replacement Head/ })

```

```yaml
- complementary "Primary navigation":
  - img "Converyn"
  - button "Collapse sidebar" [expanded]
  - navigation "Main menu":
    - paragraph: STAFF ACCESS
    - link "Switch Workspace":
      - /url: /module
    - paragraph: Project Management
    - link "Staff Workload":
      - /url: /staff-workload
    - button "Project Workspace"
    - link "Project Workspace overview":
      - /url: /project-workspace/overview
      - text: Overview
    - link "Project Workspace Management":
      - /url: /project-workspace
      - text: Management
    - link "Project Messages":
      - /url: /messages?scope=project
    - paragraph: Shared
    - link "Calendar":
      - /url: /calendar
    - link "Internal Messages":
      - /url: /messages?mode=internal
- banner:
  - navigation "Breadcrumb":
    - list:
      - listitem:
        - link "Home":
          - /url: /module
      - listitem: Staff Workload
  - button "Switch to dark mode"
  - button "Notifications"
  - button "Account menu": Replacement Head Replacement
- main:
  - heading "Staff Workload" [level=1]
  - paragraph: Monitor capacity, assignments, and availability for Replacement.
  - button "Change workload week, starting December 7, 2026"
  - region "Staff workload overview":
    - article:
      - heading "Total Staff" [level=2]
      - paragraph: "1"
      - paragraph: Staff in your department
    - article:
      - heading "Available" [level=2]
      - paragraph: "1"
      - paragraph: 100% of active staff
    - article:
      - heading "Avg. Utilization" [level=2]
      - paragraph: 0%
      - progressbar "Assigned hours against capacity"
      - paragraph: 0h assigned / 40h capacity
    - article:
      - heading "Overloaded" [level=2]
      - paragraph: "0"
      - paragraph: Within recorded capacity
  - paragraph: Availability reflects weekly capacity estimates, not confirmed free time slots. View workload details for daily HR policy requirements and known scheduling conflicts.
  - region "Staff workload directory":
    - text: Search staff
    - searchbox "Search staff"
    - combobox "Filter by team": All Teams
    - combobox "Filter by availability": All Availability
    - button "Assign staff 0"
    - region "Staff workload table":
      - table:
        - rowgroup:
          - row "Staff Skills Assigned / Capacity Utilization Availability Actions":
            - columnheader "Staff"
            - columnheader "Skills"
            - columnheader "Assigned / Capacity"
            - columnheader "Utilization"
            - columnheader "Availability"
            - columnheader "Actions"
        - rowgroup:
          - row "Replacement Staff Planner — 0 / 40 hrs 0% 0 Available Time slots unconfirmed More actions for Replacement Staff":
            - cell "Replacement Staff Planner"
            - cell "—"
            - cell "0 / 40 hrs"
            - cell "0% 0":
              - text: 0%
              - progressbar "Replacement Staff utilization"
            - cell "Available Time slots unconfirmed"
            - cell "More actions for Replacement Staff":
              - button "More actions for Replacement Staff"
    - status: Showing 1–1 of 1
    - navigation "Staff workload pages":
      - button "Previous page" [disabled]: Prev
      - button "Page 1": "1"
      - button "Next page" [disabled]: Next
- alert
```

# Test source

```ts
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
  65  | test("PG-063 targeted details and replacement supporting checks", async ({ page }) => {
  66  |   test.setTimeout(65_000)
  67  |   let replacement = false
  68  |   await page.addInitScript(() => sessionStorage.setItem("nexus.auth.token", "pg063-synthetic"))
  69  |   await page.route("**/api/**", (route) => {
  70  |     const path = new URL(route.request().url()).pathname
  71  |     if (path === "/api/auth/me") return route.fulfill({ json: { user: replacement
  72  |       ? { ...head, id: "replacement-head", fullName: "Replacement Head", headOf: { id: "replacement", name: "Replacement" } }
  73  |       : head } })
  74  |     if (path === "/api/auth/settings") return route.fulfill({ json: {
  75  |       preferences: { ...defaultPreferences, appearance: regressionAppearance }, sessions: [],
  76  |     } })
  77  |     if (path === "/api/workload") return route.fulfill({ json: {
  78  |       department: replacement ? { id: "replacement", name: "Replacement" } : department,
  79  |       week: new URL(route.request().url()).searchParams.get("week"),
  80  |       projects: [],
  81  |       staff: [employee(replacement ? "Replacement Staff" : "Alice", "ACTIVE", recorded(40), undefined)],
  82  |     } })
  83  |     return route.fulfill({ json: { notifications: [], unreadCount: 0 } })
  84  |   })
  85  |   const opener = page.getByRole("button", { name: "More actions for Alice", exact: true })
  86  |   const details = page.getByRole("dialog").filter({ has: page.getByRole("button", { name: "Close workload details" }) })
  87  |   async function prepareDetails() {
  88  |     await opener.click()
  89  |     await page.getByRole("menuitem", { name: "View workload", exact: true }).click()
  90  |     await expect(details.getByRole("heading", { name: "Alice", exact: true })).toBeVisible()
  91  |   }
  92  |   await page.goto("/staff-workload", { timeout: 45_000 })
  93  |   await test.step("V159 independently opened details Escape and focus", async () => {
  94  |     await prepareDetails()
  95  |     await page.keyboard.press("Escape")
  96  |     await expect(details).toHaveCount(0)
  97  |     await expect(opener).toBeFocused()
  98  |   })
  99  |   await test.step("V160 replacement account remount clears open details", async () => {
  100 |     await prepareDetails()
  101 |     replacement = true
  102 |     const fresh = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/workload")
  103 |     await page.reload()
  104 |     expect((await fresh).status()).toBe(200)
  105 |     await expect(page.getByRole("region", { name: "Staff workload table" }).getByText("Replacement Staff", { exact: true })).toBeVisible()
> 106 |     await expect(page.getByRole("button", { name: /Replacement Head/ })).toBeVisible()
      |                                                                          ^ Error: expect(locator).toBeVisible() failed
  107 |     await expect(opener).toHaveCount(0)
  108 |     await expect(details).toHaveCount(0)
  109 |   })
  110 | })
  111 | 
  112 | test("PG-063 targeted capacity dialog supporting checks", async ({
  113 |   browser,
  114 |   baseURL,
  115 | }) => {
  116 |   test.setTimeout(90_000)
  117 |   const failures: Error[] = []
  118 |   for (const id of ["V163", "V168"] as const) {
  119 |     const context = await browser.newContext({
  120 |       baseURL,
  121 |       reducedMotion: "reduce",
  122 |     })
  123 |     const page = await context.newPage()
  124 |     page.setDefaultTimeout(3500)
  125 |     let release!: () => void
  126 |     const held = new Promise<void>((resolve) => {
  127 |       release = resolve
  128 |     })
  129 |     const writes: unknown[] = []
  130 |     try {
  131 |       await test.step(id, async () => {
  132 |         await workloadKeyboardFixture(page, async (route) => {
  133 |           writes.push(route.request().postDataJSON())
  134 |           if (id === "V168" && writes.length === 1) {
  135 |             await held
  136 |             return route.fulfill({
  137 |               status: 409,
  138 |               json: { error: "Synthetic capacity conflict" },
  139 |             })
  140 |           }
  141 |           return route.fulfill({ json: { saved: true } })
  142 |         })
  143 |         await page.goto("/staff-workload", { timeout: 45_000 })
  144 |         // Pointer setup opens the real dialog. Only downstream keyboard predicates are scored here.
  145 |         await page
  146 |           .getByRole("button", { name: "More actions for Alice" })
  147 |           .click()
  148 |         await page.getByRole("menuitem", { name: "Edit capacity" }).click()
  149 |         const dialog = page.getByRole("dialog", {
  150 |           name: "Edit weekly capacity",
  151 |         })
  152 |         const scheduled = dialog.locator('input[name="scheduledHours"]')
  153 |         const timeOff = dialog.locator('input[name="timeOffHours"]')
  154 |         const save = dialog.getByRole("button", { name: "Save capacity" })
  155 |         async function type(field: Locator, value: string) {
  156 |           await keyboardFocus(page, field)
  157 |           await page.keyboard.press("Control+a")
  158 |           await page.keyboard.type(value)
  159 |         }
  160 |         async function submit() {
  161 |           await keyboardFocus(page, save)
  162 |           await page.keyboard.press("Enter")
  163 |         }
  164 |         await type(scheduled, id === "V163" ? "8" : "36")
  165 |         await type(timeOff, id === "V163" ? "9" : "4")
  166 |         await submit()
  167 |         if (id !== "V168") {
  168 |           const invalid = timeOff
  169 |           await expect(invalid).toBeFocused()
  170 |           expect(
  171 |             await invalid.evaluate(
  172 |               (input: HTMLInputElement) => input.validity.rangeOverflow,
  173 |             ),
  174 |           ).toBe(true)
  175 |           await expect(dialog.locator("[data-field-error]")).toBeVisible()
  176 |           expect(writes).toEqual([])
  177 |           return
  178 |         }
  179 |         await expect.poll(() => writes.length).toBe(1)
  180 |         await expect(
  181 |           dialog.getByRole("button", { name: "Saving…" }),
  182 |         ).toBeDisabled()
  183 |         release()
  184 |         await expect(dialog.getByRole("alert")).toHaveText(
  185 |           "Synthetic capacity conflict",
  186 |         )
  187 |         await expect(scheduled).toHaveValue("36")
  188 |         await expect(timeOff).toHaveValue("4")
  189 |         await submit()
  190 |         await expect(dialog).toHaveCount(0)
  191 |         expect(writes).toEqual(
  192 |           Array(2).fill({
  193 |             employeeId: "alice",
  194 |             week,
  195 |             scheduledHours: 36,
  196 |             timeOffHours: 4,
  197 |           }),
  198 |         )
  199 |       })
  200 |       console.log(`PG-063 supporting ${id} verified`)
  201 |     } catch (error) {
  202 |       failures.push(laneFailure(id, error))
  203 |     } finally {
  204 |       release()
  205 |       await context.close()
  206 |     }
```