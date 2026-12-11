import { once } from "node:events"
import { createServer } from "node:http"
import { expect, test } from "@playwright/test"
import { accountFor } from "../regression-support"
import {
  apiPath,
  findRow,
  history,
  openRow,
  payload,
  readPattern,
  routePath,
  row,
  user,
} from "./pg059-history-support"

test("PG-059-T020 exact loaded deep links and keyed remount", async ({
  page,
}) => {
  await user(page)
  await page.route(readPattern, (route) =>
    route.fulfill({ json: payload([row("own-first"), row("own-second")], 12) }),
  )
  for (const [variant, query, id] of [
    ["V056", "?request=own-first", "own-first"],
    ["V057", "?request=foreign", ""],
    ["V057", "?request=off-page", ""],
    ["V058", "?request=own-first&request=own-second", ""],
  ]) {
    await test.step(variant, async () => {
      await page.goto(routePath + query)
      await expect(findRow(page, "own-first")).toBeVisible()
      const dialog = page.getByRole("dialog")
      if (id) {
        await expect(dialog).toContainText(`Goal ${id}`)
        await dialog.getByRole("button", { name: "Close", exact: true }).click()
        await expect(dialog).toHaveCount(0)
        await page.evaluate(() =>
          window.dispatchEvent(new Event("nexus:data-changed")),
        )
        await expect(dialog).toHaveCount(0)
      } else await expect(dialog).toHaveCount(0)
    })
  }
  await page.goto(routePath + "?request=own-first")
  await expect(page.getByRole("dialog")).toContainText("Goal own-first")
  await page.goto(routePath + "?request=own-second")
  await expect(page.getByRole("dialog")).toContainText("Goal own-second")
  await page.goto(routePath + "?request=foreign")
  await expect(findRow(page, "own-first")).toBeVisible()
  await expect(page.getByRole("dialog")).toHaveCount(0)
})

