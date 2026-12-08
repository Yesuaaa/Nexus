# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: staff-workload\pg063.spec.ts >> PG-063 T022 keyboard validation and draft-preserving retry
- Location: e2e\staff-workload\pg063.spec.ts:541:1

# Error details

```
AggregateError: Independent PG-063 T022 lanes failed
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

# Test source

```ts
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
  276 |         await expect.poll(() => writes.length).toBe(1)
  277 |         await expect(
  278 |           dialog.getByRole("button", { name: "Saving…" }),
  279 |         ).toBeDisabled()
  280 |         release()
  281 |         await expect(dialog.getByRole("alert")).toHaveText(
  282 |           "Synthetic capacity conflict",
  283 |         )
  284 |         await expect(scheduled).toHaveValue("36")
  285 |         await expect(timeOff).toHaveValue("4")
  286 |         await submit()
  287 |         await expect(dialog).toHaveCount(0)
  288 |         expect(writes).toEqual(
  289 |           Array(2).fill({
  290 |             employeeId: "alice",
  291 |             week,
  292 |             scheduledHours: 36,
  293 |             timeOffHours: 4,
  294 |           }),
  295 |         )
  296 |       })
  297 |       console.log(`PG-063 supporting ${id} verified`)
  298 |     } catch (error) {
  299 |       failures.push(laneFailure(id, error))
  300 |     } finally {
  301 |       release()
  302 |       await context.close()
  303 |     }
  304 |   }
  305 |   if (failures.length)
  306 |     throw new AggregateError(failures, "Independent capacity dialog checks")
  307 | })
  308 | 
  309 | async function keyboardFocus(page: Page, target: Locator, key = "Tab") {
  310 |   for (let index = 0; index < 100; index += 1) {
  311 |     if (await target.evaluate((element) => element === document.activeElement))
  312 |       return
  313 |     await page.keyboard.press(key)
  314 |   }
  315 |   await expect(target).toBeFocused()
  316 | }
  317 | 
  318 | function laneFailure(id: string, error: unknown) {
> 319 |   return new Error(
      |          ^ Error: V168: locator.evaluate: Timeout 2500ms exceeded.
  320 |     `${id}: ${error instanceof Error ? error.message : String(error)}`,
  321 |     { cause: error },
  322 |   )
  323 | }
  324 | 
  325 | async function workloadKeyboardFixture(
  326 |   page: Page,
  327 |   onMutation?: (route: Route) => Promise<void>,
  328 | ) {
  329 |   const alice = employee("Alice", "ACTIVE", recorded(40, 8), 10)
  330 |   const bea = employee("Bea", "ACTIVE", recorded(20), undefined)
  331 |   let removed = false
  332 |   const mutationMethods: string[] = []
  333 |   await page.addInitScript(() =>
  334 |     sessionStorage.setItem("nexus.auth.token", "pg063-synthetic"),
  335 |   )
  336 |   await page.clock.setFixedTime(new Date(`${week}T08:00:00Z`))
  337 |   await page.route("**/api/**", async (route) => {
  338 |     const url = new URL(route.request().url())
  339 |     const method = route.request().method()
  340 |     if (url.pathname === "/api/auth/me")
  341 |       return route.fulfill({ json: { user: head } })
  342 |     if (url.pathname === "/api/auth/settings")
  343 |       return route.fulfill({
  344 |         json: {
  345 |           preferences: {
  346 |             ...defaultPreferences,
  347 |             appearance: regressionAppearance,
  348 |           },
  349 |           sessions: [],
  350 |         },
  351 |       })
  352 |     if (url.pathname === "/api/workload") {
  353 |       return route.fulfill({
  354 |         json: {
  355 |           department,
  356 |           week: url.searchParams.get("week"),
  357 |           staff: [
  358 |             { ...alice, assignments: removed ? [] : alice.assignments },
  359 |             bea,
  360 |           ],
  361 |           projects: [
  362 |             {
  363 |               id: "planning-project",
  364 |               name: "Planning Project",
  365 |               requestId: "request-1",
  366 |               request: null,
  367 |               status: "IN_PROGRESS",
  368 |               staff: [],
  369 |             },
  370 |           ],
  371 |         },
  372 |       })
  373 |     }
  374 |     if (url.pathname.startsWith("/api/workload/")) {
  375 |       mutationMethods.push(method)
  376 |       if (onMutation) return onMutation(route)
  377 |       if (method === "DELETE") removed = true
  378 |       return route.fulfill({ json: { saved: true } })
  379 |     }
  380 |     return route.fulfill({ json: { notifications: [], unreadCount: 0 } })
  381 |   })
  382 |   return {
  383 |     reset: () => {
  384 |       removed = false
  385 |     },
  386 |     mutationMethods,
  387 |   }
  388 | }
  389 | 
  390 | async function chooseWorkloadAction(
  391 |   page: Page,
  392 |   name: string,
  393 |   action: string,
  394 |   activation = "Enter",
  395 | ) {
  396 |   const trigger = page.getByRole("button", {
  397 |     name: `More actions for ${name}`,
  398 |     exact: true,
  399 |   })
  400 |   await keyboardFocus(page, trigger)
  401 |   await page.keyboard.press("ArrowDown")
  402 |   const menu = page.getByRole("menu", { name: `Actions for ${name}` })
  403 |   const item = menu.getByRole("menuitem", { name: action, exact: true })
  404 |   await expect(menu).toBeVisible()
  405 |   await expect(item).toBeVisible()
  406 |   const box = await item.boundingBox()
  407 |   expect(box && box.width > 0 && box.height > 0).toBeTruthy()
  408 |   await expect(item).toBeEnabled()
  409 |   await keyboardFocus(page, item, "ArrowDown")
  410 |   await page.keyboard.press(activation)
  411 |   return trigger
  412 | }
  413 | 
  414 | test("PG-063 T020 keyboard controls and measured responsive layout", async ({
  415 |   context,
  416 | }) => {
  417 |   test.setTimeout(240_000)
  418 |   const failures: Error[] = []
  419 |   const widths = [390, 559, 560, 767, 768, 1440]
```