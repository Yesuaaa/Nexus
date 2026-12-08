# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: staff-workload\pg063.spec.ts >> PG-063 T006 shows department-wide workload metrics
- Location: e2e\staff-workload\pg063.spec.ts:59:1

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.fill: Test timeout of 30000ms exceeded.
Call log:
  - waiting for getByRole('textbox', { name: 'Search staff' })

```

# Page snapshot

```yaml
- generic [active] [ref=f4e1]:
  - generic [ref=f4e3]:
    - complementary "Primary navigation" [ref=f4e4]:
      - generic [ref=f4e5]:
        - generic "Converyn" [ref=f4e7]:
          - img "Converyn" [ref=f4e8]
          - button "Collapse sidebar" [expanded] [ref=f4e9] [cursor=pointer]
        - navigation "Main menu" [ref=f4e12]:
          - paragraph [ref=f4e13]: STAFF ACCESS
          - link "Switch Workspace" [ref=f4e14] [cursor=pointer]:
            - /url: /module
          - paragraph [ref=f4e21]: Project Management
          - link "Staff Workload" [ref=f4e22] [cursor=pointer]:
            - /url: /staff-workload
          - generic [ref=f4e28]:
            - button "Project Workspace" [ref=f4e29] [cursor=pointer]
            - generic [ref=f4e35]:
              - link "Project Workspace overview" [ref=f4e36] [cursor=pointer]:
                - /url: /project-workspace/overview
                - generic [ref=f4e37]: Overview
              - link "Project Workspace Management" [ref=f4e38] [cursor=pointer]:
                - /url: /project-workspace
                - generic [ref=f4e39]: Management
          - link "Project Messages" [ref=f4e40] [cursor=pointer]:
            - /url: /messages?scope=project
          - paragraph [ref=f4e45]: Shared
          - link "Calendar" [ref=f4e47] [cursor=pointer]:
            - /url: /calendar
          - link "Internal Messages" [ref=f4e51] [cursor=pointer]:
            - /url: /messages?mode=internal
    - generic [ref=f4e57]:
      - banner [ref=f4e58]:
        - navigation "Breadcrumb" [ref=f4e59]:
          - list [ref=f4e60]:
            - listitem [ref=f4e61]:
              - link "Home" [ref=f4e62] [cursor=pointer]:
                - /url: /module
            - listitem [ref=f4e67]:
              - generic [ref=f4e70]: Staff Workload
        - generic [ref=f4e71]:
          - button "Switch to dark mode" [ref=f4e72] [cursor=pointer]
          - button "Notifications" [ref=f4e75] [cursor=pointer]
          - button "Account menu" [ref=f4e79] [cursor=pointer]:
            - generic [aria-hidden] [ref=f4e80]: TP
            - generic [ref=f4e81]:
              - generic [ref=f4e82]: Test Person
              - generic [ref=f4e83]: Planning
      - main [ref=f4e86]:
        - generic [ref=f4e87]:
          - generic [ref=f4e88]:
            - heading "Staff Workload" [level=1] [ref=f4e90]
            - paragraph [ref=f4e91]: Monitor capacity, assignments, and availability for Planning.
          - button "Change workload week, starting November 9, 2026" [ref=f4e94] [cursor=pointer]
        - region "Staff workload overview" [ref=f4e98]:
          - article [ref=f4e99]:
            - generic [ref=f4e100]:
              - heading "Total Staff" [level=2] [ref=f4e108]
              - generic [ref=f4e109]:
                - paragraph [ref=f4e110]: "17"
                - paragraph [ref=f4e111]: Staff in your department
          - article [ref=f4e112]:
            - generic [ref=f4e113]:
              - heading "Available" [level=2] [ref=f4e120]
              - generic [ref=f4e121]:
                - paragraph [ref=f4e122]: "1"
                - paragraph [ref=f4e123]: 20% of active staff
          - article [ref=f4e124]:
            - generic [ref=f4e125]:
              - heading "Avg. Utilization" [level=2] [ref=f4e129]
              - generic [ref=f4e130]:
                - paragraph [ref=f4e131]: 62%
                - progressbar "Assigned hours against capacity" [ref=f4e132]
                - paragraph [ref=f4e134]: 32h assigned / 52h capacity
          - article [ref=f4e135]:
            - generic [ref=f4e136]:
              - heading "Overloaded" [level=2] [ref=f4e141]
              - generic [ref=f4e142]:
                - paragraph [ref=f4e143]: "1"
                - paragraph [ref=f4e144]: 20% of active staff
        - paragraph [ref=f4e145]: Availability reflects weekly capacity estimates, not confirmed free time slots. View workload details for daily HR policy requirements and known scheduling conflicts.
        - region "Staff workload directory" [ref=f4e146]:
          - generic [ref=f4e147]:
            - generic [ref=f4e148]:
              - generic [ref=f4e152]: Search staff
              - searchbox "Search staff" [ref=f4e153]
            - combobox "Filter by team" [ref=f4e155]:
              - generic: All Teams
            - combobox "Filter by availability" [ref=f4e159]:
              - generic: All Availability
            - button "Assign staff 0" [ref=f4e162] [cursor=pointer]:
              - text: Assign staff
              - generic [ref=f4e163]: "0"
          - region "Staff workload table" [ref=f4e164]:
            - table [ref=f4e165]:
              - rowgroup [ref=f4e173]:
                - row [ref=f4e174]:
                  - columnheader "Staff" [ref=f4e175]
                  - columnheader "Skills" [ref=f4e176]
                  - columnheader "Assigned / Capacity" [ref=f4e177]
                  - columnheader "Utilization" [ref=f4e178]
                  - columnheader "Availability" [ref=f4e179]
                  - columnheader "Actions" [ref=f4e180]
              - rowgroup [ref=f4e181]:
                - row [ref=f4e182]:
                  - cell "Zed 4 Planner" [ref=f4e183]:
                    - text: Zed 4
                    - generic [ref=f4e184]: Planner
                  - cell "—" [ref=f4e185]
                  - cell "0 / — hrs" [ref=f4e186]
                  - cell "—" [ref=f4e187]
                  - cell "Inactive Time slots unconfirmed" [ref=f4e188]:
                    - generic [ref=f4e189]: Inactive
                    - generic [ref=f4e190]: Time slots unconfirmed
                  - cell [ref=f4e191]:
                    - button "More actions for Zed 4" [ref=f4e193] [cursor=pointer]
                - row [ref=f4e198]:
                  - cell "Zed 5 Planner" [ref=f4e199]:
                    - text: Zed 5
                    - generic [ref=f4e200]: Planner
                  - cell "—" [ref=f4e201]
                  - cell "0 / — hrs" [ref=f4e202]
                  - cell "—" [ref=f4e203]
                  - cell "Inactive Time slots unconfirmed" [ref=f4e204]:
                    - generic [ref=f4e205]: Inactive
                    - generic [ref=f4e206]: Time slots unconfirmed
                  - cell [ref=f4e207]:
                    - button "More actions for Zed 5" [ref=f4e209] [cursor=pointer]
                - row [ref=f4e214]:
                  - cell "Zed 6 Planner" [ref=f4e215]:
                    - text: Zed 6
                    - generic [ref=f4e216]: Planner
                  - cell "—" [ref=f4e217]
                  - cell "0 / — hrs" [ref=f4e218]
                  - cell "—" [ref=f4e219]
                  - cell "Inactive Time slots unconfirmed" [ref=f4e220]:
                    - generic [ref=f4e221]: Inactive
                    - generic [ref=f4e222]: Time slots unconfirmed
                  - cell [ref=f4e223]:
                    - button "More actions for Zed 6" [ref=f4e225] [cursor=pointer]
                - row [ref=f4e230]:
                  - cell "Zed 7 Planner" [ref=f4e231]:
                    - text: Zed 7
                    - generic [ref=f4e232]: Planner
                  - cell "—" [ref=f4e233]
                  - cell "0 / — hrs" [ref=f4e234]
                  - cell "—" [ref=f4e235]
                  - cell "Inactive Time slots unconfirmed" [ref=f4e236]:
                    - generic [ref=f4e237]: Inactive
                    - generic [ref=f4e238]: Time slots unconfirmed
                  - cell [ref=f4e239]:
                    - button "More actions for Zed 7" [ref=f4e241] [cursor=pointer]
                - row [ref=f4e246]:
                  - cell "Zed 8 Planner" [ref=f4e247]:
                    - text: Zed 8
                    - generic [ref=f4e248]: Planner
                  - cell "—" [ref=f4e249]
                  - cell "0 / — hrs" [ref=f4e250]
                  - cell "—" [ref=f4e251]
                  - cell "Inactive Time slots unconfirmed" [ref=f4e252]:
                    - generic [ref=f4e253]: Inactive
                    - generic [ref=f4e254]: Time slots unconfirmed
                  - cell [ref=f4e255]:
                    - button "More actions for Zed 8" [ref=f4e257] [cursor=pointer]
                - row [ref=f4e262]:
                  - cell "Zed 9 Planner" [ref=f4e263]:
                    - text: Zed 9
                    - generic [ref=f4e264]: Planner
                  - cell "—" [ref=f4e265]
                  - cell "0 / — hrs" [ref=f4e266]
                  - cell "—" [ref=f4e267]
                  - cell "Inactive Time slots unconfirmed" [ref=f4e268]:
                    - generic [ref=f4e269]: Inactive
                    - generic [ref=f4e270]: Time slots unconfirmed
                  - cell [ref=f4e271]:
                    - button "More actions for Zed 9" [ref=f4e273] [cursor=pointer]
                - row [ref=f4e278]:
                  - cell "Zed 10 Planner" [ref=f4e279]:
                    - text: Zed 10
                    - generic [ref=f4e280]: Planner
                  - cell "—" [ref=f4e281]
                  - cell "0 / — hrs" [ref=f4e282]
                  - cell "—" [ref=f4e283]
                  - cell "Inactive Time slots unconfirmed" [ref=f4e284]:
                    - generic [ref=f4e285]: Inactive
                    - generic [ref=f4e286]: Time slots unconfirmed
                  - cell [ref=f4e287]:
                    - button "More actions for Zed 10" [ref=f4e289] [cursor=pointer]
          - generic [ref=f4e294]:
            - status [ref=f4e295]: Showing 11–17 of 17
            - navigation "Staff workload pages" [ref=f4e296]:
              - button "Previous page" [ref=f4e297] [cursor=pointer]: Prev
              - button "Page 1" [ref=f4e300] [cursor=pointer]: "1"
              - button "Page 2" [ref=f4e301] [cursor=pointer]: "2"
              - button "Next page" [disabled] [ref=f4e302]: Next
  - button "Open Next.js Dev Tools" [ref=f4e310] [cursor=pointer]
  - alert [ref=f4e314]