test("PG-059-T022 measured layout and native keyboard controls", async ({
  page,
}) => {
  test.setTimeout(60_000)
  await user(page)
  await page.route(readPattern, (route) =>
    route.fulfill({
      json: payload([
        row("long", {
          service: { id: "service", name: "Unbroken".repeat(22) },
        }),
      ]),
    }),
  )
  await page.goto(routePath)
  const region = history(page).getByRole("region", {
    name: "Your service requests",
  })
  for (const width of [390, 767, 768, 899, 900, 901, 1440]) {
    await test.step(`V064 ${width}px`, async () => {
      await page.setViewportSize({ width, height: 900 })
      const geometry = await region.evaluate((node) => ({
        viewport: innerWidth,
        root: document.documentElement.scrollWidth,
        region: node.clientWidth,
        width: node.querySelector("table")!.getBoundingClientRect().width,
        overflow: getComputedStyle(node).overflowX,
      }))
      const overview = history(page).getByLabel("Your request overview")
      const columns = await overview.evaluate(
        (node) => getComputedStyle(node).gridTemplateColumns.split(" ").length,
      )
      console.log(JSON.stringify({ variant: "V064", width, geometry, columns }))
      expect.soft(geometry.viewport).toBe(width)
      expect.soft(geometry.root).toBeLessThanOrEqual(width)
      expect.soft(geometry.width).toBeGreaterThanOrEqual(760)
      expect.soft(geometry.overflow).toBe("auto")
      expect.soft(columns).toBe(width < 640 ? 1 : 2)
      const opener = findRow(page, "long").getByRole("button", {
        name: /More actions/,
      })
      // Resizing can leave focus on a now-clipped control. Re-enter by
      // keyboard at each width so the browser scrolls the actual opener.
      if (await opener.evaluate((node) => node === document.activeElement))
        await page.keyboard.press("Shift+Tab")
      for (
        let step = 0;
        step < 75 &&
        !(await opener.evaluate((node) => node === document.activeElement));
        step++
      )
        await page.keyboard.press("Tab")
      await expect.soft(opener).toBeFocused()
      if (
        !(await opener.evaluate((element) => {
          const bounds = element.getBoundingClientRect()
          const container = element
            .closest('[role="region"]')
            ?.getBoundingClientRect()
          return (
            !container ||
            (bounds.left >= container.left && bounds.right <= container.right)
          )
        }))
      ) {
        for (
          let step = 0;
          step < 75 &&
          !(await region.evaluate((node) => node === document.activeElement));
          step++
        )
          await page.keyboard.press("Shift+Tab")
        await expect(region).toBeFocused()
        for (let step = 0; step < 20; step++)
          await page.keyboard.press("ArrowRight")
        for (
          let step = 0;
          step < 75 &&
          !(await opener.evaluate((node) => node === document.activeElement));
          step++
        )
          await page.keyboard.press("Tab")
      }
      await expect(opener).toBeFocused()
      await expect(opener).toBeInViewport()
      if (width !== 390 && width !== 1440) return
      await page.keyboard.press("Enter")
      await expect(
        page.getByRole("menuitem", { name: "View request" }),
      ).toBeVisible()
      await page.keyboard.press("ArrowDown")
      await page.keyboard.press("Home")
      const capturedOpener = await opener.elementHandle()
      await page.keyboard.press("Enter")
      await expect(page.getByRole("dialog")).toContainText("Goal long")
      await page.keyboard.press("Escape")
      await expect(page.getByRole("dialog")).toHaveCount(0)
      const restoration = await capturedOpener.evaluate((element) => ({
        connected: Boolean(element?.isConnected),
        restored: element === document.activeElement,
      }))
      if (restoration.connected)
        await expect
          .poll(() =>
            capturedOpener.evaluate(
              (element) => element === document.activeElement,
            ),
          )
          .toBe(true)
      await capturedOpener.dispose()
      console.log(JSON.stringify({ variant: "V065", width, restoration }))
      await page.keyboard.press("Tab")
      expect(
        await page.evaluate(() => document.activeElement !== document.body),
      ).toBe(true)
      let writes = 0
      const watch = (request: import("@playwright/test").Request) => {
        if (
          request.method() === "POST" &&
          new URL(request.url()).pathname.endsWith("/cancel")
        )
          writes++
      }
      page.on("request", watch)
      try {
        for (
          let step = 0;
          step < 75 &&
          !(await opener.evaluate((node) => node === document.activeElement));
          step++
        )
          await page.keyboard.press("Tab")
        await expect(opener).toBeFocused()
        await page.keyboard.press("Enter")
        const cancel = page.getByRole("menuitem", {
          name: "Cancel request",
          exact: true,
        })
        await expect(cancel).toBeVisible()
        for (
          let step = 0;
          step < 6 &&
          !(await cancel.evaluate((node) => node === document.activeElement));
          step++
        )
          await page.keyboard.press("ArrowDown")
        await expect(cancel).toBeFocused()
        await page.keyboard.press("Enter")
        await expect(page.getByRole("dialog")).toContainText(
          "Cancel this request?",
        )
        await page.keyboard.press("Escape")
        await expect(page.getByRole("dialog")).toHaveCount(0)
        expect(writes).toBe(0)
      } finally {
        page.off("request", watch)
      }
    })
  }
})

