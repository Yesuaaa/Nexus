# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: staff-workload\pg063.spec.ts >> PG-063 T020 keyboard controls and measured responsive layout
- Location: e2e\staff-workload\pg063.spec.ts:270:1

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
  75  |       const opener = page.getByRole("button", { name: "More actions for Alice", exact: true })
  76  |       for (const [action, title] of [["Edit capacity", "Edit weekly capacity"], ["Assign to project", "Assign staff"], ["Unassign", "Unassign staff?"]] as const) {
  77  |         for (const dismiss of ["Escape", "Cancel"] as const) {
  78  |           const id = `${width} ${action} ${dismiss}`
  79  |           try {
  80  |             await test.step(id, async () => {
  81  |               await opener.click()
  82  |               await page.getByRole("menuitem", { name: action, exact: true }).click()
  83  |               const dialog = page.getByRole("dialog", { name: title, exact: true })
  84  |               await expect(dialog).toBeVisible()
  85  |               for (const key of ["Tab", "Shift+Tab"]) {
  86  |                 await page.keyboard.press(key)
  87  |                 await expect.poll(() => dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true)
  88  |               }
  89  |               if (dismiss === "Cancel") {
  90  |                 await keyboardFocus(page, dialog.getByRole("button", { name: "Cancel", exact: true }))
  91  |               }
  92  |               await page.keyboard.press(dismiss === "Cancel" ? "Enter" : "Escape")
  93  |               await expect(dialog).toHaveCount(0)
  94  |               await expect(opener).toBeFocused()
  95  |               console.log(`PG-063 supporting ${id} verified`)
  96  |             })
  97  |           } catch (error) {
  98  |             failures.push(laneFailure(id, error))
  99  |             await page.goto("/staff-workload", { timeout: 45_000 })
  100 |           }
  101 |         }
  102 |       }
  103 |     } finally {
  104 |       await context.close()
  105 |     }
  106 |   }
  107 |   if (failures.length) throw new AggregateError(failures, "Independent dialog containment observations")
  108 | })
  109 | 
  110 | test("PG-063 targeted details and replacement supporting checks", async ({
  111 |   page,
  112 | }) => {
  113 |   test.setTimeout(65_000)
  114 |   let replacement = false
  115 |   await page.addInitScript(() =>
  116 |     sessionStorage.setItem("nexus.auth.token", "pg063-synthetic"),
  117 |   )
  118 |   await page.route("**/api/**", (route) => {
  119 |     const path = new URL(route.request().url()).pathname
  120 |     if (path === "/api/auth/me")
  121 |       return route.fulfill({
  122 |         json: {
  123 |           user: replacement
  124 |             ? {
  125 |                 ...head,
  126 |                 id: "replacement-head",
  127 |                 fullName: "Replacement Head",
  128 |                 headOf: { id: "replacement", name: "Replacement" },
  129 |               }
  130 |             : head,
  131 |         },
  132 |       })
  133 |     if (path === "/api/auth/settings")
  134 |       return route.fulfill({
  135 |         json: {
  136 |           preferences: {
  137 |             ...defaultPreferences,
  138 |             appearance: regressionAppearance,
  139 |           },
  140 |           sessions: [],
  141 |         },
  142 |       })
  143 |     if (path === "/api/workload")
  144 |       return route.fulfill({
  145 |         json: {
  146 |           department: replacement
  147 |             ? { id: "replacement", name: "Replacement" }
  148 |             : department,
  149 |           week: new URL(route.request().url()).searchParams.get("week"),
  150 |           projects: [],
  151 |           staff: [
  152 |             employee(
  153 |               replacement ? "Replacement Staff" : "Alice",
  154 |               "ACTIVE",
  155 |               recorded(40),
  156 |               undefined,
  157 |             ),
  158 |           ],
  159 |         },
  160 |       })
  161 |     return route.fulfill({ json: { notifications: [], unreadCount: 0 } })
  162 |   })
  163 |   const opener = page.getByRole("button", {
  164 |     name: "More actions for Alice",
  165 |     exact: true,
  166 |   })
  167 |   const details = page
  168 |     .getByRole("dialog")
  169 |     .filter({
  170 |       has: page.getByRole("button", { name: "Close workload details" }),
  171 |     })
  172 |   async function prepareDetails() {
  173 |     await opener.click()
  174 |     await page
> 175 |       .getByRole("menuitem", { name: "View workload", exact: true })
      |          ^ Error: V156 1440 Unassign: expect(locator).toBeVisible() failed
  176 |       .click()
  177 |     await expect(
  178 |       details.getByRole("heading", { name: "Alice", exact: true }),
  179 |     ).toBeVisible()
  180 |   }
  181 |   await page.goto("/staff-workload", { timeout: 45_000 })
  182 |   await test.step("V159 independently opened details Escape and focus", async () => {
  183 |     await prepareDetails()
  184 |     await page.keyboard.press("Escape")
  185 |     await expect(details).toHaveCount(0)
  186 |     await expect(opener).toBeFocused()
  187 |   })
  188 |   await test.step("V160 replacement account remount clears open details", async () => {
  189 |     await prepareDetails()
  190 |     replacement = true
  191 |     const fresh = page.waitForResponse(
  192 |       (response) => new URL(response.url()).pathname === "/api/workload",
  193 |     )
  194 |     await page.reload()
  195 |     expect((await fresh).status()).toBe(200)
  196 |     await expect(
  197 |       page
  198 |         .getByRole("region", { name: "Staff workload table" })
  199 |         .getByText("Replacement Staff", { exact: true }),
  200 |     ).toBeVisible()
  201 |     await expect(
  202 |         page.getByRole("button", { name: "Account menu" }).getByText("Replacement Head", { exact: true }),
  203 |     ).toBeVisible()
  204 |     await expect(opener).toHaveCount(0)
  205 |     await expect(details).toHaveCount(0)
  206 |   })
  207 | })
  208 | 
  209 | test("PG-063 targeted capacity dialog supporting checks", async ({
  210 |   browser,
  211 |   baseURL,
  212 | }) => {
  213 |   test.setTimeout(90_000)
  214 |   const failures: Error[] = []
  215 |   for (const id of ["V163", "V168"] as const) {
  216 |     const context = await browser.newContext({
  217 |       baseURL,
  218 |       reducedMotion: "reduce",
  219 |     })
  220 |     const page = await context.newPage()
  221 |     page.setDefaultTimeout(3500)
  222 |     let release!: () => void
  223 |     const held = new Promise<void>((resolve) => {
  224 |       release = resolve
  225 |     })
  226 |     const writes: unknown[] = []
  227 |     try {
  228 |       await test.step(id, async () => {
  229 |         await workloadKeyboardFixture(page, async (route) => {
  230 |           writes.push(route.request().postDataJSON())
  231 |           if (id === "V168" && writes.length === 1) {
  232 |             await held
  233 |             return route.fulfill({
  234 |               status: 409,
  235 |               json: { error: "Synthetic capacity conflict" },
  236 |             })
  237 |           }
  238 |           return route.fulfill({ json: { saved: true } })
  239 |         })
  240 |         await page.goto("/staff-workload", { timeout: 45_000 })
  241 |         // Pointer setup opens the real dialog. Only downstream keyboard predicates are scored here.
  242 |         await page
  243 |           .getByRole("button", { name: "More actions for Alice" })
  244 |           .click()
  245 |         await page.getByRole("menuitem", { name: "Edit capacity" }).click()
  246 |         const dialog = page.getByRole("dialog", {
  247 |           name: "Edit weekly capacity",
  248 |         })
  249 |         const scheduled = dialog.locator('input[name="scheduledHours"]')
  250 |         const timeOff = dialog.locator('input[name="timeOffHours"]')
  251 |         const save = dialog.getByRole("button", { name: "Save capacity" })
  252 |         async function type(field: Locator, value: string) {
  253 |           await keyboardFocus(page, field)
  254 |           await page.keyboard.press("Control+a")
  255 |           await page.keyboard.type(value)
  256 |         }
  257 |         async function submit() {
  258 |           await keyboardFocus(page, save)
  259 |           await page.keyboard.press("Enter")
  260 |         }
  261 |         await type(scheduled, id === "V163" ? "8" : "36")
  262 |         await type(timeOff, id === "V163" ? "9" : "4")
  263 |         await submit()
  264 |         if (id !== "V168") {
  265 |           const invalid = timeOff
  266 |           await expect(invalid).toBeFocused()
  267 |           expect(
  268 |             await invalid.evaluate(
  269 |               (input: HTMLInputElement) => input.validity.rangeOverflow,
  270 |             ),
  271 |           ).toBe(true)
  272 |           await expect(dialog.locator("[data-field-error]")).toBeVisible()
  273 |           expect(writes).toEqual([])
  274 |           return
  275 |         }
```