# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: staff-workload\pg063.spec.ts >> PG-063 targeted capacity dialog supporting checks
- Location: e2e\staff-workload\pg063.spec.ts:65:1

# Error details

```
AggregateError: Independent capacity dialog checks
```

```
Error: V163: locator.evaluate: Timeout 3500ms exceeded.
Call log:
  - waiting for getByRole('dialog', { name: 'Edit weekly capacity' }).locator('input[name="scheduledHours"]')

```

```
Error: V168: locator.evaluate: Timeout 3500ms exceeded.
Call log:
  - waiting for getByRole('dialog', { name: 'Edit weekly capacity' }).locator('input[name="scheduledHours"]')

```

# Test source

```ts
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
  65  | test("PG-063 targeted capacity dialog supporting checks", async ({ context }) => {
  66  |   test.setTimeout(90_000)
  67  |   const failures: Error[] = []
  68  |   for (const id of ["V162", "V163", "V168"] as const) {
  69  |     const page = await context.newPage()
  70  |     page.setDefaultTimeout(3500)
  71  |     let release!: () => void
  72  |     const held = new Promise<void>((resolve) => { release = resolve })
  73  |     const writes: unknown[] = []
  74  |     try {
  75  |       await test.step(id, async () => {
  76  |         await workloadKeyboardFixture(page, async (route) => {
  77  |           writes.push(route.request().postDataJSON())
  78  |           if (id === "V168" && writes.length === 1) {
  79  |             await held
  80  |             return route.fulfill({ status: 409, json: { error: "Synthetic capacity conflict" } })
  81  |           }
  82  |           return route.fulfill({ json: { saved: true } })
  83  |         })
  84  |         await page.goto("/staff-workload", { timeout: 45_000 })
  85  |         // Pointer setup opens the real dialog. Only downstream keyboard predicates are scored here.
  86  |         await page.getByRole("button", { name: "More actions for Alice" }).click()
  87  |         await page.getByRole("menuitem", { name: "Edit capacity" }).click()
  88  |         const dialog = page.getByRole("dialog", { name: "Edit weekly capacity" })
  89  |         const scheduled = dialog.locator('input[name="scheduledHours"]')
  90  |         const timeOff = dialog.locator('input[name="timeOffHours"]')
  91  |         const save = dialog.getByRole("button", { name: "Save capacity" })
  92  |         async function type(field: Locator, value: string) {
  93  |           await keyboardFocus(page, field)
  94  |           await page.keyboard.press("Control+a")
  95  |           await page.keyboard.type(value)
  96  |         }
  97  |         async function submit() {
  98  |           await keyboardFocus(page, save)
  99  |           await page.keyboard.press("Enter")
  100 |         }
  101 |         await type(scheduled, id === "V162" ? "169" : id === "V163" ? "8" : "36")
  102 |         await type(timeOff, id === "V162" ? "0" : id === "V163" ? "9" : "4")
  103 |         await submit()
  104 |         if (id !== "V168") {
  105 |           const invalid = id === "V162" ? scheduled : timeOff
  106 |           await expect(invalid).toBeFocused()
  107 |           expect(await invalid.evaluate((input: HTMLInputElement) => input.validity.rangeOverflow)).toBe(true)
  108 |           await expect(dialog.locator("[data-field-error]")).toBeVisible()
  109 |           expect(writes).toEqual([])
  110 |           return
  111 |         }
  112 |         await expect.poll(() => writes.length).toBe(1)
  113 |         await expect(dialog.getByRole("button", { name: "Saving…" })).toBeDisabled()
  114 |         release()
  115 |         await expect(dialog.getByRole("alert")).toHaveText("Synthetic capacity conflict")
  116 |         await expect(scheduled).toHaveValue("36")
  117 |         await expect(timeOff).toHaveValue("4")
  118 |         await submit()
  119 |         await expect(dialog).toHaveCount(0)
  120 |         expect(writes).toEqual(Array(2).fill({ employeeId: "alice", week, scheduledHours: 36, timeOffHours: 4 }))
  121 |       })
  122 |       console.log(`PG-063 supporting ${id} verified`)
  123 |     } catch (error) {
  124 |       failures.push(laneFailure(id, error))
  125 |     } finally {
  126 |       release()
  127 |       await page.close()
  128 |     }
  129 |   }
  130 |   if (failures.length) throw new AggregateError(failures, "Independent capacity dialog checks")
  131 | })
  132 | 
  133 | async function keyboardFocus(page: Page, target: Locator, key = "Tab") {
  134 |   for (let index = 0; index < 100; index += 1) {
  135 |     if (await target.evaluate((element) => element === document.activeElement))
  136 |       return
  137 |     await page.keyboard.press(key)
  138 |   }
  139 |   await expect(target).toBeFocused()
  140 | }
  141 | 
  142 | function laneFailure(id: string, error: unknown) {
> 143 |   return new Error(
      |          ^ Error: V168: locator.evaluate: Timeout 3500ms exceeded.
  144 |     `${id}: ${error instanceof Error ? error.message : String(error)}`,
  145 |     { cause: error },
  146 |   )
  147 | }
  148 | 
  149 | async function workloadKeyboardFixture(
  150 |   page: Page,
  151 |   onMutation?: (route: Route) => Promise<void>,
  152 | ) {
  153 |   const alice = employee("Alice", "ACTIVE", recorded(40, 8), 10)
  154 |   const bea = employee("Bea", "ACTIVE", recorded(20), undefined)
  155 |   let removed = false
  156 |   const mutationMethods: string[] = []
  157 |   await page.addInitScript(() =>
  158 |     sessionStorage.setItem("nexus.auth.token", "pg063-synthetic"),
  159 |   )
  160 |   await page.clock.setFixedTime(new Date(`${week}T08:00:00Z`))
  161 |   await page.route("**/api/**", async (route) => {
  162 |     const url = new URL(route.request().url())
  163 |     const method = route.request().method()
  164 |     if (url.pathname === "/api/auth/me")
  165 |       return route.fulfill({ json: { user: head } })
  166 |     if (url.pathname === "/api/auth/settings")
  167 |       return route.fulfill({
  168 |         json: {
  169 |           preferences: {
  170 |             ...defaultPreferences,
  171 |             appearance: regressionAppearance,
  172 |           },
  173 |           sessions: [],
  174 |         },
  175 |       })
  176 |     if (url.pathname === "/api/workload") {
  177 |       return route.fulfill({
  178 |         json: {
  179 |           department,
  180 |           week: url.searchParams.get("week"),
  181 |           staff: [
  182 |             { ...alice, assignments: removed ? [] : alice.assignments },
  183 |             bea,
  184 |           ],
  185 |           projects: [
  186 |             {
  187 |               id: "planning-project",
  188 |               name: "Planning Project",
  189 |               requestId: "request-1",
  190 |               request: null,
  191 |               status: "IN_PROGRESS",
  192 |               staff: [],
  193 |             },
  194 |           ],
  195 |         },
  196 |       })
  197 |     }
  198 |     if (url.pathname.startsWith("/api/workload/")) {
  199 |       mutationMethods.push(method)
  200 |       if (onMutation) return onMutation(route)
  201 |       if (method === "DELETE") removed = true
  202 |       return route.fulfill({ json: { saved: true } })
  203 |     }
  204 |     return route.fulfill({ json: { notifications: [], unreadCount: 0 } })
  205 |   })
  206 |   return {
  207 |     reset: () => {
  208 |       removed = false
  209 |     },
  210 |     mutationMethods,
  211 |   }
  212 | }
  213 | 
  214 | async function chooseWorkloadAction(
  215 |   page: Page,
  216 |   name: string,
  217 |   action: string,
  218 |   activation = "Enter",
  219 | ) {
  220 |   const trigger = page.getByRole("button", {
  221 |     name: `More actions for ${name}`,
  222 |     exact: true,
  223 |   })
  224 |   await keyboardFocus(page, trigger)
  225 |   await page.keyboard.press("ArrowDown")
  226 |   const menu = page.getByRole("menu", { name: `Actions for ${name}` })
  227 |   const item = menu.getByRole("menuitem", { name: action, exact: true })
  228 |   await expect(menu).toBeVisible()
  229 |   await expect(item).toBeVisible()
  230 |   const box = await item.boundingBox()
  231 |   expect(box && box.width > 0 && box.height > 0).toBeTruthy()
  232 |   await expect(item).toBeEnabled()
  233 |   await keyboardFocus(page, item, "ArrowDown")
  234 |   await page.keyboard.press(activation)
  235 |   return trigger
  236 | }
  237 | 
  238 | test("PG-063 T020 keyboard controls and measured responsive layout", async ({
  239 |   context,
  240 | }) => {
  241 |   test.setTimeout(240_000)
  242 |   const failures: Error[] = []
  243 |   const widths = [390, 559, 560, 767, 768, 1440]
```