test("PG-059-T024 search preview, transport, delivered stale response and account teardown", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(60_000)
  await user(page)
  const previous = row("old")
  const current = row("current")
  const calls: { search: string; page: number }[] = []
  let firstHeld = false
  let release!: () => void
  const barrier = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.addInitScript(() => {
    const original = window.fetch.bind(window)
    window.fetch = async (input, init) => {
      const url = new URL(
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.href
            : input.url,
        location.href,
      )
      if (
        url.pathname !== "/api/client/service-requests" ||
        url.searchParams.get("search") !== "old"
      )
        return original(input, init)
      const response = await original(input, { ...init, signal: undefined })
      await response.clone().json()
      document.documentElement.dataset.pg059Delivered = "true"
      return response
    }
  })
  await page.route(readPattern, async (route) => {
    const params = new URL(route.request().url()).searchParams
    const q = params.get("search") ?? ""
    const pageNumber = Number(params.get("page"))
    calls.push({ search: q, page: pageNumber })
    if (q === "old") {
      firstHeld = true
      await barrier
      return route.fulfill({ json: payload([previous], 5) })
    }
    return route.fulfill({
      json:
        q === "current"
          ? payload([current])
          : payload([previous, current], 12, pageNumber),
    })
  })
  try {
    await page.goto(routePath)
    const search = page.getByRole("searchbox", {
      name: "Search service requests",
    })
    await expect(findRow(page, "old")).toBeVisible()
    await page.getByRole("button", { name: "Next page", exact: true }).click()
    await expect(page.getByText("Showing 11–12 of 12")).toBeVisible()
    await search.fill(" old ")
    await expect(findRow(page, "current")).toHaveCount(0)
    await expect.poll(() => firstHeld).toBe(true)
    await search.fill(" current ")
    await expect(findRow(page, "current")).toBeVisible()
    await openRow(page, "current")
    await expect(page.getByRole("dialog")).toContainText("Goal current")
    release()
    await expect(page.locator("html")).toHaveAttribute(
      "data-pg059-delivered",
      "true",
    )
    await expect(findRow(page, "old")).toHaveCount(0)
    await expect(findRow(page, "current")).toBeVisible()
    await expect(page.getByRole("dialog")).toContainText("Goal current")
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Close", exact: true })
      .click()
    await expect(
      history(page)
        .getByLabel("Your request overview")
        .getByText("05", { exact: true }),
    ).toHaveCount(0)
    await expect(page.getByText("Showing 1–1 of 1")).toBeVisible()
    expect(calls).toContainEqual({ search: "old", page: 1 })
    expect(calls).toContainEqual({ search: "current", page: 1 })
  } finally {
    release()
  }

  await test.step("V071 actual Chromium transport cancellation", async () => {
    const context = await browser.newContext({ baseURL })
    const transport = await context.newPage()
    let held = false
    const server = createServer((request, response) => {
      const url = new URL(request.url ?? "/", "http://127.0.0.1:31886")
      if (url.pathname !== apiPath) {
        response.writeHead(404).end()
        return
      }
      if (url.searchParams.get("search") === "old") {
        held = true
        return
      }
      response
        .writeHead(200, { "content-type": "application/json" })
        .end(JSON.stringify(payload([current])))
    })
    server.listen(31886, "127.0.0.1")
    await once(server, "listening")
    try {
      await user(transport)
      await transport.route(readPattern, (route) => route.continue())
      const cdp = await context.newCDPSession(transport)
      await cdp.send("Network.enable")
      let oldId = ""
      const cancelled: string[] = []
      cdp.on("Network.requestWillBeSent", ({ requestId, request }) => {
        const url = new URL(request.url)
        if (
          url.pathname === apiPath &&
          url.searchParams.get("search") === "old"
        )
          oldId = requestId
      })
      cdp.on("Network.loadingFailed", (event) => {
        if (
          event.requestId === oldId &&
          (event.canceled || /abort|cancel/i.test(event.errorText))
        )
          cancelled.push(event.requestId)
      })
      await transport.goto(routePath)
      const search = transport.getByRole("searchbox", {
        name: "Search service requests",
      })
      await search.fill("old")
      await expect.poll(() => held).toBe(true)
      await search.fill("current")
      await expect(findRow(transport, "current")).toBeVisible()
      await expect.poll(() => cancelled).toContain(oldId)
      console.log(JSON.stringify({ variant: "V071", oldId, cancelled }))
    } finally {
      await context.close()
      server.closeAllConnections()
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  })

  await test.step("V073 account replacement clears prior rows and drawer", async () => {
    let replace = false
    await page.route("**/api/auth/me", (route) =>
      route.fulfill({
        json: {
          user: accountFor("USER", {
            id: replace ? "replacement" : "original",
          }),
        },
      }),
    )
    await page.route(readPattern, (route) =>
      route.fulfill({
        json: payload([row(replace ? "replacement" : "original")]),
      }),
    )
    await page.goto(routePath + "?request=original")
    await expect(page.getByRole("dialog")).toContainText("Goal original")
    replace = true
    await page.evaluate(() =>
      window.dispatchEvent(new Event("nexus:account-updated")),
    )
    await expect(findRow(page, "replacement")).toBeVisible()
    await expect(findRow(page, "original")).toHaveCount(0)
    await expect(page.getByRole("dialog")).toHaveCount(0)
  })
})
