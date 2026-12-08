# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: staff-workload\pg063.spec.ts >> PG-063 targeted assignment validation supporting checks
- Location: e2e\staff-workload\pg063.spec.ts:65:1

# Error details

```
AggregateError: Independent assignment validation
```

```
Error: V164: expect(locator).toBeFocused() failed

Locator:  getByRole('dialog', { name: 'Assign staff', exact: true }).getByRole('combobox', { name: 'Project', exact: true })
Expected: focused
Received: inactive
Timeout:  5000ms

Call log:
  - Expect "toBeFocused" getByRole('dialog', { name: 'Assign staff', exact: true }).getByRole('combobox', { name: 'Project', exact: true }) with timeout 5000ms
  - waiting for getByRole('dialog', { name: 'Assign staff', exact: true }).getByRole('combobox', { name: 'Project', exact: true })
    14 × locator resolved to <button dir="ltr" type="button" role="combobox" data-state="closed" data-placeholder="" aria-required="true" aria-label="Project" aria-expanded="false" aria-autocomplete="none" class="flex items-center justify-between gap-2 whitespace-nowrap border [body[data-internal-controls=true]_&]:shadow-none ring-offset-background focus:outline-none focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50 [&>span]:min-w-0 w-full min-w-0 rounded-lg border-[color:var(--portal-border,#e1e4ea)] b…>…</button>
       - unexpected value "inactive"

```

# Test source

