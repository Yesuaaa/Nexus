# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: staff-workload\pg063.spec.ts >> PG-063 T020 keyboard controls and measured responsive layout
- Location: e2e\staff-workload\pg063.spec.ts:113:1

# Error details

```
AggregateError: Independent PG-063 T020 lanes failed
```

```
Error: V133 390 View workload
```

```
Error: V134 390 Edit capacity
```

```
Error: V135 390 Assign to project
```

```
Error: V136 390 Unassign
```

```
Error: V137 559 View workload
```

```
Error: V138 559 Edit capacity
```

```
Error: V139 559 Assign to project
```

```
Error: V140 559 Unassign
```

```
Error: V141 560 View workload
```

```
Error: V142 560 Edit capacity
```

```
Error: V143 560 Assign to project
```

```
Error: V144 560 Unassign
```

```
Error: V145 767 View workload
```

```
Error: V146 767 Edit capacity
```

```
Error: V147 767 Assign to project
```

```
Error: V148 767 Unassign
```

```
Error: V149 768 View workload
```

```
Error: V150 768 Edit capacity
```

```
Error: V151 768 Assign to project
```

```
Error: V152 768 Unassign
```

```
Error: V153 1440 View workload
```

```
Error: V154 1440 Edit capacity
```

```
Error: V155 1440 Assign to project
```

```
Error: V156 1440 Unassign
```

# Page snapshot

