import { expect, test } from "@playwright/test"

test("homepage projects panel expands before revealing the projects hero", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  let releaseProjects = () => {}
  const projectsReady = new Promise<void>((resolve) => {
    releaseProjects = resolve
  })
  await page.route("**/explore/projects?*", async (route) => {
    await projectsReady
    await route.continue()
  })
  await page.goto("/")
  await expect(
    page.getByRole("status", { name: "Loading EXP Digital Solutions" }),
  ).toHaveCount(0)
  const link = page.getByRole("link", { name: "Explore projects", exact: true })
  const sourceStats = page.locator(
    "[data-projects-hero-origin] [data-projects-hero-stats]",
  )
  const values = sourceStats.locator("[data-stat-value]")
  const finalValues = await sourceStats.locator(".sr-only").allTextContents()
  await expect
    .poll(() => values.allTextContents())
    .toEqual(finalValues.map((value) => value.trim()))
  const before = await values.allTextContents()
  const initialWidth = (await link.boundingBox())!.width
  const panel = page.locator("[data-projects-hero-moving-panel]")
  try {
    await link.click()
    await expect(panel).toBeAttached()
    await expect(
      page.locator("[data-projects-hero-moving-content]"),
    ).toContainText("Explore projects")
    await expect(
      page.locator("[data-projects-hero-overlay] [data-stat-value]"),
    ).toHaveText(before)
  } finally {
    releaseProjects()
  }
  await expect
    .poll(async () => (await panel.boundingBox())?.width ?? 0)
    .toBeGreaterThan(initialWidth + 20)
  await expect(page).toHaveURL("/explore/projects")
  await expect(panel).toHaveCount(0)
  await expect(page.locator("[data-projects-hero-destination]")).toBeVisible()
  await expect(
    page.locator("[data-projects-hero-destination] [data-stat-value]"),
  ).toHaveText(before)
})

test("hover reveals a blue overlay above the project image", async ({
  page,
}) => {
  await page.goto("/explore/projects")
  const card = page.locator("article").filter({ hasText: "Jollybee" })
  await card.scrollIntoViewIfNeeded()
  await card.hover()
  const overlay = card.locator('div[aria-hidden="true"]')
  await expect(overlay).toHaveCSS("opacity", "1")
  await expect(overlay).toHaveCSS("background-color", "rgba(16, 43, 107, 0.6)")
  await expect(overlay).toHaveCSS("z-index", "10")
})

test("project cards navigate without an expanding reveal", async ({ page }) => {
  await page.goto("/explore/projects")
  await page
    .getByRole("link", { name: "View Jollybee project details" })
    .click()
  await expect(page).toHaveURL(/\/explore\/projects\/jollybee$/)
  await expect(page.locator("#module-reveal-mask")).toHaveCount(0)
  await expect(page.getByRole("heading", { name: "Jollybee" })).toBeVisible()
  await page.getByRole("link", { name: "Go Back" }).click()
  await expect(page).toHaveURL(/\/explore\/projects$/)
  await expect(page.locator("#module-reveal-mask")).toHaveCount(0)
})

test("a direct project detail visit loads the shell and gallery styles", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 900 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/explore/projects/jollybee")

  await expect(page.getByRole("main")).toHaveCSS("width", "1360px")
  const skipLink = page.getByRole("link", { name: "Skip to content" })
  await expect(skipLink).not.toBeInViewport()
  await page.keyboard.press("Tab")
  await expect(skipLink).toBeFocused()
  await expect(skipLink).toBeInViewport()

  const gallery = page.getByRole("group", { name: "Project images" })
  const grid = gallery.locator(":scope > span")
  await expect(grid).toHaveCSS("display", "grid")
  await expect(grid).toHaveCSS("column-gap", "12px")
  await expect(grid).toHaveCSS("grid-template-areas", '"a a b"')

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(grid).toHaveCSS("column-gap", "6px")
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  )
})

test("project text and cards fade up on their first viewport entry", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 600 })
  const heading = page.getByRole("heading", {
    name: "Selected projects",
    exact: true,
  })
  const card = page.locator("article").filter({ hasText: "Jollybee" })

  for (const target of [heading, card]) {
    await page.goto("/explore/projects")
    await expect(target).not.toBeInViewport()
    await expect(target).toHaveCSS("opacity", "0")
    const animated = await target.evaluate(async (element) => {
      element.scrollIntoView({ block: "center", behavior: "instant" })
      const deadline = performance.now() + 1500
      while (performance.now() < deadline) {
        await new Promise(requestAnimationFrame)
        const opacity = Number(getComputedStyle(element).opacity)
        if (opacity > 0 && opacity < 1) return true
      }
      return false
    })
    expect(animated).toBe(true)
    await expect(target).toHaveCSS("opacity", "1")
  }
})

test("project content stays visible with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/explore/projects")
  const heading = page.getByRole("heading", {
    name: "Selected projects",
    exact: true,
  })
  await heading.scrollIntoViewIfNeeded()
  await expect(heading).toHaveCSS("opacity", "1")
  await expect(heading).toHaveCSS("transform", "none")
})

test("the homepage and public listing open the same showcase detail", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/")
  await page
    .locator("#projects")
    .getByRole("link", { name: "Jollybee" })
    .click()
  await expect(page).toHaveURL(/\/explore\/projects\/jollybee$/)
  await expect(page.getByRole("heading", { name: "Jollybee" })).toBeVisible()
  await expect(page.getByText("2026", { exact: true })).toBeVisible()
  const gallery = page.getByRole("group", { name: "Project images" })
  await expect(gallery.locator("img")).toHaveCount(2)
  await expect(gallery.locator(":scope > span")).toHaveCSS(
    "grid-template-areas",
    '"a a b"',
  )

  await page.goto("/explore/projects")
  await page
    .getByRole("link", { name: "View Jollybee project details" })
    .click()
  await expect(page).toHaveURL(/\/explore\/projects\/jollybee$/)
  await expect(
    page.getByText("A fictional brand campaign.", { exact: true }),
  ).toBeVisible()
})
