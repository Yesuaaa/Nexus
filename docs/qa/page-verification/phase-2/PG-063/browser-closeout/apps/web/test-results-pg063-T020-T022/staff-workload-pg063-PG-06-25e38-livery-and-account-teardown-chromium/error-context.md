# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: staff-workload\pg063.spec.ts >> PG-063 T021 real cancellation, obsolete delivery and account teardown
- Location: e2e\staff-workload\pg063.spec.ts:306:1

# Error details

```
AggregateError: Independent PG-063 T021 lanes failed
```

```
Error: V157
```

```
Error: V158
```

```
Error: V159
```

```
Error: V160
```

# Test source

```ts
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
  402 |           await expect(table.getByText("Current Staff", { exact: true })).toBeVisible()
  403 |           const delivered = tab.waitForResponse((response) => new URL(response.url()).searchParams.get("week") === middle)
  404 |           release()
  405 |           const response = await delivered
  406 |           expect(response.status()).toBe(obsoleteStatus)
  407 |           expect(await response.finished()).toBeNull()
  408 |           expect(await response.json()).toHaveProperty(obsoleteStatus === 200 ? "staff" : "error")
  409 |         }
  410 |         await expect(opener()).toHaveAccessibleName(/November 23, 2026/)
  411 |         await expect(table.getByText("Current Staff", { exact: true })).toBeVisible()
  412 |         await expect(table.getByText("Obsolete Employee", { exact: true })).toHaveCount(0)
  413 |         await expect(tab.getByText("Obsolete error", { exact: true })).toHaveCount(0)
  414 |       })
> 415 |     } catch (error) { failures.push(new Error(id, { cause: error })) }
      |                                     ^ Error: V160
  416 |     finally { release(); await tab.close() }
  417 |   }
  418 |   if (failures.length) throw new AggregateError(failures, "Independent PG-063 T021 lanes failed")
  419 | })
  420 | 
  421 | test("PG-063 T006 shows department-wide workload metrics", async ({ page }) => {
  422 |   let staff: WorkloadStaff[] = cohort
  423 |   await page.clock.setFixedTime(new Date(`${week}T08:00:00Z`))
  424 |   await page.addInitScript(() =>
  425 |     sessionStorage.setItem("nexus.auth.token", "pg063-synthetic"),
  426 |   )
  427 |   await page.route("**/api/**", (route) => {
  428 |     const path = new URL(route.request().url()).pathname
  429 |     if (path === "/api/auth/me") return route.fulfill({ json: { user: head } })
  430 |     if (path === "/api/auth/settings")
  431 |       return route.fulfill({
  432 |         json: {
  433 |           preferences: {
  434 |             ...defaultPreferences,
  435 |             appearance: regressionAppearance,
  436 |           },
  437 |           sessions: [],
  438 |         },
  439 |       })
  440 |     if (path === "/api/workload")
  441 |       return route.fulfill({
  442 |         json: { department, week, staff, projects: [] },
  443 |       })
  444 |     return route.fulfill({ json: { notifications: [], unreadCount: 0 } })
  445 |   })
  446 |   const cards = page.getByRole("region", { name: "Staff workload overview" })
  447 |   const meter = cards.getByRole("progressbar", {
  448 |     name: "Assigned hours against capacity",
  449 |   })
  450 |   const table = page.getByRole("region", { name: "Staff workload table" })
  451 |   async function load(rows: WorkloadStaff[]) {
  452 |     staff = rows
  453 |     const response = page.waitForResponse(
  454 |       (candidate) =>
  455 |         new URL(candidate.url()).pathname === "/api/workload" &&
  456 |         candidate.status() === 200,
  457 |     )
  458 |     await page.goto("/staff-workload")
  459 |     await response
  460 |     await expect(cards).toHaveAttribute("aria-busy", "false")
  461 |   }
  462 |   async function exactCards(expected: readonly [string, string, string][]) {
  463 |     await expect(cards.getByRole("article")).toHaveCount(expected.length)
  464 |     for (const [name, value, caption] of expected) {
  465 |       const card = cards.getByRole("article").filter({
  466 |         has: page.getByRole("heading", { name, exact: true }),
  467 |       })
  468 |       await expect(card.getByText(value, { exact: true })).toBeVisible()
  469 |       await expect(card.getByText(caption, { exact: true })).toBeVisible()
  470 |     }
  471 |   }
  472 |   const weighted = (total: string): [string, string, string][] => [
  473 |     ["Total Staff", total, "Staff in your department"],
  474 |     ["Available", "1", "20% of active staff"],
  475 |     ["Avg. Utilization", "62%", "32h assigned / 52h capacity"],
  476 |     ["Overloaded", "1", "20% of active staff"],
  477 |   ]
  478 |   await test.step("V062 weighted eligible population and exact card data", async () => {
  479 |     await load(cohort)
  480 |     await exactCards(weighted("7"))
  481 |     await expect(cards).toContainText("Total Staff")
  482 |     await expect(cards).toContainText("7")
  483 |     await expect(
  484 |       cards.getByText("20% of active staff", { exact: true }),
  485 |     ).toHaveCount(2)
  486 |     await expect(cards.getByText("62%", { exact: true })).toBeVisible()
  487 |     await expect(
  488 |       cards.getByText("32h assigned / 52h capacity", { exact: true }),
  489 |     ).toBeVisible()
  490 |     await expect(meter).toHaveAttribute("aria-valuenow", "32")
  491 |     await expect(meter).toHaveAttribute("aria-valuemax", "52")
  492 |   })
  493 |   await test.step("V063 empty cohort", async () => {
  494 |     await load([])
  495 |     await exactCards([
  496 |       ["Total Staff", "0", "No staff yet"],
  497 |       ["Available", "0", "No active staff"],
  498 |       ["Avg. Utilization", "—", "Record capacity to calculate"],
  499 |       ["Overloaded", "0", "Within recorded capacity"],
  500 |     ])
  501 |     await expect(cards.getByText("No staff yet", { exact: true })).toBeVisible()
  502 |     await expect(
  503 |       cards.getByText("Record capacity to calculate", { exact: true }),
  504 |     ).toBeVisible()
  505 |     await expect(cards.getByText("—", { exact: true })).toBeVisible()
  506 |     await expect(meter).toHaveAttribute("aria-valuemax", "0")
  507 |   })
  508 |   await test.step("V064 zero capacity with overload", async () => {
  509 |     await load([cohort[2]])
  510 |     await exactCards([
  511 |       ["Total Staff", "1", "Staff in your department"],
  512 |       ["Available", "0", "0% of active staff"],
  513 |       ["Avg. Utilization", "—", "4h assigned / 0h capacity"],
  514 |       ["Overloaded", "1", "100% of active staff"],
  515 |     ])
```