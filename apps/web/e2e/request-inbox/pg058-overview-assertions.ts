import { expect, type Page } from "@playwright/test"

const endpoint = "**/api/request-inbox/overview"
const main = (page: Page) =>
  page.getByRole("main", { name: "Request overview" })

export async function verifyPg058Metrics(page: Page) {
  for (const [variant, total, pending, review, active, legend] of [
    ["V038", 10, 3, 1, 1, ["30.0%", "10.0%", "10.0%", "0.0%", "0.0%", "50.0%"]],
    ["V039", 0, 0, 0, 0, []],
    ["V040", 3, 3, 0, 0, ["100.0%", "0.0%", "0.0%", "0.0%", "0.0%"]],
    ["V041", 3, 1, 0, 0, ["33.3%", "0.0%", "0.0%", "0.0%", "0.0%", "66.7%"]],
  ] as const) {
    await page.route(endpoint, (route) =>
      route.fulfill({
        json: {
          department: { id: "pg058", name: "Synthetic" },
          total,
          recentRequests: [],
          statusCounts: {
            SUBMITTED: pending,
            UNDER_REVIEW: review,
            ACTIVATED: active,
          },
        },
      }),
    )
    await page.goto("/request-inbox/overview")
    const ui = main(page)
    const queue = ui.getByRole("region", { name: "Request queue" })
    await expect
      .soft(queue.getByText(String(total), { exact: true }).first(), variant)
      .toBeVisible()
    const list = queue.getByRole("list")
    if (total) {
      const other = total - pending - review - active
      const labels = [
        "Awaiting action",
        "Under review",
        "Active",
        "Concluded",
        "Cancelled",
        ...(other ? ["Other statuses"] : []),
      ]
      const values = [pending, review, active, 0, 0, ...(other ? [other] : [])]
      await expect
        .soft(list.getByRole("listitem"), variant)
        .toHaveText(
          labels.map(
            (label, index) =>
              new RegExp(`${label}\\s*${values[index]}\\s*${legend[index]}`),
          ),
        )
    } else await expect.soft(list, variant).toHaveCount(0)
    await expect
      .soft(queue.getByRole("link", { name: /^Awaiting action,/ }), variant)
      .toHaveCount(total ? 1 : 0)
  }
}

export async function verifyPg058Responsive(
  page: Page,
  originalWidth: number,
  row: object,
) {
  await page.route(endpoint, (route) =>
    route.fulfill({
      json: {
        department: { id: "pg058-responsive", name: "Synthetic" },
        total: 1,
        statusCounts: { SUBMITTED: 1 },
        recentRequests: [
          { ...row, service: { id: "synthetic", name: "Unbroken".repeat(28) } },
        ],
      },
    }),
  )
  await page.goto("/request-inbox/overview")
  const widths =
    originalWidth === 390
      ? [390, 559, 560, 561, 1023]
      : [1024, 1025, 1049, 1050, 1051, 1440]
  for (const width of widths) {
    await page.setViewportSize({ width, height: 920 })
    const ui = main(page)
    const queue = ui.getByRole("region", { name: "Request queue" })
    await expect(queue).toBeVisible()
    const table = ui.getByRole("table", { name: "Recent requests" })
    await expect(table).toBeVisible()
    const queueBox = (await queue.boundingBox())!
    const ledgerBox = (await table.boundingBox())!
    const dimensions = await table.evaluate((node) => {
      const wrapper = node.parentElement!
      return {
        viewport: innerWidth,
        root: document.documentElement.scrollWidth,
        wrapper: wrapper.clientWidth,
        content: wrapper.scrollWidth,
        overflow: getComputedStyle(wrapper).overflowX,
      }
    })
    expect.soft(dimensions.viewport).toBe(width)
    expect.soft(dimensions.root).toBeLessThanOrEqual(width)
    expect.soft(dimensions.wrapper).toBeGreaterThan(0)
    expect.soft(dimensions.content).toBeLessThanOrEqual(dimensions.wrapper)
    expect.soft(dimensions.overflow).toBe("auto")
    if (width >= 1024)
      expect
        .soft(queueBox.x)
        .toBeGreaterThanOrEqual(ledgerBox.x + ledgerBox.width)
    else
      expect
        .soft(queueBox.y)
        .toBeGreaterThanOrEqual(ledgerBox.y + ledgerBox.height)
    const action = table.getByRole("link").first()
    await expect.soft(action).toBeVisible()
    for (let step = 0; step < 100; step++) {
      if (await action.evaluate((node) => node === document.activeElement))
        break
      await page.keyboard.press("Tab")
    }
    await expect.soft(action).toBeFocused()
  }
}

export async function verifyPg058Refresh(page: Page, row: object) {
  for (const status of [503, 403]) {
    let phase = "hold"
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route(endpoint, async (route) => {
      if (phase === "hold") {
        await gate
        return route.fulfill({
          status,
          json: { error: "Synthetic overview problem" },
        })
      }
      if (phase === "error")
        return route.fulfill({
          status,
          json: { error: "Synthetic overview problem" },
        })
      return route.fulfill({
        json: {
          department: { id: "recovered", name: "Recovered QA" },
          total: phase === "nonempty" ? 1 : 0,
          statusCounts: phase === "nonempty" ? { SUBMITTED: 1 } : {},
          recentRequests: phase === "nonempty" ? [row] : [],
        },
      })
    })
    try {
      await page.goto("/request-inbox/overview")
      await expect(
        main(page).getByRole("region", { name: "Request queue" }),
      ).toHaveAttribute("aria-busy", "true")
      release()
      await expect(main(page).getByRole("alert")).toContainText(
        "Synthetic overview problem",
      )
      for (const text of [
        "Request counts are unavailable.",
        "Recent requests are unavailable.",
      ])
        await expect.soft(main(page).getByText(text)).toBeVisible()
      phase = "recovered"
      await main(page).getByRole("button", { name: "Try again" }).click()
      await expect(
        main(page).getByText("Recovered QA Department"),
      ).toBeVisible()
      await expect(
        main(page).getByRole("table", { name: "Recent requests" }),
      ).toHaveCount(0)
      phase = "nonempty"
      await page.evaluate(() =>
        window.dispatchEvent(new Event("nexus:data-changed")),
      )
      await expect(
        main(page).getByRole("table", { name: "Recent requests" }),
      ).toBeVisible()
      phase = "error"
      await page.evaluate(() =>
        window.dispatchEvent(new Event("nexus:data-changed")),
      )
      await expect(main(page).getByRole("alert")).toContainText(
        "Synthetic overview problem",
      )
      await expect(
        main(page).getByRole("table", { name: "Recent requests" }),
      ).toHaveCount(0)
      phase = "recovered"
      await main(page).getByRole("button", { name: "Try again" }).click()
      await expect(main(page).getByRole("alert")).toHaveCount(0)
    } finally {
      release()
    }
  }
}
