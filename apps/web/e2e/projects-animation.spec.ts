import { expect, test } from "@playwright/test"

test("the homepage project gallery comes before services and cycles through the featured work", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/")
  await expect(page.locator("[data-landing-intro]")).toHaveCount(0)
  const projects = page.getByRole("region", { name: "Concept projects" })
  const services = page.getByRole("region", {
    name: "Our Services",
    exact: true,
  })
  const projectBounds = (await projects.boundingBox())!
  const serviceBounds = (await services.boundingBox())!
  expect(projectBounds.y + projectBounds.height).toBeLessThanOrEqual(
    serviceBounds.y,
  )

  const galleryButton = projects.getByRole("button", { name: "Gallery" })
  const listButton = projects.getByRole("button", { name: "List" })
  const projectHeading = projects.getByRole("heading", {
    name: "Concept projects",
  })
  const first = projects.getByRole("link", { name: "Jollybee", exact: true })
  const second = projects.getByRole("link", {
    name: "Mang Inasalan",
    exact: true,
  })
  const third = projects.getByRole("link", { name: "Chowkingdom", exact: true })
  await expect(galleryButton).toHaveAttribute("aria-pressed", "true")
  await expect(
    galleryButton.locator('svg rect[fill="currentColor"]'),
  ).toHaveCount(4)
  await expect(listButton.locator("svg path")).toHaveAttribute(
    "d",
    "M2 5h20M2 12h20M2 19h20",
  )
  await expect(second).toBeVisible()
  await expect(third).toHaveCount(0)
  await projectHeading.scrollIntoViewIfNeeded()
  await expect(projectHeading).toHaveAttribute("data-revealed", "")
  await expect(projectHeading.locator("[data-reveal-line]").last()).toHaveCSS(
    "animation-delay",
    "0.08s",
  )
  await expect(first.locator("img")).toHaveCSS("scale", "none")
  await first.hover()
  await expect(first.locator("img")).toHaveCSS("scale", "1.045")

  const next = projects.getByRole("button", { name: "Next" })
  const previous = projects.getByRole("button", { name: "Previous" })
  const wipes = projects.locator("[data-project-cover-wipe]")
  const status = projects.getByRole("status")
  const waitForWipe = (revealFrom: "left" | "right", nextStatus: string) =>
    page.evaluate(
      async ({ revealFrom, nextStatus }) => {
        const projectStatus = document.querySelector(
          '#projects [role="status"]',
        )
        const deadline = performance.now() + 5000
        let startedFullyCovered = false
        while (performance.now() < deadline) {
          await new Promise(requestAnimationFrame)
          const wipe = document.querySelector(
            "#projects [data-project-cover-wipe]",
          )
          if (!wipe) continue
          const style = getComputedStyle(wipe)
          const [top, right = top, bottom = top, left = right] = style.clipPath
            .slice("inset(".length, -1)
            .split(" ")
            .map((inset) => Number.parseFloat(inset))
          const [movingEdge, fixedEdge] =
            revealFrom === "left" ? [left, right] : [right, left]
          if (
            projectStatus?.textContent !== nextStatus ||
            style.backgroundColor !== "rgb(37, 63, 140)" ||
            top !== 0 ||
            bottom !== 0 ||
            fixedEdge !== 0
          ) {
            return false
          }
          if (movingEdge === 0) startedFullyCovered = true
          else if (movingEdge > 0 && movingEdge < 100)
            return startedFullyCovered
        }
        return false
      },
      { revealFrom, nextStatus },
    )
  await next.click()
  await expect(status).toHaveText("Project 2 of 3: Mang Inasalan")
  await expect(third).toBeVisible()
  await expect(wipes).toHaveCount(0)
  await next.click()
  await expect(status).toHaveText("Project 3 of 3: Chowkingdom")
  await expect(first).toBeVisible()
  await expect(wipes).toHaveCount(0)
  const [nextWiped] = await Promise.all([
    waitForWipe("right", "Project 1 of 3: Jollybee"),
    next.click(),
  ])
  expect(nextWiped).toBe(true)
  await expect(wipes).toHaveCount(0)
  const [previousWiped] = await Promise.all([
    waitForWipe("left", "Project 3 of 3: Chowkingdom"),
    previous.click(),
  ])
  expect(previousWiped).toBe(true)

  await Promise.all([
    page.waitForFunction(
      () => {
        const gallery = document.querySelector(
          '#projects [data-view="gallery"][inert]',
        )
        const list = document.querySelector('#projects [data-view="list"]')
        if (!gallery || !list) return false
        const outgoingOpacity = Number(getComputedStyle(gallery).opacity)
        const incomingStyle = getComputedStyle(list)
        const incomingOpacity = Number(incomingStyle.opacity)
        const y = new DOMMatrixReadOnly(incomingStyle.transform).m42
        return (
          outgoingOpacity > 0 &&
          outgoingOpacity < 1 &&
          incomingOpacity > 0 &&
          incomingOpacity < 1 &&
          y > 0 &&
          y <= 6
        )
      },
      undefined,
      { timeout: 5000 },
    ),
    listButton.click(),
  ])
  await expect(listButton).toHaveAttribute("aria-pressed", "true")
  await expect(next).toHaveCount(0)
  await expect(first).toBeVisible()
  await expect(second).toBeVisible()
  await expect(third).toHaveAttribute("href", "/explore/projects/chowkingdom")
  await galleryButton.click()
  await expect(projects.getByRole("status")).toHaveText(
    "Project 3 of 3: Chowkingdom",
  )

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(projects.getByRole("article")).toHaveCount(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  )
  await page.emulateMedia({ reducedMotion: "reduce" })
  await third.hover()
  await expect(third.locator("img")).toHaveCSS("scale", "none")
  await previous.click()
  await expect(status).toHaveText("Project 2 of 3: Mang Inasalan")
  await expect(wipes).toHaveCount(0)
})

test("View Projects opens the showcase and its public stats", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.goto("/")
  await expect(
    page.getByRole("status", { name: "Loading EXP Digital Solutions" }),
  ).toHaveCount(0)
  const link = page.getByRole("link", { name: "View Projects", exact: true })
  await link.click()
  await expect(page).toHaveURL("/explore/projects")
  const hero = page.getByRole("region", { name: /selected projects shaped/i })
  await expect(hero).toBeVisible()
  await expect(hero.getByText("Showcase projects")).toBeVisible()
  await hero.getByRole("link", { name: "Go Back" }).click()
  await expect(page).toHaveURL("/")
  await expect(link).toBeVisible()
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
  await expect(page.locator("[data-landing-intro]")).toHaveCount(0)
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