```

# Test source

```ts
  51  |   employee("Bea", "ACTIVE", recorded(20), 18),
  52  |   employee("Cody", "ACTIVE", recorded(8, 8), 4),
  53  |   employee("Dara", "ACTIVE", null, 6),
  54  |   employee("Evan", "ACTIVE", recorded(10), null),
  55  |   employee("Flora", "ON_LEAVE", recorded(40), 100),
  56  |   employee("Gus", "INACTIVE", recorded(40), 100),
  57  | ]
  58  | 
  59  | test("PG-063 T006 shows department-wide workload metrics", async ({ page }) => {
  60  |   let staff: WorkloadStaff[] = cohort
  61  |   await page.clock.setFixedTime(new Date(`${week}T08:00:00Z`))
  62  |   await page.addInitScript(() =>
  63  |     sessionStorage.setItem("nexus.auth.token", "pg063-synthetic"),
  64  |   )
  65  |   await page.route("**/api/**", (route) => {
  66  |     const path = new URL(route.request().url()).pathname
  67  |     if (path === "/api/auth/me") return route.fulfill({ json: { user: head } })
  68  |     if (path === "/api/auth/settings")
  69  |       return route.fulfill({
  70  |         json: {
  71  |           preferences: {
  72  |             ...defaultPreferences,
  73  |             appearance: regressionAppearance,
  74  |           },
  75  |           sessions: [],
  76  |         },
  77  |       })
  78  |     if (path === "/api/workload")
  79  |       return route.fulfill({
  80  |         json: { department, week, staff, projects: [] },
  81  |       })
  82  |     return route.fulfill({ json: { notifications: [], unreadCount: 0 } })
  83  |   })
  84  |   const cards = page.getByRole("region", { name: "Staff workload overview" })
  85  |   const meter = cards.getByRole("progressbar", {
  86  |     name: "Assigned hours against capacity",
  87  |   })
  88  |   const table = page.getByRole("region", { name: "Staff workload table" })
  89  |   async function load(rows: WorkloadStaff[]) {
  90  |     staff = rows
  91  |     const response = page.waitForResponse(
  92  |       (candidate) =>
  93  |         new URL(candidate.url()).pathname === "/api/workload" &&
  94  |         candidate.status() === 200,
  95  |     )
  96  |     await page.goto("/staff-workload")
  97  |     await response
  98  |     await expect(cards).toHaveAttribute("aria-busy", "false")
  99  |   }
  100 |   await test.step("V062 weighted eligible population and exact card data", async () => {
  101 |     await load(cohort)
  102 |     await expect(cards).toContainText("Total Staff")
  103 |     await expect(cards).toContainText("7")
  104 |     await expect(
  105 |       cards.getByText("20% of active staff", { exact: true }),
  106 |     ).toHaveCount(2)
  107 |     await expect(cards.getByText("62%", { exact: true })).toBeVisible()
  108 |     await expect(
  109 |       cards.getByText("32h assigned / 52h capacity", { exact: true }),
  110 |     ).toBeVisible()
  111 |     await expect(meter).toHaveAttribute("aria-valuenow", "32")
  112 |     await expect(meter).toHaveAttribute("aria-valuemax", "52")
  113 |   })
  114 |   await test.step("V063 empty cohort", async () => {
  115 |     await load([])
  116 |     await expect(cards.getByText("No staff yet", { exact: true })).toBeVisible()
  117 |     await expect(
  118 |       cards.getByText("Record capacity to calculate", { exact: true }),
  119 |     ).toBeVisible()
  120 |     await expect(cards.getByText("—", { exact: true })).toBeVisible()
  121 |     await expect(meter).toHaveAttribute("aria-valuemax", "0")
  122 |   })
  123 |   await test.step("V064 zero capacity with overload", async () => {
  124 |     await load([cohort[2]])
  125 |     await expect(
  126 |       cards.getByText("4h assigned / 0h capacity", { exact: true }),
  127 |     ).toBeVisible()
  128 |     await expect(cards.getByText("—", { exact: true })).toBeVisible()
  129 |     await expect(meter).toHaveAttribute("aria-valuenow", "0")
  130 |     await expect(meter).toHaveAttribute("aria-valuemax", "0")
  131 |   })
  132 |   await test.step("V065 unknown assignments and missing capacity stay out of recorded cohort", async () => {
  133 |     await load(cohort.slice(3, 5))
  134 |     await expect(
  135 |       cards.getByText("Record capacity to calculate", { exact: true }),
  136 |     ).toBeVisible()
  137 |     await expect(table.getByText("Needs setup", { exact: true })).toHaveCount(2)
  138 |     await expect(meter).toHaveAttribute("aria-valuenow", "0")
  139 |   })
  140 |   await test.step("V066 filtering and paging preserve department-wide metrics", async () => {
  141 |     await load([
  142 |       ...cohort,
  143 |       ...Array.from({ length: 10 }, (_, i) =>
  144 |         employee(`Zed ${i + 1}`, "INACTIVE", null, undefined),
  145 |       ),
  146 |     ])
  147 |     await expect(cards.getByText("17", { exact: true })).toBeVisible()
  148 |     await page.getByRole("button", { name: "Next page" }).click()
  149 |     await expect(table.getByText("Alice", { exact: true })).toHaveCount(0)
  150 |     await expect(cards.getByText("62%", { exact: true })).toBeVisible()
> 151 |     await page.getByRole("textbox", { name: "Search staff" }).fill("Alice")
      |                                                               ^ Error: locator.fill: Test timeout of 30000ms exceeded.
  152 |     await expect(table.getByText("Alice", { exact: true })).toBeVisible()
  153 |     await expect(cards.getByText("17", { exact: true })).toBeVisible()
  154 |     await expect(cards.getByText("62%", { exact: true })).toBeVisible()
  155 |   })
  156 | })
  157 | 
```