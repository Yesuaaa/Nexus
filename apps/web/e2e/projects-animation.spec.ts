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

test("View Projects opens the showcase with an animated featured carousel", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.goto("/")
  await expect(page.locator("[data-landing-intro]")).toHaveCount(0)
  const link = page.getByRole("link", { name: "View Projects", exact: true })
  await Promise.all([
    page.waitForFunction(
      () => {
        const panel = document.querySelector("[data-featured-project-reveal]")
        if (!panel) return false
        const clip = getComputedStyle(panel).clipPath
        const bottomInset = Number.parseFloat(
          clip.slice("inset(".length).split(" ")[2],
        )
        return clip.startsWith("inset(") && bottomInset > 0 && bottomInset < 26
      },
      undefined,
      { timeout: 5000 },
    ),
    link.click(),
  ])
  await expect(page).toHaveURL("/explore/projects")
  const hero = page.getByRole("region", { name: "Our projects." })
  await expect(hero.getByRole("heading", { level: 1 })).toBeVisible()
  await expect(hero.locator("[data-reveal-line]").last()).toHaveCSS(
    "animation-delay",
    "0.08s",
  )
  await expect(hero.locator("[data-hero-fade]")).toHaveCSS(
    "animation-name",
    "landing-fade-up",
  )
  await expect(
    page.getByRole("banner").getByRole("link", { name: "Start a project" }),
  ).toHaveAttribute("href", "/explore/services")
  const featured = page.getByRole("region", { name: "Featured projects" })
  const featuredBounds = (await featured.boundingBox())!
  expect(featuredBounds.height / featuredBounds.width).toBeCloseTo(0.4)
  await expect(featured).toHaveCSS("clip-path", "none")
  const viewProject = featured.getByRole("link", {
    name: "View project: Jollybee",
  })
  await viewProject.hover()
  await expect(viewProject.locator(".lucide-arrow-up-right")).toHaveCSS(
    "translate",
    "5px",
  )
  const featuredImage = featured.locator("img").first()
  await featuredImage.hover({
    position: {
      x: featuredBounds.width * 0.7,
      y: featuredBounds.height * 0.35,
    },
  })
  await expect(featuredImage).toHaveCSS("scale", "1.045")
  await expect(viewProject).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
  await expect(viewProject.locator(".lucide-arrow-up-right")).toHaveCSS(
    "translate",
    "5px",
  )
  await expect(featured.getByRole("button")).toHaveCount(3)
  const active = featured.getByRole("button", { name: "Show Jollybee" })
  await expect(active).toHaveAttribute("aria-pressed", "true")
  await expect(active).toHaveCSS("outline-style", "solid")
  await expect(active).toHaveCSS("outline-offset", "2px")
  const inactive = featured.getByRole("button", { name: "Show Mang Inasalan" })
  await expect(inactive).toHaveCSS("border-top-width", "0px")
  await expect(inactive).toHaveCSS("outline-style", "none")
  await expect(inactive).toHaveCSS("box-shadow", "none")
  await inactive.hover()
  await expect(inactive).toHaveCSS("translate", "0px -4px")
  await expect(inactive).toHaveCSS("box-shadow", "none")
  const wipe = featured.locator("[data-project-cover-wipe]")
  for (const [name, direction, slug] of [
    ["Mang Inasalan", "next", "mang-inasalan"],
    ["Jollybee", "previous", "jollybee"],
  ]) {
    const thumbnail = featured.getByRole("button", { name: `Show ${name}` })
    await Promise.all([
      page.waitForFunction((direction) => {
        const overlay = document.querySelector(
          `[data-project-cover-wipe="${direction}"]`,
        )
        return (
          overlay &&
          getComputedStyle(overlay).backgroundColor === "rgb(37, 63, 140)"
        )
      }, direction),
      thumbnail.click(),
    ])
    await expect(thumbnail).toHaveAttribute("aria-pressed", "true")
    await expect(thumbnail).toHaveCSS("outline-offset", "2px")
    await expect(
      featured.getByRole("heading", { name }).locator("[data-reveal-line]"),
    ).toHaveCSS("animation-name", "landing-text-reveal")
    await expect(featured.locator("[data-hero-fade]")).toHaveCSS(
      "animation-name",
      "landing-fade-up",
    )
    await expect(
      featured.getByRole("link", { name: `View project: ${name}` }),
    ).toHaveAttribute("href", `/explore/projects/${slug}`)
    await expect(wipe).toHaveCount(0)
  }
  await page.getByRole("link", { name: "EXP Digital Solutions home" }).click()
  await expect(page).toHaveURL("/")
  await expect(link).toBeVisible()
})