```ts
  300 |     })
  301 |     const page = await context.newPage()
  302 |     page.setDefaultTimeout(3500)
  303 |     let release!: () => void
  304 |     const held = new Promise<void>((resolve) => {
  305 |       release = resolve
  306 |     })
  307 |     const writes: unknown[] = []
  308 |     try {
  309 |       await test.step(id, async () => {
  310 |         await workloadKeyboardFixture(page, async (route) => {
  311 |           writes.push(route.request().postDataJSON())
  312 |           if (id === "V168" && writes.length === 1) {
  313 |             await held
  314 |             return route.fulfill({
  315 |               status: 409,
  316 |               json: { error: "Synthetic capacity conflict" },
  317 |             })
  318 |           }
  319 |           return route.fulfill({ json: { saved: true } })
  320 |         })
  321 |         await page.goto("/staff-workload", { timeout: 45_000 })
  322 |         // Pointer setup opens the real dialog. Only downstream keyboard predicates are scored here.
  323 |         await page
  324 |           .getByRole("button", { name: "More actions for Alice" })
  325 |           .click()
  326 |         await page.getByRole("menuitem", { name: "Edit capacity" }).click()
  327 |         const dialog = page.getByRole("dialog", {
  328 |           name: "Edit weekly capacity",
  329 |         })
  330 |         const scheduled = dialog.locator('input[name="scheduledHours"]')
  331 |         const timeOff = dialog.locator('input[name="timeOffHours"]')
  332 |         const save = dialog.getByRole("button", { name: "Save capacity" })
  333 |         async function type(field: Locator, value: string) {
  334 |           await keyboardFocus(page, field)
  335 |           await page.keyboard.press("Control+a")
  336 |           await page.keyboard.type(value)
  337 |         }
  338 |         async function submit() {
  339 |           await keyboardFocus(page, save)
  340 |           await page.keyboard.press("Enter")
  341 |         }
  342 |         await type(scheduled, id === "V163" ? "8" : "36")
  343 |         await type(timeOff, id === "V163" ? "9" : "4")
  344 |         await submit()
  345 |         if (id !== "V168") {
  346 |           const invalid = timeOff
  347 |           await expect(invalid).toBeFocused()
  348 |           expect(
  349 |             await invalid.evaluate(
  350 |               (input: HTMLInputElement) => input.validity.rangeOverflow,
  351 |             ),
  352 |           ).toBe(true)
  353 |           await expect(dialog.locator("[data-field-error]")).toBeVisible()
  354 |           expect(writes).toEqual([])
  355 |           return
  356 |         }
  357 |         await expect.poll(() => writes.length).toBe(1)
  358 |         await expect(
  359 |           dialog.getByRole("button", { name: "Saving…" }),
  360 |         ).toBeDisabled()
  361 |         release()
  362 |         await expect(dialog.getByRole("alert")).toHaveText(
  363 |           "Synthetic capacity conflict",
  364 |         )
  365 |         await expect(scheduled).toHaveValue("36")
  366 |         await expect(timeOff).toHaveValue("4")
  367 |         await submit()
  368 |         await expect(dialog).toHaveCount(0)
  369 |         expect(writes).toEqual(
  370 |           Array(2).fill({
  371 |             employeeId: "alice",
  372 |             week,
  373 |             scheduledHours: 36,
  374 |             timeOffHours: 4,
  375 |           }),
  376 |         )
  377 |       })
  378 |       console.log(`PG-063 supporting ${id} verified`)
  379 |     } catch (error) {
  380 |       failures.push(laneFailure(id, error))
  381 |     } finally {
  382 |       release()
  383 |       await context.close()
  384 |     }
  385 |   }
  386 |   if (failures.length)
  387 |     throw new AggregateError(failures, "Independent capacity dialog checks")
  388 | })
  389 | 
  390 | async function keyboardFocus(page: Page, target: Locator, key = "Tab") {
  391 |   for (let index = 0; index < 100; index += 1) {
  392 |     if (await target.evaluate((element) => element === document.activeElement))
  393 |       return
  394 |     await page.keyboard.press(key)
  395 |   }
  396 |   await expect(target).toBeFocused()
  397 | }
  398 | 
  399 | function laneFailure(id: string, error: unknown) {
> 400 |   return new Error(
      |          ^ Error: V164: expect(locator).toBeFocused() failed
  401 |     `${id}: ${error instanceof Error ? error.message : String(error)}`,
  402 |     { cause: error },
  403 |   )
  404 | }
  405 | 
  406 | async function workloadKeyboardFixture(
  407 |   page: Page,
  408 |   onMutation?: (route: Route) => Promise<void>,
  409 | ) {
  410 |   const alice = employee("Alice", "ACTIVE", recorded(40, 8), 10)
  411 |   const bea = employee("Bea", "ACTIVE", recorded(20), undefined)
  412 |   let removed = false
  413 |   const mutationMethods: string[] = []
  414 |   await page.addInitScript(() =>
  415 |     sessionStorage.setItem("nexus.auth.token", "pg063-synthetic"),
  416 |   )
  417 |   await page.clock.setFixedTime(new Date(`${week}T08:00:00Z`))
  418 |   await page.route("**/api/**", async (route) => {
  419 |     const url = new URL(route.request().url())
  420 |     const method = route.request().method()
  421 |     if (url.pathname === "/api/auth/me")
  422 |       return route.fulfill({ json: { user: head } })
  423 |     if (url.pathname === "/api/auth/settings")
  424 |       return route.fulfill({
  425 |         json: {
  426 |           preferences: {
  427 |             ...defaultPreferences,
  428 |             appearance: regressionAppearance,
  429 |           },
  430 |           sessions: [],
  431 |         },
  432 |       })
  433 |     if (url.pathname === "/api/workload") {
  434 |       return route.fulfill({
  435 |         json: {
  436 |           department,
  437 |           week: url.searchParams.get("week"),
  438 |           staff: [
  439 |             { ...alice, assignments: removed ? [] : alice.assignments },
  440 |             bea,
  441 |           ],
  442 |           projects: [
  443 |             {
  444 |               id: "planning-project",
  445 |               name: "Planning Project",
  446 |               requestId: "request-1",
  447 |               request: null,
  448 |               status: "IN_PROGRESS",
  449 |               staff: [],
  450 |             },
  451 |           ],
  452 |         },
  453 |       })
  454 |     }
  455 |     if (url.pathname.startsWith("/api/workload/")) {
  456 |       mutationMethods.push(method)
  457 |       if (onMutation) return onMutation(route)
  458 |       if (method === "DELETE") removed = true
  459 |       return route.fulfill({ json: { saved: true } })
  460 |     }
  461 |     return route.fulfill({ json: { notifications: [], unreadCount: 0 } })
  462 |   })
  463 |   return {
  464 |     reset: () => {
  465 |       removed = false
  466 |     },
  467 |     mutationMethods,
  468 |   }
  469 | }
  470 | 
  471 | async function chooseWorkloadAction(
  472 |   page: Page,
  473 |   name: string,
  474 |   action: string,
  475 |   activation = "Enter",
  476 | ) {
  477 |   const trigger = page.getByRole("button", {
  478 |     name: `More actions for ${name}`,
  479 |     exact: true,
  480 |   })
  481 |   await keyboardFocus(page, trigger)
  482 |   await page.keyboard.press("ArrowDown")
  483 |   const menu = page.getByRole("menu", { name: `Actions for ${name}` })
  484 |   const item = menu.getByRole("menuitem", { name: action, exact: true })
  485 |   await expect(menu).toBeVisible()
  486 |   await expect(item).toBeVisible()
  487 |   const box = await item.boundingBox()
  488 |   expect(box && box.width > 0 && box.height > 0).toBeTruthy()
  489 |   await expect(item).toBeEnabled()
  490 |   await keyboardFocus(page, item, "ArrowDown")
  491 |   await page.keyboard.press(activation)
  492 |   return trigger
  493 | }
  494 | 
  495 | test("PG-063 T020 keyboard controls and measured responsive layout", async ({
  496 |   context,
  497 | }) => {
  498 |   test.setTimeout(240_000)
  499 |   const failures: Error[] = []
  500 |   const widths = [390, 559, 560, 767, 768, 1440]
```