import { expect, type Page } from "@playwright/test"

const endpoint = "**/api/request-inbox/overview"
const main = (page: Page) =>
  page.getByRole("main", { name: "Request overview" })

export async function verifyPg058Metrics(page: Page) {
  for (const [variant, total, pending, review, active, legend] of [
    ["V038", 10, 3, 1, 1, ["30.0%", "10.0%", "10.0%", "50.0%"]],
    ["V039", 0, 0, 0, 0, []],
    ["V040", 3, 3, 0, 0, ["100.0%", "0.0%", "0.0%"]],
    ["V041", 3, 1, 0, 0, ["33.3%", "0.0%", "0.0%", "66.7%"]],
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
    const metrics = ui.getByRole("region", {
      name: "Department request figures",
    })
    for (const [name, value] of [
      ["View pending requests", pending],
      ["View requests under review", review],
      ["View active requests", active],
      ["View all requests", total],
    ] as const) {
      await expect
        .soft(
          metrics
            .getByRole("link", { name, exact: true })
            .getByText(String(value), { exact: true }),
          variant,
        )
        .toBeVisible()
    }
    const list = ui.getByRole("list").filter({ hasText: "Awaiting action" })
    if (total) {
      const other = total - pending - review - active
      const labels = [
        "Awaiting action",
        "Under review",
        "Active",
        ...(other ? ["Other statuses"] : []),
      ]
      const values = [pending, review, active, ...(other ? [other] : [])]
      await expect
        .soft(list.getByRole("listitem"), variant)
        .toHaveText(
          labels.map(
            (label, index) =>
              new RegExp(`${label}\\s*${values[index]}\\s*${legend[index]}`),
          ),
        )
      await expect
        .soft(
          ui.getByLabel(
            `Request distribution: ${labels.map((label, index) => `${label} ${values[index]}`).join(", ")}`,
          ),
          variant,
        )
        .toBeVisible()
    } else await expect.soft(list, variant).toHaveCount(0)
    await expect
      .soft(ui.getByRole("link", { name: "Review pending requests" }), variant)
      .toHaveCount(pending ? 1 : 0)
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
    const figures = ui.getByRole("region", {
      name: "Department request figures",
    })
    await expect(figures).toBeVisible()
    const table = ui.getByRole("table", { name: "Recent requests" })
    const panelGrid = ui
      .getByRole("region", { name: "Request distribution", exact: true })
      .locator("xpath=..")
    const cardColumns = await figures.evaluate(
      (node) => getComputedStyle(node).gridTemplateColumns.split(" ").length,
    )
    const panelColumns = await panelGrid.evaluate(
      (node) => getComputedStyle(node).gridTemplateColumns.split(" ").length,
    )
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
    console.log(
      JSON.stringify({ width, cardColumns, panelColumns, dimensions }),
    )
    expect.soft(dimensions.viewport).toBe(width)
    expect.soft(dimensions.root).toBeLessThanOrEqual(width)
    expect.soft(dimensions.wrapper).toBeGreaterThan(0)
    expect.soft(dimensions.overflow).toBe("auto")
    expect.soft(cardColumns).toBe(width < 1050 ? 2 : 4)
    expect.soft(panelColumns).toBe(width < 1024 ? 1 : 2)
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
        main(page).getByRole("region", { name: "Department request figures" }),
      ).toHaveAttribute("aria-busy", "true")
      release()
      await expect(main(page).getByRole("alert")).toContainText(
        "Synthetic overview problem",
      )
      for (const text of [
        "Request distribution is unavailable.",
        "Pending requests are unavailable.",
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