test("project titles turn blue on hover in both catalog layouts", async ({
  page,
}) => {
  await page.goto("/explore/projects")
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const card = page.getByRole("link", { name: "View Jollybee project details" })
  const title = card.locator(".project-name")
  for (const view of ["List view", "Grid view"]) {
    await page.getByRole("button", { name: view }).click()
    await card.scrollIntoViewIfNeeded()
    await expect(title).toHaveCSS("color", "rgb(16, 28, 58)")
    await card.hover()
    await expect(title).toHaveCSS("color", "rgb(37, 63, 140)")
    await expect(card.locator(".lucide-arrow-up-right")).toHaveCSS(
      "translate",
      "5px",
    )
    await expect(card.locator("img")).toHaveCSS("scale", "1.045")
    await expect(card.locator("img").locator("..")).toHaveCSS(
      "overflow",
      "hidden",
    )
    await page.mouse.move(0, 0)
    await expect(title).toHaveCSS("color", "rgb(16, 28, 58)")
  }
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

  const banner = page.getByRole("banner")
  const brand = banner.getByRole("link", { name: "EXP Digital Solutions home" })
  const back = page.getByRole("link", { name: "Go Back" })
  const heading = page.getByRole("heading", { name: "Jollybee", exact: true })
  await expect(heading).toHaveCSS("font-size", "96px")
  await expect(heading.locator("[data-reveal-line]")).toHaveCSS(
    "animation-name",
    "none",
  )
  await expect(page.locator("[data-hero-rings]")).toBeVisible()
  await expect(
    banner.getByRole("link", { name: "Start a project" }),
  ).toHaveAttribute("href", "/explore/services")
  expect((await back.boundingBox())?.x).toBe((await brand.boundingBox())?.x)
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
  await expect(grid.locator(":scope > span").first()).toHaveCSS(
    "border-top-left-radius",
    "22px",
  )
  const contact = page.getByRole("region", { name: "Let’s work together." })
  await expect(
    contact.getByRole("link", { name: "Start a project" }),
  ).toHaveAttribute("href", "/explore/services")

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(grid).toHaveCSS("column-gap", "6px")
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  )
})

test("the project catalog filters by type and search and crossfades its layouts", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/explore/projects")
  const contact = page.getByRole("region", { name: "Let’s work together." })
  await expect(
    contact.getByRole("link", { name: "Start a project" }),
  ).toHaveAttribute("href", "/explore/services")
  await expect(
    page.getByRole("contentinfo").getByRole("link", { name: "Contact" }),
  ).toHaveAttribute("href", "#contact")
  const tabs = page.getByRole("tablist", { name: "Project categories" })
  const all = tabs.getByRole("tab", { name: "All projects" })
  const catalog = page.getByRole("tabpanel")
  const cards = catalog.getByRole("link", { name: /project details$/ })
  const search = page.getByRole("searchbox", { name: "Search projects" })
  await expect(all).toHaveAttribute("aria-selected", "true")
  await expect(all.locator("sup")).toHaveText("3")
  await expect(cards).toHaveCount(3)
  await expect(page.getByRole("button", { name: "List view" })).toHaveAttribute(
    "aria-pressed",
    "true",
  )
  await tabs.getByRole("tab", { name: "Digital experience" }).click()
  await expect(cards).toHaveCount(1)
  await expect(cards.first()).toHaveAccessibleName(/Mang Inasalan/)
  await search.fill("Jollybee")
  await expect(catalog.getByRole("status")).toHaveText(
    "No projects match your search or category.",
  )
  await all.click()
  await expect(cards).toHaveCount(1)
  await expect(cards.first()).toHaveAccessibleName(/Jollybee/)
  await search.clear()
  await expect(cards).toHaveCount(3)

  const grid = page.getByRole("button", { name: "Grid view" })
  await Promise.all([
    page.waitForFunction(() => {
      const list = document.querySelector('ul[data-view="list"][inert]')
      const grid = document.querySelector('ul[data-view="grid"]')
      if (!list || !grid) return false
      const style = getComputedStyle(grid)
      const offset = new DOMMatrixReadOnly(style.transform).m42
      return (
        Number(style.opacity) > 0 &&
        Number(style.opacity) < 1 &&
        offset > 0 &&
        offset <= 6
      )
    }),
    grid.click(),
  ])
  await expect(grid).toHaveAttribute("aria-pressed", "true")
  await expect(cards).toHaveCount(3)
  await page.setViewportSize({ width: 320, height: 800 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  )
})

test("project content stays visible with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/explore/projects")
  const heading = page.getByRole("heading", {
    name: "Our projects.",
    exact: true,
  })
  await heading.scrollIntoViewIfNeeded()
  await expect(heading).toHaveCSS("opacity", "1")
  await expect(heading).toHaveCSS("transform", "none")
  const featured = page.getByRole("region", { name: "Featured projects" })
  await expect(featured).toHaveCSS("clip-path", "none")
  await page.setViewportSize({ width: 320, height: 800 })
  await expect(featured.locator(".project-name")).toHaveCSS(
    "white-space",
    "nowrap",
  )
  await featured.getByRole("button", { name: "Show Mang Inasalan" }).click()
  const name = featured.getByRole("heading", { name: "Mang Inasalan" })
  await expect(name).toHaveText("Mang Inasalan")
  await expect(name.locator("[data-reveal-line]")).toHaveCSS(
    "animation-name",
    "none",
  )
  const wrapped = name.locator(".project-name")
  await expect(wrapped).toHaveCSS("white-space", "normal")
  await expect
    .poll(() =>
      wrapped.evaluate((element) => {
        const lineHeight = Number.parseFloat(
          getComputedStyle(element).lineHeight,
        )
        return Math.round(element.clientHeight / lineHeight)
      }),
    )
    .toBe(2)
  await expect(wrapped).toHaveCSS("font-size", "48px")
  await expect(featured.locator("[data-project-cover-wipe]")).toHaveCount(0)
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
