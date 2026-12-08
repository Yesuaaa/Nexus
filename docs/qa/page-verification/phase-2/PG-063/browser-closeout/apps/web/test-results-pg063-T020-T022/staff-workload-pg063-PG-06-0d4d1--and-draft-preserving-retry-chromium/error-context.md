# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: staff-workload\pg063.spec.ts >> PG-063 T022 keyboard validation and draft-preserving retry
- Location: e2e\staff-workload\pg063.spec.ts:190:1

# Error details

```
AggregateError: Independent PG-063 T022 lanes failed
```

```
Error: V161
```

```
Error: V162
```

```
Error: V163
```

```
Error: V164
```

```
Error: V165
```

```
Error: V166
```

```
Error: V167
```

```
Error: V168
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
  284 |       pendingLane = true
  285 |       payloads.length = 0
  286 |       const dialog = await openCapacity()
  287 |       const scheduled = dialog.getByLabel("Scheduled hours", { exact: true })
  288 |       await enter(scheduled, "36")
  289 |       await enter(dialog.getByLabel("Time off / holiday hours", { exact: true }), "4")
  290 |       await submit(dialog.getByRole("button", { name: "Save capacity", exact: true }))
  291 |       await expect.poll(() => payloads.length).toBe(1)
  292 |       await expect(dialog.getByRole("button", { name: "Saving…" })).toBeDisabled()
  293 |       releaseFailure?.()
  294 |       await expect(dialog.getByRole("alert")).toHaveText("Synthetic capacity conflict")
  295 |       await expect(scheduled).toHaveValue("36")
  296 |       await expect(dialog.getByLabel("Time off / holiday hours", { exact: true })).toHaveValue("4")
  297 |       await submit(dialog.getByRole("button", { name: "Save capacity", exact: true }))
  298 |       await expect(dialog).toHaveCount(0)
  299 |       expect(payloads).toEqual(Array(2).fill({ employeeId: "alice", week, scheduledHours: 36, timeOffHours: 4 }))
  300 |     })
> 301 |   } catch (error) { failures.push(new Error("V168", { cause: error })) }
      |                                   ^ Error: V168
  302 |   finally { releaseFailure?.() }
  303 |   if (failures.length) throw new AggregateError(failures, "Independent PG-063 T022 lanes failed")
  304 | })
  305 | 
  306 | test("PG-063 T021 real cancellation, obsolete delivery and account teardown", async ({ page }) => {
  307 |   test.setTimeout(130_000)
  308 |   page.setDefaultTimeout(5000)
  309 |   const middle = "2026-11-16"
  310 |   const current = "2026-11-23"
  311 |   const upstream = process.env.PG063_MOCK_STUB
  312 |   const failures: Error[] = []
  313 |   for (const [id, obsoleteStatus] of [["V157", 0], ["V158", 200], ["V159", 503], ["V160", 200]] as const) {
  314 |     const tab = await page.context().newPage()
  315 |     tab.setDefaultTimeout(5000)
  316 |     let release!: () => void
  317 |     const released = new Promise<void>((resolve) => { release = resolve })
  318 |     let arrived = false
  319 |     try {
  320 |       await test.step(id, async () => {
  321 |         let actor = head
  322 |         let replacement = false
  323 |         const staffFor = (name: string) => [employee(name, "ACTIVE", recorded(20), undefined)]
  324 |         await tab.clock.setFixedTime(new Date(`${week}T08:00:00Z`))
  325 |         await tab.addInitScript(({ ignore, middleWeek }) => {
  326 |           sessionStorage.setItem("nexus.auth.token", "pg063-synthetic")
  327 |           if (!ignore) return
  328 |           const normal = window.fetch.bind(window)
  329 |           window.fetch = (input, init) => {
  330 |             const path = input instanceof Request ? input.url : String(input)
  331 |             if (path.includes("/api/workload") && path.includes(middleWeek)) {
  332 |               const withoutAbort = { ...init, signal: null }
  333 |               return normal(input, withoutAbort)
  334 |             }
  335 |             return normal(input, init)
  336 |           }
  337 |         }, { ignore: obsoleteStatus !== 0, middleWeek: middle })
  338 |         await tab.route("**/api/**", async (route) => {
  339 |           const url = new URL(route.request().url())
  340 |           if (url.pathname === "/api/auth/me") return route.fulfill({ json: { user: actor } })
  341 |           if (url.pathname === "/api/auth/settings") return route.fulfill({ json: { preferences: { ...defaultPreferences, appearance: regressionAppearance }, sessions: [] } })
  342 |           if (url.pathname === "/api/workload") {
  343 |             const requested = url.searchParams.get("week")
  344 |             if (requested === middle && !replacement) {
  345 |               arrived = true
  346 |               if (obsoleteStatus === 0) return route.continue()
  347 |               await released
  348 |               return route.fulfill({
  349 |                 status: obsoleteStatus,
  350 |                 json: obsoleteStatus === 200 ? { department, week: middle, staff: staffFor("Obsolete Employee"), projects: [] } : { error: "Obsolete error" },
  351 |               })
  352 |             }
  353 |             return route.fulfill({ json: {
  354 |               department: actor.headOf, week: requested, projects: [],
  355 |               staff: staffFor(replacement ? "Replacement Staff" : requested === current ? "Current Staff" : "Alice"),
  356 |             } })
  357 |           }
  358 |           return route.fulfill({ json: { notifications: [], unreadCount: 0 } })
  359 |         })
  360 |         const table = tab.getByRole("region", { name: "Staff workload table" })
  361 |         const opener = () => tab.getByRole("button", { name: /^Change workload week, starting / })
  362 |         async function chooseNextWeek() {
  363 |           await keyboardFocus(tab, opener())
  364 |           await tab.keyboard.press("Enter")
  365 |           await expect(tab.getByRole("dialog", { name: "Choose a date" })).toBeVisible()
  366 |           await tab.keyboard.press("ArrowDown")
  367 |           await tab.keyboard.press("Enter")
  368 |         }
  369 |         await tab.goto("/staff-workload")
  370 |         await expect(table.getByText("Alice", { exact: true })).toBeVisible()
  371 |         await chooseWorkloadAction(tab, "Alice", "View workload")
  372 |         const details = tab.getByRole("dialog", { name: "Alice", exact: true })
  373 |         await expect(details).toBeVisible()
  374 |         await tab.keyboard.press("Escape")
  375 |         const startingWeek = opener()
  376 |         await keyboardFocus(tab, startingWeek)
  377 |         await tab.keyboard.press("Enter")
  378 |         await tab.keyboard.press("Escape")
  379 |         await expect(startingWeek).toBeFocused()
  380 |         await chooseNextWeek()
  381 |         await expect.poll(() => arrived, { timeout: 5000 }).toBe(true)
  382 |         await expect(details).toHaveCount(0)
  383 |         await expect(opener()).toHaveAccessibleName(/November 16, 2026/)
  384 |         if (id === "V160") {
  385 |           replacement = true
  386 |           actor = { ...head, id: "replacement-head", headOf: { id: "replacement", name: "Replacement" } }
  387 |           await tab.reload()
  388 |           await expect(table.getByText("Replacement Staff", { exact: true })).toBeVisible()
  389 |           release()
  390 |           await expect(table.getByText("Obsolete Employee", { exact: true })).toHaveCount(0)
  391 |           await expect(table.getByText("Alice", { exact: true })).toHaveCount(0)
  392 |           return
  393 |         }
  394 |         if (obsoleteStatus === 0) {
  395 |           if (!upstream || !/^http:\/\/127\.0\.0\.1:[1-9]\d{3,4}$/.test(upstream)) throw new Error("Owned hold-capable stub was not verified")
  396 |           await expect.poll(async () => (await tab.request.get(`${upstream}/__pg063/held`)).status()).toBe(204)
  397 |           const aborted = tab.waitForEvent("requestfailed", (request) => new URL(request.url()).searchParams.get("week") === middle)
  398 |           await chooseNextWeek()
  399 |           expect((await aborted).failure()?.errorText).toContain("ERR_ABORTED")
  400 |         } else {
  401 |           await chooseNextWeek()
```