```yaml
- generic [active] [ref=f20e1]:
  - generic [ref=f20e3]:
    - complementary "Primary navigation" [ref=f20e4]:
      - generic [ref=f20e5]:
        - generic "Converyn" [ref=f20e7]:
          - img "Converyn" [ref=f20e8]
          - button "Collapse sidebar" [expanded] [ref=f20e9] [cursor=pointer]
        - navigation "Main menu" [ref=f20e12]:
          - paragraph [ref=f20e13]: STAFF ACCESS
          - link "Switch Workspace" [ref=f20e14] [cursor=pointer]:
            - /url: /module
          - paragraph [ref=f20e21]: Project Management
          - link "Staff Workload" [ref=f20e22] [cursor=pointer]:
            - /url: /staff-workload
          - generic [ref=f20e28]:
            - button "Project Workspace" [ref=f20e29] [cursor=pointer]
            - generic [ref=f20e35]:
              - link "Project Workspace overview" [ref=f20e36] [cursor=pointer]:
                - /url: /project-workspace/overview
                - generic [ref=f20e37]: Overview
              - link "Project Workspace Management" [ref=f20e38] [cursor=pointer]:
                - /url: /project-workspace
                - generic [ref=f20e39]: Management
          - link "Project Messages" [ref=f20e40] [cursor=pointer]:
            - /url: /messages?scope=project
          - paragraph [ref=f20e45]: Shared
          - link "Calendar" [ref=f20e47] [cursor=pointer]:
            - /url: /calendar
          - link "Internal Messages" [ref=f20e51] [cursor=pointer]:
            - /url: /messages?mode=internal
    - generic [ref=f20e57]:
      - banner [ref=f20e58]:
        - navigation "Breadcrumb" [ref=f20e59]:
          - list [ref=f20e60]:
            - listitem [ref=f20e61]:
              - link "Home" [ref=f20e62] [cursor=pointer]:
                - /url: /module
            - listitem [ref=f20e67]:
              - generic [ref=f20e70]: Staff Workload
        - generic [ref=f20e71]:
          - button "Switch to dark mode" [ref=f20e72] [cursor=pointer]
          - button "Notifications" [ref=f20e75] [cursor=pointer]
          - button "Account menu" [ref=f20e79] [cursor=pointer]:
            - generic [aria-hidden] [ref=f20e80]: TP
            - generic [ref=f20e81]:
              - generic [ref=f20e82]: Test Person
              - generic [ref=f20e83]: Planning
      - main [ref=f20e86]:
        - generic [ref=f20e87]:
          - generic [ref=f20e88]:
            - heading "Staff Workload" [level=1] [ref=f20e90]
            - paragraph [ref=f20e91]: Monitor capacity, assignments, and availability for Planning.
          - button "Change workload week, starting November 9, 2026" [ref=f20e94] [cursor=pointer]
        - region "Staff workload overview" [ref=f20e98]:
          - article [ref=f20e99]:
            - generic [ref=f20e100]:
              - heading "Total Staff" [level=2] [ref=f20e108]
              - generic [ref=f20e109]:
                - paragraph [ref=f20e110]: "2"
                - paragraph [ref=f20e111]: Staff in your department
          - article [ref=f20e112]:
            - generic [ref=f20e113]:
              - heading "Available" [level=2] [ref=f20e120]
              - generic [ref=f20e121]:
                - paragraph [ref=f20e122]: "2"
                - paragraph [ref=f20e123]: 100% of active staff
          - article [ref=f20e124]:
            - generic [ref=f20e125]:
              - heading "Avg. Utilization" [level=2] [ref=f20e129]
              - generic [ref=f20e130]:
                - paragraph [ref=f20e131]: 19%
                - progressbar "Assigned hours against capacity" [ref=f20e132]
                - paragraph [ref=f20e134]: 10h assigned / 52h capacity
          - article [ref=f20e135]:
            - generic [ref=f20e136]:
              - heading "Overloaded" [level=2] [ref=f20e141]
              - generic [ref=f20e142]:
                - paragraph [ref=f20e143]: "0"
                - paragraph [ref=f20e144]: Within recorded capacity
        - paragraph [ref=f20e145]: Availability reflects weekly capacity estimates, not confirmed free time slots. View workload details for daily HR policy requirements and known scheduling conflicts.
        - region "Staff workload directory" [ref=f20e146]:
          - generic [ref=f20e147]:
            - generic [ref=f20e148]:
              - generic [ref=f20e152]: Search staff
              - searchbox "Search staff" [ref=f20e153]
            - combobox "Filter by team" [ref=f20e155]:
              - generic: All Teams
            - combobox "Filter by availability" [ref=f20e159]:
              - generic: All Availability
            - button "Assign staff 1" [ref=f20e162] [cursor=pointer]:
              - text: Assign staff
              - generic [ref=f20e163]: "1"
          - region "Staff workload table" [ref=f20e164]:
            - table [ref=f20e165]:
              - rowgroup [ref=f20e173]:
                - row [ref=f20e174]:
                  - columnheader "Staff" [ref=f20e175]
                  - columnheader "Skills" [ref=f20e176]
                  - columnheader "Assigned / Capacity" [ref=f20e177]
                  - columnheader "Utilization" [ref=f20e178]
                  - columnheader "Availability" [ref=f20e179]
                  - columnheader "Actions" [ref=f20e180]
              - rowgroup [ref=f20e181]:
                - row [ref=f20e182]:
                  - cell "Alice Planner" [ref=f20e183]:
                    - text: Alice
                    - generic [ref=f20e184]: Planner
                  - cell "—" [ref=f20e185]
                  - cell "10 / 32 hrs" [ref=f20e186]
                  - cell [ref=f20e187]:
                    - text: 31%
                    - progressbar "Alice utilization" [ref=f20e189]
                  - cell "Available Time slots unconfirmed" [ref=f20e191]:
                    - generic [ref=f20e192]: Available
                    - generic [ref=f20e193]: Time slots unconfirmed
                  - cell [ref=f20e194]:
                    - button "More actions for Alice" [ref=f20e196] [cursor=pointer]
                - row [ref=f20e201]:
                  - cell "Bea Planner" [ref=f20e202]:
                    - text: Bea
                    - generic [ref=f20e203]: Planner
                  - cell "—" [ref=f20e204]
                  - cell "0 / 20 hrs" [ref=f20e205]
                  - cell [ref=f20e206]:
                    - text: 0%
                    - progressbar "Bea utilization" [ref=f20e208]
                  - cell "Available Time slots unconfirmed" [ref=f20e209]:
                    - generic [ref=f20e210]: Available
                    - generic [ref=f20e211]: Time slots unconfirmed
                  - cell [ref=f20e212]:
                    - button "More actions for Bea" [ref=f20e214] [cursor=pointer]
          - generic [ref=f20e219]:
            - status [ref=f20e220]: Showing 1–2 of 2
            - navigation "Staff workload pages" [ref=f20e221]:
              - button "Previous page" [disabled] [ref=f20e222]: Prev
              - button "Page 1" [ref=f20e225] [cursor=pointer]: "1"
              - button "Next page" [disabled] [ref=f20e226]: Next
  - button "Open Next.js Dev Tools" [ref=f20e234] [cursor=pointer]
  - alert [ref=f20e238]
  - generic [ref=f20e239]:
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
  83  |         department, week: url.searchParams.get("week"), staff: [{ ...alice, assignments: removed ? [] : alice.assignments }, bea],
  84  |         projects: [{ id: "planning-project", name: "Planning Project", requestId: "request-1", request: null, status: "IN_PROGRESS", staff: [] }],
  85  |       } })
  86  |     }
  87  |     if (url.pathname.startsWith("/api/workload/")) {
  88  |       mutationMethods.push(method)
  89  |       if (onMutation) return onMutation(route)
  90  |       if (method === "DELETE") removed = true
  91  |       return route.fulfill({ json: { saved: true } })
  92  |     }
  93  |     return route.fulfill({ json: { notifications: [], unreadCount: 0 } })
  94  |   })
  95  |   return { reset: () => { removed = false }, mutationMethods }
  96  | }
  97  | 
  98  | async function chooseWorkloadAction(page: Page, name: string, action: string) {
  99  |   const trigger = page.getByRole("button", { name: `More actions for ${name}`, exact: true })
  100 |   await keyboardFocus(page, trigger)
  101 |   await page.keyboard.press("Enter")
  102 |   const menu = page.getByRole("menu", { name: `Actions for ${name}` })
  103 |   const item = menu.getByRole("menuitem", { name: action, exact: true })
  104 |   await expect(menu).toBeVisible()
  105 |   const box = await item.boundingBox()
  106 |   expect(box && box.width > 0 && box.height > 0).toBeTruthy()
  107 |   await expect(item).toBeEnabled()
  108 |   await keyboardFocus(page, item, "ArrowDown")
  109 |   await page.keyboard.press("Enter")
  110 |   return trigger
  111 | }
  112 | 
  113 | test("PG-063 T020 keyboard controls and measured responsive layout", async ({ page }) => {
  114 |   test.setTimeout(240_000)
  115 |   page.setDefaultTimeout(3000)
  116 |   const fixture = await workloadKeyboardFixture(page)
  117 |   const table = page.getByRole("region", { name: "Staff workload table" })
  118 |   const failures: Error[] = []
  119 |   const widths = [390, 559, 560, 767, 768, 1440]
  120 |   for (const [index, width] of widths.entries()) {
  121 |     await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
  122 |     const layouts = [
  123 |       ["View workload", "Alice"], ["Edit capacity", "Edit weekly capacity"],
  124 |       ["Assign to project", "Assign staff"], ["Unassign", "Unassign staff?"],
  125 |     ]
  126 |     for (const [offset, [action, title]] of layouts.entries()) {
  127 |       const id = `V${133 + index * 4 + offset}`
  128 |       try {
  129 |         await test.step(`${id} ${width} ${action}`, async () => {
  130 |           fixture.reset()
  131 |           await page.goto("/staff-workload")
  132 |           await expect(table.getByText("Alice", { exact: true })).toBeVisible()
  133 |           const geometry = await table.evaluate((el) => ({
  134 |             documentWidth: document.documentElement.clientWidth,
  135 |             documentScroll: document.documentElement.scrollWidth,
  136 |             tableClient: el.clientWidth, tableScroll: el.scrollWidth,
  137 |             viewport: innerWidth,
  138 |           }))
  139 |           expect(geometry.viewport).toBe(width)
  140 |           expect(geometry.documentScroll).toBe(geometry.documentWidth)
  141 |           if (offset === 0 && width < 850) {
  142 |             await keyboardFocus(page, table)
  143 |             expect(geometry.tableScroll).toBeGreaterThan(geometry.tableClient)
  144 |             await page.keyboard.press("ArrowRight")
  145 |             await expect.poll(() => table.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)
  146 |           }
  147 |           const trigger = await chooseWorkloadAction(page, "Alice", action)
  148 |           const dialog = page.getByRole("dialog", { name: title, exact: true })
  149 |           await expect(dialog).toBeVisible()
  150 |           const focusedInside = () => dialog.evaluate((el) => el.contains(document.activeElement))
  151 |           if (offset !== 0) {
  152 |             await expect.poll(focusedInside).toBe(true)
  153 |             await page.keyboard.press("Tab")
  154 |             await expect.poll(focusedInside).toBe(true)
  155 |             await page.keyboard.press("Shift+Tab")
  156 |             await expect.poll(focusedInside).toBe(true)
  157 |           }
  158 |           await page.keyboard.press("Escape")
  159 |           await expect(dialog).toHaveCount(0)
  160 |           await expect(trigger).toBeFocused()
  161 |           if (offset === 0) return
  162 |           await chooseWorkloadAction(page, "Alice", action)
  163 |           const cancel = dialog.getByRole("button", { name: "Cancel", exact: true })
  164 |           await keyboardFocus(page, cancel)
  165 |           await page.keyboard.press("Enter")
  166 |           await expect(dialog).toHaveCount(0)
  167 |           await expect(trigger).toBeFocused()
  168 |           if (offset === 3) {
  169 |             await chooseWorkloadAction(page, "Alice", action)
  170 |             const confirm = dialog.getByRole("button", { name: "Unassign staff", exact: true })
  171 |             await keyboardFocus(page, confirm)
  172 |             const deletion = page.waitForResponse((response) => response.request().method() === "DELETE" && new URL(response.url()).pathname.endsWith("/allocation-Alice"))
  173 |             await page.keyboard.press("Enter")
  174 |             expect((await deletion).status()).toBe(200)
  175 |             await expect(dialog).toHaveCount(0)
  176 |             const focus = await page.evaluate(() => document.activeElement?.outerHTML ?? "")
  177 |             await test.info().attach(`${id}-geometry-and-focus`, { body: JSON.stringify({ geometry, focus }), contentType: "application/json" })
  178 |             await keyboardFocus(page, page.getByRole("button", { name: "More actions for Bea", exact: true }))
  179 |             await expect(page.getByRole("button", { name: "More actions for Bea", exact: true })).toBeFocused()
  180 |           }
  181 |         })
  182 |       } catch (error) {
> 183 |         failures.push(new Error(`${id} ${width} ${action}`, { cause: error }))
      |                       ^ Error: V156 1440 Unassign
  184 |       }
  185 |     }
  186 |   }
  187 |   if (failures.length) throw new AggregateError(failures, "Independent PG-063 T020 lanes failed")
  188 | })
  189 | 
  190 | test("PG-063 T022 keyboard validation and draft-preserving retry", async ({ page }) => {
  191 |   test.setTimeout(150_000)
  192 |   page.setDefaultTimeout(2500)
  193 |   const payloads: unknown[] = []
  194 |   let pendingLane = false
  195 |   let releaseFailure: (() => void) | undefined
  196 |   const firstResponse = new Promise<void>((resolve) => { releaseFailure = resolve })
  197 |   const fixture = await workloadKeyboardFixture(page, async (route) => {
  198 |     payloads.push(route.request().postDataJSON() as unknown)
  199 |     if (!pendingLane) return route.fulfill({ status: 400, json: { error: "Unexpected invalid mutation" } })
  200 |     if (payloads.length === 1) {
  201 |       await firstResponse
  202 |       return route.fulfill({ status: 409, json: { error: "Synthetic capacity conflict" } })
  203 |     }
  204 |     return route.fulfill({ json: { saved: true } })
  205 |   })
  206 |   const failures: Error[] = []
  207 |   const ready = async () => {
  208 |     await page.goto("/staff-workload")
  209 |     await expect(page.getByRole("region", { name: "Staff workload table" }).getByText("Alice", { exact: true })).toBeVisible()
  210 |   }
  211 |   async function enter(target: Locator, value: string) {
  212 |     await keyboardFocus(page, target)
  213 |     await page.keyboard.press("Control+a")
  214 |     await page.keyboard.press("Backspace")
  215 |     if (value) await page.keyboard.type(value)
  216 |   }
  217 |   async function submit(button: Locator) {
  218 |     await keyboardFocus(page, button)
  219 |     await page.keyboard.press("Enter")
  220 |   }
  221 |   async function openCapacity() {
  222 |     await ready()
  223 |     await chooseWorkloadAction(page, "Alice", "Edit capacity")
  224 |     return page.getByRole("dialog", { name: "Edit weekly capacity" })
  225 |   }
  226 |   const attempts = [
  227 |     ["V161", "", null, "Scheduled hours"],
  228 |     ["V162", "169", null, "Scheduled hours"],
  229 |     ["V163", "8", "9", "Time off / holiday hours"],
  230 |   ] as const
  231 |   for (const [id, scheduled, timeOff, focus] of attempts) {
  232 |     try {
  233 |       await test.step(id, async () => {
  234 |         const dialog = await openCapacity()
  235 |         const before = fixture.mutationMethods.length
  236 |         await enter(dialog.getByLabel("Scheduled hours", { exact: true }), scheduled)
  237 |         if (timeOff !== null) await enter(dialog.getByLabel("Time off / holiday hours", { exact: true }), timeOff)
  238 |         await submit(dialog.getByRole("button", { name: "Save capacity", exact: true }))
  239 |         const field = dialog.getByLabel(focus, { exact: true })
  240 |         await expect(field).toBeFocused()
  241 |         expect(await field.evaluate((input: HTMLInputElement) => ({
  242 |           valid: input.validity.valid, message: input.validationMessage,
  243 |         }))).toEqual({ valid: false, message: expect.any(String) })
  244 |         expect(fixture.mutationMethods).toHaveLength(before)
  245 |       })
  246 |     } catch (error) { failures.push(new Error(id, { cause: error })) }
  247 |   }
  248 |   for (const [id, focus] of [["V164", "Project"], ["V165", "Staff"], ["V166", "Hours per week"], ["V167", "End date"]] as const) {
  249 |     try {
  250 |       await test.step(id, async () => {
  251 |         await ready()
  252 |         if (id === "V165") {
  253 |           await submit(page.getByRole("button", { name: /^Assign staff \d+$/ }))
  254 |           await submit(page.getByRole("dialog", { name: "Staffing attention" }).getByRole("button", { name: "Assign staff", exact: true }))
  255 |         } else {
  256 |           await chooseWorkloadAction(page, "Alice", "Assign to project")
  257 |         }
  258 |         const dialog = page.getByRole("dialog", { name: "Assign staff", exact: true })
  259 |         const before = fixture.mutationMethods.length
  260 |         if (id === "V166" || id === "V167") {
  261 |           const trigger = dialog.getByRole("combobox", { name: "Project", exact: true })
  262 |           await submit(trigger)
  263 |           const option = page.getByRole("option", { name: /Planning Project/ })
  264 |           await keyboardFocus(page, option, "ArrowDown")
  265 |           await page.keyboard.press("Enter")
  266 |         }
  267 |         await enter(dialog.getByLabel("Hours per week", { exact: true }), id === "V166" ? "0" : "10")
  268 |         if (id === "V167") {
  269 |           const date = dialog.getByLabel("End date", { exact: true })
  270 |           await keyboardFocus(page, date)
  271 |           await page.keyboard.press("ArrowLeft")
  272 |           await page.keyboard.press("ArrowDown")
  273 |           expect(await date.evaluate((input: HTMLInputElement) => input.validity.rangeUnderflow)).toBe(true)
  274 |         }
  275 |         await submit(dialog.getByRole("button", { name: "Confirm assignment", exact: true }))
  276 |         const target = id === "V164" || id === "V165" ? dialog.getByRole("combobox", { name: focus, exact: true }) : dialog.getByLabel(focus, { exact: true })
  277 |         await expect(target).toBeFocused()
  278 |         expect(fixture.mutationMethods).toHaveLength(before)
  279 |       })
  280 |     } catch (error) { failures.push(new Error(id, { cause: error })) }
  281 |   }
  282 |   try {
  283 |     await test.step("V168 one pending request and successful retry", async () => {
```