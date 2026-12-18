import { expect, test } from "@playwright/test"
import { responseGate } from "./support/pg021-response-gate"
import { verifyPg060InquiryFocus } from "./support/pg060-inquiry-focus"

test.afterEach(async ({ page }, info) => {
  if (
    info.title !==
    "a selected service leads to guest intake and shows the API receipt"
  )
    return
  info.setTimeout(90_000)
  await verifyPg060InquiryFocus(page)
})

test("public service pagination shows six services and slides the control underline", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const services = Array.from({ length: 13 }, (_, index) => ({
    id: String(index + 1),
    slug: `service-${index + 1}`,
    name: `Service ${index + 1}`,
    description: "Description",
    iconKey: "design",
    imageUrl: null,
  }))
  await page.route("**/api/public/services?*", (route) => {
    const { searchParams } = new URL(route.request().url())
    expect(searchParams.get("pageSize")).toBe("6")
    const page = Number(searchParams.get("page"))
    return route.fulfill({
      json: {
        services: services.slice((page - 1) * 6, page * 6),
        total: services.length,
        page,
        pageSize: 6,
      },
    })
  })
  await page.goto("/explore/services")
  const pagination = page.getByRole("navigation", { name: "Service pages" })
  const cards = page.getByRole("link", { name: /^View details for Service / })
  const status = pagination.getByRole("status")
  const segments = pagination.locator('div[aria-hidden="true"] > span')
  const previous = pagination.getByRole("button", { name: "Previous" })
  const next = pagination.getByRole("button", { name: "Next" })
  const underlineScale = (control: typeof next) =>
    control
      .locator("span")
      .evaluate((label) =>
        Number.parseFloat(getComputedStyle(label, "::after").scale),
      )

  await expect(cards).toHaveCount(6)
  await expect(status).toHaveText("Page 1 of 3, 13 services")
  await expect(segments).toHaveCount(3)
  await expect(segments.first()).toHaveCSS(
    "background-color",
    "rgb(37, 63, 140)",
  )
  await expect(previous).toBeDisabled()
  expect(await underlineScale(next)).toBe(0)
  await next.hover()
  await expect(next).toHaveCSS("color", "rgb(37, 63, 140)")
  await expect.poll(() => underlineScale(next)).toBe(1)
  await next.click()

  await expect(status).toHaveText("Page 2 of 3, 13 services")
  await expect(cards).toHaveCount(6)
  await expect(cards.first()).toHaveAccessibleName("View details for Service 7")
  await expect(segments.nth(1)).toHaveCSS(
    "background-color",
    "rgb(37, 63, 140)",
  )
  await previous.hover()
  await expect(previous).toHaveCSS("color", "rgb(37, 63, 140)")
  await expect.poll(() => underlineScale(previous)).toBe(1)
  await next.click()

  await expect(status).toHaveText("Page 3 of 3, 13 services")
  await expect(cards).toHaveCount(1)
  await expect(next).toBeDisabled()
  await previous.click()
  await expect(status).toHaveText("Page 2 of 3, 13 services")
})

test("public catalog shows the hero, category tabs, and both service layouts", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.setViewportSize({ width: 1280, height: 850 })
  await page.goto("/explore/services")
  const hero = page.getByRole("region", { name: "Our services." })
  const heading = hero.getByRole("heading", { level: 1 })
  const rings = hero.locator("[data-hero-rings]")
  const ring = rings.locator("span").first()
  const search = page.getByRole("searchbox", { name: "Search services" })
  const tabs = page.getByRole("tablist", { name: "Service categories" })
  const allServices = tabs.getByRole("tab", { name: "All services" })
  const list = page.getByRole("button", { name: "List view" })
  const grid = page.getByRole("button", { name: "Grid view" })
  const card = page.getByRole("link", { name: "View details for Test Service" })
  const cover = card.locator(".public-services-cover-image")
  const title = card.getByRole("heading", { name: "Test Service" })

  await expect(heading).toBeVisible()
  await expect(heading.locator("[data-reveal-line]").last()).toHaveCSS(
    "animation-delay",
    "0.08s",
  )
  await expect(ring).toHaveCSS("animation-delay", "0.12s")
  await expect(rings.locator("[data-hero-ring]").last()).toHaveCSS(
    "animation-delay",
    "0.336s",
  )
  await expect(hero.locator("[data-hero-fade]")).toHaveCSS(
    "animation-name",
    "landing-fade-up",
  )
  await expect(
    card.getByText("A service available to public visitors."),
  ).toBeVisible()
  await expect(cover).toBeVisible()
  await expect(allServices).toHaveAttribute("aria-selected", "true")
  await expect(grid).toHaveAttribute("aria-pressed", "true")
  await expect(grid.locator('svg rect[fill="currentColor"]')).toHaveCount(4)
  await expect(list.locator("svg path")).toHaveAttribute(
    "d",
    "M2 5h20M2 12h20M2 19h20",
  )
  for (const toggle of [grid, list]) {
    const button = (await toggle.boundingBox())!
    const icon = (await toggle.locator("svg").boundingBox())!
    expect(icon.x + icon.width / 2).toBeCloseTo(button.x + button.width / 2)
    expect(icon.y + icon.height / 2).toBeCloseTo(button.y + button.height / 2)
  }
  await expect(grid.locator(":scope > span > span")).toHaveCSS(
    "background-color",
    "rgb(223, 233, 247)",
  )
  await expect(ring).toHaveCSS("transform", "none")
  await rings.hover()
  await expect(ring).not.toHaveCSS("transform", "none")
  const searchFrame = search.locator("..")
  const searchBackground = await searchFrame.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  )
  await search.click()
  await expect(search).toHaveCSS("outline-style", "none")
  await expect(searchFrame).toHaveCSS("outline-style", "solid")
  await expect(searchFrame).toHaveCSS("background-color", searchBackground)
  await expect(
    page.getByRole("navigation", { name: "Service pages" }),
  ).toHaveCount(0)
  expect((await title.boundingBox())!.y).toBeGreaterThan(
    (await cover.boundingBox())!.y,
  )
  expect((await search.boundingBox())!.x).toBeGreaterThan(
    (await tabs.boundingBox())!.x,
  )

  const [crossfade] = await Promise.all([
    page.waitForFunction(
      () => {
        const outgoing = document.querySelector('ul[data-view="grid"][inert]')
        const incoming = document.querySelector('ul[data-view="list"]')
        if (!outgoing || !incoming) return false

        const oldStyle = getComputedStyle(outgoing)
        const newStyle = getComputedStyle(incoming)
        const oldOpacity = Number(oldStyle.opacity)
        const newOpacity = Number(newStyle.opacity)
        if (
          oldOpacity <= 0 ||
          oldOpacity >= 1 ||
          newOpacity <= 0 ||
          newOpacity >= 1
        )
          return false

        const topOffset =
          incoming.getBoundingClientRect().top -
          outgoing.getBoundingClientRect().top
        return {
          outgoingTransform: oldStyle.transform,
          incomingSlidesUp: topOffset > 0 && topOffset <= 6,
          outgoingFits:
            outgoing.getBoundingClientRect().bottom <=
            outgoing.parentElement!.getBoundingClientRect().bottom,
        }
      },
      undefined,
      { timeout: 5000 },
    ),
    list.click(),
  ])
  expect(await crossfade.jsonValue()).toEqual({
    outgoingTransform: "none",
    incomingSlidesUp: true,
    outgoingFits: true,
  })
  await expect(page).toHaveURL("/explore/services?view=list")
  await expect(list).toHaveAttribute("aria-pressed", "true")
  await expect(list.locator(":scope > span > span")).toHaveCSS(
    "background-color",
    "rgb(223, 233, 247)",
  )
  await expect(grid.locator(":scope > span > span")).toHaveCount(0)
  expect((await title.boundingBox())!.x).toBeGreaterThan(
    (await cover.boundingBox())!.x,
  )

  for (const width of [1100, 800, 390, 320]) {
    await page.setViewportSize({ width, height: 850 })
    await expect(search).toBeVisible()
    await expect(card).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
  }

  await grid.click()
  await expect(page).toHaveURL("/explore/services")
  await expect(grid).toHaveAttribute("aria-pressed", "true")
  expect((await title.boundingBox())!.y).toBeGreaterThan(
    (await cover.boundingBox())!.y,
  )
})

test("catalog skeletons give way to blurred covers that sharpen and zoom", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 850 })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const catalog = responseGate()
  const image = responseGate()
  await page.route("**/api/public/services?*", async (route) => {
    await catalog.promise
    await route.continue()
  })
  await page.route(
    "**/landing/converyn-product-discover.webp",
    async (route) => {
      await image.promise
      await route.continue()
    },
  )

  try {
    await page.goto("/explore/services")
    const placeholders = page.locator('ul[aria-hidden="true"]').filter({
      has: page.locator("[data-skeleton]"),
    })
    await expect(placeholders).toHaveAttribute("data-view", "grid")
    await page.getByRole("button", { name: "List view" }).click()
    await expect(placeholders).toHaveAttribute("data-view", "list")
    await page.getByRole("button", { name: "Grid view" }).click()
    await expect(placeholders).toHaveAttribute("data-view", "grid")
    catalog.resolve()

    const card = page.getByRole("link", {
      name: "View details for Test Service",
    })
    const thumbnail = card.locator('img[src^="/_next/image"]')
    const cover = card.locator(".public-services-cover-image")
    const arrow = card.locator("svg.lucide-arrow-up-right")
    await expect(placeholders).toHaveCount(0)
    await expect(thumbnail).toHaveCSS("opacity", "1")
    await expect(thumbnail).toHaveCSS("filter", "blur(6px)")
    await expect(cover).toHaveCSS("opacity", "0")
    image.resolve()
    await expect(cover).toHaveCSS("opacity", "1")
    await expect(cover).toHaveCSS("filter", "none")

    await cover.hover()
    await expect(cover.locator("..")).toHaveCSS("scale", "1.05")
    await expect(arrow).toHaveCSS("translate", /^5px/)
    await expect(arrow).toHaveCSS("border-top-width", "0px")
  } finally {
    catalog.resolve()
    image.resolve()
  }
})

test("service category changes slide the underline and the incoming results", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.setViewportSize({ width: 1280, height: 850 })
  await page.goto("/explore/services")

  const tabs = page.getByRole("tablist", { name: "Service categories" })
  const indicator = tabs.locator("[data-tab-indicator]")
  const development = tabs.getByRole("tab", { name: "Development" })
  const start = (await indicator.boundingBox())!.x
  const destination = (await development.boundingBox())!.x

  await Promise.all([
    page.waitForFunction(
      ({ start, destination }) => {
        const indicator = document.querySelector("[data-tab-indicator]")
        const left = indicator?.getBoundingClientRect().left
        return left !== undefined && left > start && left < destination
      },
      { start, destination },
      { timeout: 5000 },
    ),
    page.waitForFunction(
      () => {
        const results = document.querySelector(
          '[role="tabpanel"][data-state="active"] [data-catalog-results]',
        )
        if (!results) return false
        const opacity = Number(getComputedStyle(results).opacity)
        return (
          opacity >= 0.94 &&
          opacity < 1 &&
          getComputedStyle(results).transform !== "none"
        )
      },
      undefined,
      { timeout: 5000 },
    ),
    development.click(),
  ])

  await expect(page).toHaveURL("/explore/services?category=code")
  await expect(development).toHaveAttribute("aria-selected", "true")
  await expect(development.locator("[data-tab-indicator]")).toBeVisible()
})

test("the services navbar keeps its border and shadow at the top", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1581, height: 850 })
  await page.goto("/explore/services")
  const header = page.getByRole("banner")
  const logo = header.getByRole("link", { name: "EXP Digital Solutions home" })
  const signUp = header.getByRole("link", { name: "Sign up" })
  const tabs = page.getByRole("tablist", { name: "Service categories" })
  const toolbar = tabs.locator("..")
  const toolbarBounds = (await toolbar.boundingBox())!
  const signUpBounds = (await signUp.boundingBox())!
  expect(toolbarBounds.x).toBeCloseTo((await logo.boundingBox())!.x)
  expect(toolbarBounds.x + toolbarBounds.width).toBeCloseTo(
    signUpBounds.x + signUpBounds.width,
  )
  await expect(header).toHaveCSS("background-color", "rgb(241, 246, 248)")
  await expect(header.locator("..")).toHaveCSS(
    "background-color",
    "rgb(241, 246, 248)",
  )
  await expect(header).not.toHaveCSS("border-bottom-color", "rgba(0, 0, 0, 0)")
  await expect(header).not.toHaveCSS("box-shadow", "none")
  await page.evaluate(() => window.scrollTo(0, 300))
  await expect(header).not.toHaveCSS("border-bottom-color", "rgba(0, 0, 0, 0)")
  await expect(header).not.toHaveCSS("box-shadow", "none")
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(header).not.toHaveCSS("border-bottom-color", "rgba(0, 0, 0, 0)")
})

test("the homepage groups its headline, navigation actions, showreel and brands", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto("/")

  const hero = page.getByRole("region", { name: "Design. Build. EXPand." })
  const services = hero.getByRole("link", { name: "Explore services" })
  const project = hero.getByRole("link", { name: "View Projects", exact: true })
  await expect(services).toHaveAttribute("href", "/explore/services")
  await expect(project).toHaveAttribute("href", "/explore/projects")
  const heading = hero.getByRole("heading", { level: 1 })
  await expect(heading).toHaveCSS("font-size", "97.28px")
  const desktopNav = page.getByRole("navigation", { name: "Main navigation" })
  await expect(desktopNav.getByRole("link", { name: "Home" })).toHaveCSS(
    "font-size",
    "16px",
  )

  const desktopHeading = (await heading.boundingBox())!
  const desktopAction = (await services.boundingBox())!
  expect(desktopHeading.x + desktopHeading.width).toBeLessThan(desktopAction.x)
  const showreel = hero.getByRole("figure", { name: "EXP showreel" })
  const video = showreel.locator("video")
  const play = showreel.getByRole("button", { name: "Play showreel" })
  await expect(play).toBeVisible()
  await expect(play).toHaveAccessibleDescription("00:30")
  await expect(showreel.locator("img")).toHaveAttribute(
    "src",
    "/landing/exp-stop-the-scroll-poster.webp",
  )
  await expect(video).toBeHidden()
  await expect(video).toHaveJSProperty("controls", true)
  await expect(video).toHaveAttribute("preload", "none")
  await expect(video.locator("source")).toHaveAttribute(
    "src",
    "/landing/exp-stop-the-scroll-web.mp4",
  )
  const brands = page.getByRole("region", { name: "Brands we’ve worked with" })
  await expect(
    brands.getByText("Jollybee", { exact: true }).filter({ visible: true }),
  ).toHaveCount(1)

  await page.setViewportSize({ width: 1800, height: 900 })
  const brandsDivider = brands.locator("..")
  await expect(brandsDivider).toHaveCSS("border-bottom-width", "1px")
  expect((await brandsDivider.boundingBox())!.width).toBe(
    await page
      .locator("#main-content")
      .evaluate((element) => element.clientWidth),
  )

  await page.setViewportSize({ width: 390, height: 844 })
  const mobileHeading = (await heading.boundingBox())!
  const mobileAction = (await services.boundingBox())!
  expect(mobileHeading.y + mobileHeading.height).toBeLessThan(mobileAction.y)
  const menu = page.getByRole("button", { name: "Open navigation" })
  await menu.click()
  const nav = page.getByRole("navigation", { name: "Mobile navigation" })
  await expect(nav.getByRole("link", { name: "Home" })).toHaveAttribute(
    "aria-current",
    "page",
  )
  await expect(nav.getByRole("link", { name: "About" })).toHaveAttribute(
    "href",
    "/about",
  )
  await page.keyboard.press("Escape")
  await expect(nav).toBeHidden()
  await expect(menu).toBeFocused()
})

test("the showreel starts inline from its custom preview", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  let mediaRequests = 0
  page.on("request", (request) => {
    if (request.url().endsWith("/landing/exp-stop-the-scroll-web.mp4"))
      mediaRequests++
  })
  await page.goto("/")
  const showreel = page.getByRole("figure", { name: "EXP showreel" })
  const play = showreel.getByRole("button", { name: "Play showreel" })
  const video = showreel.locator("video")
  await expect(play).toBeVisible()
  expect(mediaRequests).toBe(0)
  await play.press("Enter")
  await expect(video).toBeVisible()
  await expect(video).toBeFocused()
  await expect(play).toHaveCount(0)
  await expect(video).toHaveJSProperty("duration", 30)
  expect(mediaRequests).toBeGreaterThan(0)
  await expect
    .poll(() =>
      video.evaluate((element: HTMLVideoElement) => element.currentTime),
    )
    .toBeGreaterThan(0)
})

test("the homepage actions reveal the outlined hover states and project underline", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.setViewportSize({ width: 1903, height: 945 })
  await page.goto("/")
  await expect(
    page.getByRole("status", { name: "Loading EXP Digital Solutions" }),
  ).toHaveCount(0)
  await expect(page.getByRole("heading", { level: 1 })).toHaveCSS(
    "font-size",
    "144px",
  )

  for (const name of ["Sign up", "Explore services"]) {
    const action = page.getByRole("link", { name, exact: true })
    await expect(action).toHaveCSS("background-color", "rgb(37, 63, 140)")
    await action.hover()
    await expect(action).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
    await expect(action).toHaveCSS("border-top-color", "rgb(37, 63, 140)")
    await expect(action.locator("svg")).toHaveCSS("translate", "5px")
  }

  const projects = page.getByRole("link", {
    name: "View Projects",
    exact: true,
  })
  const grid = projects.locator('[aria-hidden="true"]')
  const tiles = grid.locator("span")
  await expect(tiles).toHaveCount(4)
  await expect(tiles.first()).toHaveCSS("background-color", "rgb(38, 38, 38)")
  await expect(projects).toHaveCSS("color", "rgb(38, 38, 38)")
  const underline = projects.getByText("View Projects", { exact: true })
  const underlineScale = () =>
    underline.evaluate((label) =>
      Number.parseFloat(getComputedStyle(label, "::after").scale),
    )
  await expect.poll(underlineScale).toBeCloseTo(0.2)
  await projects.hover()
  await expect(grid).toHaveCSS("rotate", "90deg")
  await expect.poll(underlineScale).toBeCloseTo(1)
})

test("the homepage hero scrolls with the page and opens the service catalog", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.goto("/")
  const explore = page.getByRole("link", {
    name: "Explore services",
    exact: true,
  })
  await expect(explore).toBeVisible()
  await expect(
    page.getByRole("status", { name: "Loading EXP Digital Solutions" }),
  ).toHaveCount(0)
  const hero = page.getByRole("region", { name: "Design. Build. EXPand." })
  const initialTop = await hero.evaluate(
    (element) => element.getBoundingClientRect().top,
  )
  await page.evaluate(() => window.scrollTo(0, 420))
  await expect
    .poll(() => hero.evaluate((element) => element.getBoundingClientRect().top))
    .toBeCloseTo(initialTop - 420, 0)

  await explore.click()
  await expect(page).toHaveURL("/explore/services")
  const catalogHero = page.getByRole("region", { name: /beyond design/i })
  await expect(catalogHero).toHaveCSS("min-height", "800px")
  expect((await catalogHero.boundingBox())?.width).toBe(1280)
  await expect(page.getByRole("banner")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  )
  await catalogHero.getByRole("link", { name: "Go Back" }).click()
  await expect(page).toHaveURL("/")
  await expect(explore).toBeVisible()
})

test("the Services contact section links the footer and catalog in place", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1536, height: 850 })
  await page.goto("/explore/services?view=list")
  await expect(
    page.getByRole("link", { name: "View details for Test Service" }),
  ).toBeVisible()

  let documentRequests = 0
  page.on("request", (request) => {
    if (request.isNavigationRequest()) documentRequests += 1
  })

  const footer = page.getByRole("contentinfo")
  const contact = page
    .getByRole("main")
    .getByRole("region", { name: "Let’s work together." })
  const start = contact.getByRole("link", { name: "Start a project" })
  await expect(contact).toHaveCSS("background-color", "rgb(18, 35, 77)")
  const contactBounds = (await contact.boundingBox())!
  expect(contactBounds.width).toBe(1536)
  const catalogHeading = page.getByRole("heading", { name: "Our services." })
  expect((await contact.getByRole("heading").boundingBox())!.x).toBeCloseTo(
    (await catalogHeading.boundingBox())!.x,
  )
  expect((await footer.boundingBox())!.y).toBeCloseTo(
    contactBounds.y + contactBounds.height,
  )
  await expect(footer).toHaveCSS("background-color", "rgb(18, 18, 20)")
  await expect(
    footer.getByRole("heading", { name: "A note on ownership" }),
  ).toHaveCSS("color", "rgb(255, 255, 255)")
  await expect(footer.getByRole("img", { name: "EXP" })).toHaveAttribute(
    "src",
    "/auth/exp-logo-white.svg",
  )
  const contactLink = footer.getByRole("link", { name: "Contact" })
  await expect(contactLink).toHaveCSS("color", "rgb(203, 208, 218)")
  await contactLink.hover()
  await expect(contactLink).toHaveCSS("color", "rgb(167, 225, 255)")
  await contactLink.click()

  await expect(page).toHaveURL(/\/explore\/services\?view=list#contact$/)
  await expect(contact.getByRole("heading")).toBeInViewport()
  await start.click()
  await expect(page).toHaveURL(
    /\/explore\/services\?view=list#services-catalog$/,
  )
  await expect(
    page.getByRole("tablist", { name: "Service categories" }),
  ).toBeInViewport()
  expect(documentRequests).toBe(0)

  await page.setViewportSize({ width: 320, height: 800 })
  await expect(start).toBeVisible()
  expect((await contact.boundingBox())!.width).toBe(320)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  )
})

test("the homepage FAQ starts open and its icons follow the disclosure state", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/")

  const logo = page
    .getByRole("banner")
    .getByRole("link", { name: "EXP Digital Solutions home" })
  await expect(logo).toHaveText("")
  const faq = page.getByRole("region", { name: "FAQs" })
  const questions = faq.locator("summary")
  const start = questions.filter({ hasText: "How do I start a project?" })
  const existing = questions.filter({
    hasText: "Where can I check an existing project?",
  })
  const stem = (question: typeof start) =>
    question.locator('[aria-hidden="true"] > span').last()
  const firstAnswer = faq.getByText(
    /Choose a service and send us a short brief/,
  )
  await expect(questions).toHaveCount(4)
  await expect(firstAnswer).toBeVisible()
  await expect(stem(start)).toHaveCSS("rotate", "90deg")
  await expect(stem(existing)).toHaveCSS("rotate", "none")
  await existing.focus()
  await page.keyboard.press("Enter")
  await expect(faq.getByRole("link", { name: "Log in" })).toBeVisible()
  await expect(firstAnswer).toBeHidden()
  await expect(stem(start)).toHaveCSS("rotate", "none")
  await expect(stem(existing)).toHaveCSS("rotate", "90deg")
  await page.keyboard.press("Space")
  await expect(stem(existing)).toHaveCSS("rotate", "none")

  await page.setViewportSize({ width: 320, height: 800 })
  const contact = page.getByRole("region", { name: "Let’s work together." })
  await expect(
    contact.getByRole("link", { name: "Start a project" }),
  ).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  )
})

test("the homepage FAQ animates answer height when opening and closing", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.goto("/")
  await expect(
    page.getByRole("status", { name: "Loading EXP Digital Solutions" }),
  ).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)

  const question = page
    .getByRole("region", { name: "FAQs" })
    .locator("summary")
    .filter({ hasText: "How do I start a project?" })
  await question.scrollIntoViewIfNeeded()

  const sizes = await question.evaluate(async (summary) => {
    const disclosure = summary.closest("details")!
    const stem = summary.querySelector(
      '[aria-hidden="true"] > span:last-child',
    )!
    const height = () => disclosure.getBoundingClientRect().height
    const sampleWhileToggling = async () => {
      summary.click()
      const samples: number[] = []
      let rotated = false
      const deadline = performance.now() + 500
      while (performance.now() < deadline) {
        await new Promise(requestAnimationFrame)
        samples.push(height())
        const angle = Number.parseFloat(getComputedStyle(stem).rotate)
        rotated ||= angle > 2 && angle < 88
      }
      return { samples, rotated }
    }

    const expanded = height()
    const closing = await sampleWhileToggling()
    const collapsed = height()
    const opening = await sampleWhileToggling()
    return { expanded, collapsed, closing, opening, final: height() }
  })

  const hasIntermediateHeight = (samples: number[]) =>
    samples.some(
      (height) => height > sizes.collapsed + 2 && height < sizes.expanded - 2,
    )
  expect(sizes.collapsed).toBeLessThan(sizes.expanded)
  for (const transition of [sizes.closing, sizes.opening]) {
    expect(hasIntermediateHeight(transition.samples)).toBe(true)
    expect(transition.rotated).toBe(true)
  }
  expect(sizes.final).toBeCloseTo(sizes.expanded)
})

test("landing preview shows the selected thumbnail until the cover loads", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1895, height: 839 })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const coverUrl = "/api/service-images/preview-fixture.webp"
  const services = [
    {
      id: "first",
      slug: "first-service",
      name: "First service",
      description: "First description",
      imageUrl: null,
    },
    {
      id: "second",
      slug: "second-service",
      name: "Second service",
      description: "Second description",
      imageUrl: coverUrl,
    },
  ]
  await page.route("**/api/public/services?*", (route) =>
    route.fulfill({ json: { services, total: 2, page: 1, pageSize: 12 } }),
  )
  const coverRequest = Promise.withResolvers<void>()
  await page.route(`**${coverUrl}`, async (route) => {
    await coverRequest.promise
    await route.continue()
  })

  try {
    await page.goto("/")
    await expect(
      page.getByRole("status", { name: "Loading EXP Digital Solutions" }),
    ).toHaveCount(0)
    await page.evaluate(() => document.fonts.ready)
    const section = page.locator("#expertise")
    const thumbnail = section.locator('img[alt=""]')
    await expect
      .poll(() =>
        thumbnail.evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBeGreaterThan(0)
    await expect(thumbnail).toHaveCSS("opacity", "0")
    const getPreviewTop = () =>
      thumbnail.evaluate((image) => {
        const section = image.closest("section")!
        return (
          image.parentElement!.getBoundingClientRect().top -
          section.getBoundingClientRect().top
        )
      })
    const initialTop = await getPreviewTop()

    await section.getByRole("link", { name: /second service/i }).hover()
    const cover = section.getByRole("img", { name: "Second service" })
    await expect(thumbnail).toHaveCSS("opacity", "1")
    await expect(cover).toHaveCSS("opacity", "0")

    coverRequest.resolve()
    await expect(cover).toHaveCSS("opacity", "1")
    expect(await getPreviewTop()).toBeCloseTo(initialTop)
  } finally {
    coverRequest.resolve()
  }
})

test("landing preview uses catalog services and links to the selected service", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1895, height: 839 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.route("**/api/public/services?*", (route) =>
    route.fulfill({
      json: {
        services: [
          {
            id: "first",
            slug: "first-service",
            name: "First service",
            description: "First description",
            imageUrl: null,
          },
          {
            id: "second",
            slug: "second-service",
            name: "Second service",
            description: "Second description",
            imageUrl: null,
          },
          {
            id: "third",
            slug: "third-service",
            name: "Third service",
            description: "Third description",
            imageUrl: null,
          },
          {
            id: "fourth",
            slug: "fourth-service",
            name: "Marketing Analytics & Reporting",
            description: "Fourth description",
            imageUrl: null,
          },
          {
            id: "fifth",
            slug: "fifth-service",
            name: "Fifth service",
            description: "Fifth description",
            imageUrl: null,
          },
          {
            id: "sixth",
            slug: "sixth-service",
            name: "Sixth service",
            description: "Sixth description",
            imageUrl: null,
          },
        ],
        total: 6,
        page: 1,
        pageSize: 12,
      },
    }),
  )
  await page.goto("/")
  const section = page.getByRole("region", {
    name: "Our Services",
    exact: true,
  })
  const heading = section.getByRole("heading", {
    name: "Our Services",
    exact: true,
  })
  const showreel = page.getByRole("figure", { name: "EXP showreel" })
  const headingBounds = (await heading.boundingBox())!
  const headerBounds = (await heading.locator("..").boundingBox())!
  const showreelBounds = (await showreel.boundingBox())!
  expect(headingBounds.x).toBeCloseTo(showreelBounds.x)
  expect(headerBounds.width).toBeCloseTo(showreelBounds.width)
  const preview = section.locator('[aria-live="polite"]')
  await expect(preview).toHaveCSS("border-right-width", "0px")
  await expect(section).toHaveCSS("height", "839px")
  const previewBounds = (await preview.boundingBox())!
  const frameBounds = (await preview
    .locator(":scope > div")
    .first()
    .boundingBox())!
  const sectionBounds = (await section.boundingBox())!
  expect(headingBounds.y - sectionBounds.y).toBeGreaterThan(64)
  expect(frameBounds.width).toBeGreaterThan(500)
  expect(frameBounds.width).toBeCloseTo(previewBounds.width)
  expect(
    previewBounds.y - headingBounds.y - headingBounds.height,
  ).toBeLessThanOrEqual(40)
  await expect(section).toHaveCSS("background-color", "rgb(18, 35, 77)")
  await expect(heading).toHaveCSS("color", "rgb(255, 255, 255)")
  await expect(heading.getByText("Services", { exact: true })).toHaveCSS(
    "color",
    "rgb(167, 225, 255)",
  )
  await expect(section.getByText(/^\[\s*services\s*\]$/i)).toHaveCount(0)
  const catalog = section.getByRole("link", { name: "View all services" })
  await expect(catalog).toHaveAttribute("href", "/explore/services")
  const catalogBounds = (await catalog.boundingBox())!
  expect(catalogBounds.y + catalogBounds.height / 2).toBeCloseTo(
    headingBounds.y + headingBounds.height / 2,
    0,
  )
  const first = section.getByRole("link", { name: /first service/i })
  const last = section.getByRole("link", { name: /fifth service/i })
  await expect(first).toBeVisible()
  await expect(last).toBeVisible()
  expect((await first.boundingBox())!.y).toBeCloseTo(frameBounds.y)
  await expect(
    section.getByRole("link", { name: /sixth service/i }),
  ).toHaveCount(0)
  const serviceLink = section.getByRole("link", { name: /second service/i })
  const serviceName = serviceLink.getByText("Second service", { exact: true })
  await expect(serviceName).toHaveCSS("color", "rgb(255, 255, 255)")
  await serviceLink.hover()
  await expect(serviceName).toHaveCSS("color", "rgb(167, 225, 255)")
  await expect(section.getByText("Second description")).toBeVisible()
  await expect(
    section.getByRole("link", { name: "View service" }),
  ).toHaveAttribute("href", "/explore/services/second-service")
  await expect(serviceLink).toHaveAttribute(
    "href",
    "/explore/services/second-service",
  )

  const nextService = section.getByRole("link", { name: /third service/i })
  const current = (await serviceLink.boundingBox())!
  const next = (await nextService.boundingBox())!
  const stationaryCursor = {
    clientX: Math.round(current.x + current.width / 2),
    clientY: Math.round(current.y + current.height / 2),
  }
  await page.mouse.move(stationaryCursor.clientX, stationaryCursor.clientY)
  await page.evaluate(
    (top) => window.scrollBy({ top, behavior: "instant" }),
    next.y - current.y,
  )
  // A hover target can change during scroll without any mouse movement.
  await nextService.dispatchEvent("pointermove", stationaryCursor)
  await expect(section.getByText("Second description")).toBeVisible()

  await page.mouse.move(stationaryCursor.clientX + 16, stationaryCursor.clientY)
  await expect(section.getByText("Third description")).toBeVisible()

  const list = section.getByRole("group", { name: "Choose a service" })
  const stickyTop = await preview.evaluate((element) =>
    Number.parseFloat(getComputedStyle(element).top),
  )
  const listBounds = (await list.boundingBox())!
  const start =
    (await page.evaluate(() => window.scrollY)) + listBounds.y - stickyTop
  const distance = listBounds.height - (await preview.boundingBox())!.height
  expect(distance).toBeGreaterThan(2)
  await page.evaluate(
    (top) => window.scrollTo({ top, behavior: "instant" }),
    start + distance / 2,
  )
  await expect
    .poll(async () => (await preview.boundingBox())!.y)
    .toBeCloseTo(stickyTop, 0)

  await page.evaluate(
    (top) => window.scrollTo({ top, behavior: "instant" }),
    start + distance + 30,
  )
  await expect
    .poll(async () => {
      const previewBox = (await preview.boundingBox())!
      const lastBox = (await last.boundingBox())!
      return previewBox.y + previewBox.height - lastBox.y - lastBox.height
    })
    .toBeCloseTo(0, 0)

  await page.setViewportSize({ width: 320, height: 844 })
  await expect(preview).toHaveCSS("position", "static")
  const mobileHeading = (await heading.boundingBox())!
  const mobileCatalog = (await catalog.boundingBox())!
  expect(mobileHeading.x + mobileHeading.width).toBeLessThan(mobileCatalog.x)
  expect(mobileCatalog.y + mobileCatalog.height / 2).toBeCloseTo(
    mobileHeading.y + mobileHeading.height / 2,
    0,
  )
})

test("landing preview provides retry when the catalog is unavailable", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.route("**/api/public/services?*", (route) =>
    route.fulfill({ status: 503, json: {} }),
  )
  await page.goto("/")
  const section = page.locator("#expertise")
  await expect(section.getByRole("alert")).toBeVisible()
  await expect(section.getByRole("button", { name: "Try again" })).toBeVisible()
})

test("a slow service opens without an expanding reveal", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.setViewportSize({ width: 1536, height: 1000 })
  await page.goto("/explore/services")
  const card = page.getByRole("link", { name: "View details for Test Service" })
  await card.click()
  await expect(page.locator("#module-reveal-mask")).toHaveCount(0)
  const hero = page.getByRole("region", { name: "Test Service", exact: true })
  const heading = hero.getByRole("heading", { name: "Test Service" })
  await expect(heading).toBeVisible()
  await expect(heading.locator("[data-reveal-line]").last()).toHaveCSS(
    "color",
    "rgb(37, 63, 140)",
  )
  await expect(heading.locator("[data-hero-ring]")).toHaveCount(10)
  const breadcrumb = hero.getByRole("navigation", {
    name: "Service breadcrumb",
  })
  await expect(
    breadcrumb.getByRole("link", { name: "All services" }),
  ).toHaveAttribute("href", "/explore/services")
  await expect(breadcrumb.getByText("Design", { exact: true })).toBeVisible()
  const banner = page.getByRole("banner")
  const brand = banner.getByRole("link", { name: "EXP Digital Solutions home" })
  const signUp = banner.getByRole("link", { name: "Sign up" })
  const brandBox = (await brand.boundingBox())!
  const signUpBox = (await signUp.boundingBox())!
  const cover = hero.getByRole("img", { name: "Service preview" })
  const coverBox = (await cover.boundingBox())!
  const headingBox = (await heading.boundingBox())!
  expect(headingBox.x).toBeCloseTo(brandBox.x)
  expect(headingBox.width).toBeGreaterThan(coverBox.width)
  expect(coverBox.x).toBeGreaterThan(headingBox.x + headingBox.width)
  expect(coverBox.x + coverBox.width).toBeCloseTo(signUpBox.x + signUpBox.width)
  const benefits = page.getByRole("region", { name: "Key benefits" })
  const benefitsHeading = benefits.getByRole("heading")
  const benefit = benefits
    .locator("summary")
    .filter({ hasText: "A clearer identity" })
  const description = benefits.getByText("Stand out.", { exact: true })
  const indicator = benefit.locator('[aria-hidden="true"] > span').last()
  expect((await benefit.boundingBox())!.x).toBeGreaterThan(
    (await benefitsHeading.boundingBox())!.x,
  )
  await expect(description).toBeHidden()
  await benefit.focus()
  await page.keyboard.press("Enter")
  await expect(description).toBeVisible()
  await expect(indicator).toHaveCSS("rotate", "90deg")
  await expect(page.locator("#module-reveal-mask")).toHaveCount(0)
  await expect(
    hero.getByRole("link", { name: "Start an inquiry" }),
  ).toHaveAttribute("href", "/explore/services/test-service/inquire")
  const contact = page.getByRole("region", { name: "Let’s work together." })
  const footer = page.getByRole("contentinfo")
  await expect(contact).toHaveCSS("width", "1536px")
  await expect(footer).toHaveCSS("margin-top", "0px")
  await expect(
    contact.getByRole("link", { name: "Start a project" }),
  ).toHaveAttribute("href", "/explore/services/test-service/inquire")
  await expect(footer.getByRole("link", { name: "Contact" })).toHaveAttribute(
    "href",
    "#contact",
  )
  await page.setViewportSize({ width: 320, height: 800 })
  expect((await heading.boundingBox())!.x).toBeCloseTo(
    (await brand.boundingBox())!.x,
  )
  expect((await benefit.boundingBox())!.y).toBeGreaterThan(
    (await benefitsHeading.boundingBox())!.y,
  )
  expect((await cover.boundingBox())!.y).toBeGreaterThan(
    (await hero.getByRole("link", { name: "Start an inquiry" }).boundingBox())!
      .y,
  )
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  )
})

test("a failed service cover leaves its category icon and details link available", async ({
  page,
}) => {
  await page.route("**/landing/converyn-product-discover.webp", (route) =>
    route.abort(),
  )
  await page.goto("/explore/services")
  const card = page.getByRole("link", { name: "View details for Test Service" })
  await expect(card.locator("svg.lucide-palette")).toBeVisible()
  await expect(card.locator("img")).toHaveCount(0)
  await expect(card).toHaveAttribute("href", "/explore/services/test-service")
})

test("old service links redirect to details that work without JavaScript", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
  })
  try {
    const page = await context.newPage()
    expect((await page.goto("/explore/services/service-1"))?.status()).toBe(200)
    await expect(page).toHaveURL("/explore/services/test-service")
    await expect(
      page.getByRole("heading", { name: "Test Service" }),
    ).toBeVisible()
    const benefit = page.getByText("A clearer identity", { exact: true })
    const description = page.getByText("Stand out.", { exact: true })
    await expect(description).toBeHidden()
    await benefit.click()
    await expect(description).toBeVisible()
  } finally {
    await context.close()
  }
})

test("missing service returns 404 and links back to the catalog", async ({
  page,
}) => {
  expect((await page.goto("/explore/services/missing-service"))?.status()).toBe(
    404,
  )
  await expect(
    page.getByRole("heading", { name: "Service not found" }),
  ).toBeVisible()
  await expect(
    page.getByRole("link", { name: "Explore services", exact: true }),
  ).toHaveAttribute("href", "/explore/services")
})

test("All services restores the service search, category, page, and view", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.route("**/api/public/services?*", async (route) => {
    const { searchParams } = new URL(route.request().url())
    await route.fulfill({
      json: {
        services: [
          {
            id: "service-1",
            slug: "test-service",
            name: "Test Service",
            description: "Description",
            imageUrl: null,
          },
        ],
        total: 13,
        pageSize: Number(searchParams.get("pageSize") ?? 12),
        page: Number(searchParams.get("page")),
      },
    })
  })
  await page.goto("/explore/services")
  await page.getByRole("searchbox", { name: "Search services" }).fill("Test")
  await expect(page).toHaveURL("/explore/services?q=Test")
  const design = page.getByRole("tab", { name: "Design", exact: true })
  const development = page.getByRole("tab", { name: "Development" })
  await design.focus()
  await page.keyboard.press("ArrowRight")
  await expect(development).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL("/explore/services?q=Test&category=code")
  await page.getByRole("button", { name: "Next", exact: true }).click()
  const servicePages = page.getByRole("navigation", { name: "Service pages" })
  await expect(servicePages.getByRole("status")).toContainText("Page 2 of 3")
  await page.getByRole("button", { name: "List view" }).click()
  await expect(page).toHaveURL(
    "/explore/services?q=Test&page=2&category=code&view=list",
  )
  await page
    .getByRole("link", { name: "View details for Test Service" })
    .click()
  await expect(page).toHaveURL("/explore/services/test-service")
  await expect(page.locator("#module-reveal-mask")).toHaveCount(0)
  await page.getByRole("link", { name: "All services" }).click()
  await expect(page.locator("#module-reveal-mask")).toHaveCount(0)
  await expect(page).toHaveURL(
    "/explore/services?q=Test&page=2&category=code&view=list",
  )
  await expect(page.locator("#module-reveal-mask")).toHaveCount(0)
  await expect(
    page.getByRole("searchbox", { name: "Search services" }),
  ).toHaveValue("Test")
  await expect(development).toHaveAttribute("aria-selected", "true")
  await expect(page.getByRole("button", { name: "List view" })).toHaveAttribute(
    "aria-pressed",
    "true",
  )
  await expect(servicePages.getByRole("status")).toContainText("Page 2 of 3")
})

test("a selected service leads to guest intake and shows the API receipt", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" })
  const pageErrors: Error[] = []
  page.on("pageerror", (error) => pageErrors.push(error))
  const keys: string[] = []
  const retryResponse = responseGate()
  await page.route(
    "**/api/public/services/service-1/inquiries",
    async (route) => {
      const body = route.request().postDataJSON()
      keys.push(body.submissionKey)
      expect(body).toMatchObject({
        fullName: "Alex Rivera III",
        email: "alex@example.com",
        agreed: true,
        termsAccepted: true,
        termsVersion: "1",
        website: "",
      })
      if (keys.length === 2) await retryResponse.promise
      await route.fulfill(
        keys.length === 1
          ? { status: 503, json: { error: "Please try again." } }
          : {
              status: 201,
              json: { inquiry: { id: "inquiry-123", status: "PENDING" } },
            },
      )
    },
  )

  await page.goto("/explore/services/test-service")
  await page.getByRole("link", { name: "Start an inquiry" }).click()
  await expect(page).toHaveURL("/explore/services/test-service/inquire")
  await page.reload()
  const back = page.getByRole("link", { name: "Back to Test Service service" })
  await expect(back).toHaveAttribute("href", "/explore/services/test-service")
  await expect(back).toHaveCSS("color", "rgb(32, 63, 140)")
  await expect(back).toHaveCSS("border-top-width", "0px")
  await back.click()
  await expect(page).toHaveURL("/explore/services/test-service")
  await page.getByRole("link", { name: "Start an inquiry" }).click()
  await expect(page.getByText("Selected service", { exact: false })).toHaveCSS(
    "border-inline-start-color",
    "rgb(47, 91, 255)",
  )
  await expect(
    page.getByRole("heading", { name: "Let's talk about your project." }),
  ).toBeVisible()
  await expect(page.getByLabel("Email")).toHaveAttribute(
    "placeholder",
    "you@example.com",
  )
  for (const width of [1440, 820, 390]) {
    await page.setViewportSize({ width, height: 844 })
    await expect(page.getByLabel("Message")).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
  }
  const submit = page.getByRole("button", { name: "Send inquiry" })
  await submit.click()
  await expect(page.getByLabel("First name")).toBeFocused()
  await expect(page.getByLabel("First name")).toHaveCSS("outline-style", "none")
  await expect(page.getByLabel("First name")).toHaveCSS(
    "border-color",
    "rgb(180, 35, 24)",
  )
  await page.getByLabel("First name").fill("Alex")
  await page.getByLabel("Last name").fill("Rivera")
  await page.getByLabel("Suffix (optional)").fill("III")
  await page.getByLabel("Email").fill("alex@example.com")
  await page.getByLabel("Contact number").fill("09123456789")
  await page.getByLabel("Subject").fill("Design project")
  await page
    .getByLabel("Message")
    .fill("I would like to discuss a design project.")
  await expect(submit).toHaveCSS("background-color", "rgb(32, 63, 140)")
  await expect(
    page.getByRole("link", { name: "Sign in to make a service request" }),
  ).toHaveCSS("color", "rgb(32, 63, 140)")
  const form = page.locator("form")
  await expect(
    form.getByRole("link", { name: "Terms of Use" }),
  ).toHaveAttribute("href", "/terms-of-use")
  await expect(
    form.getByRole("link", { name: "Privacy Policy" }),
  ).toHaveAttribute("href", "/privacy-policy")
  await submit.click()
  await expect(
    page.getByRole("alert").filter({ hasText: "Agree to the terms" }),
  ).toBeVisible()
  expect(keys).toHaveLength(0)
  await page
    .getByRole("checkbox", { name: /I agree to the Terms of Use/ })
    .check()
  await submit.click()
  await expect(
    page.getByRole("alert").filter({
      hasText: "Acknowledge that an inquiry does not confirm a booking.",
    }),
  ).toBeVisible()
  expect(keys).toHaveLength(0)
  await page
    .getByRole("checkbox", {
      name: "I understand that an inquiry does not confirm a booking.",
    })
    .check()
  await submit.click()
  await expect(
    page.getByRole("alert").filter({ hasText: "Please try again." }),
  ).toBeVisible()
  try {
    await submit.click()
    await expect(
      page.getByRole("button", { name: "Sending inquiry…" }),
    ).toBeDisabled()
    await expect(
      page.getByRole("status").filter({ hasText: "Sending inquiry…" }),
    ).toHaveCount(1)
  } finally {
    retryResponse.resolve()
  }
  await expect(
    page.getByRole("heading", { name: "Inquiry received" }),
  ).toBeFocused()
  await expect(page.getByText("INQ-inquiry-123", { exact: true })).toBeVisible()
  await expect(
    page.getByText("Keep this reference for future follow-ups with our team."),
  ).toBeVisible()
  await expect(page.getByText("Received", { exact: true })).toBeVisible()
  await expect(page.locator("body")).toHaveCSS("color-scheme", "light")
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"])
  const copy = page.getByRole("button", { name: "Copy inquiry reference" })
  await copy.focus()
  await page.keyboard.press("Enter")
  await expect(
    page.getByRole("status").filter({ hasText: "Copied" }),
  ).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "INQ-inquiry-123",
  )
  await expect(page.getByText("Copied", { exact: true })).toHaveCount(0)
  await expect(page.getByText("Test Service", { exact: true })).toBeVisible()
  const returnLink = page.getByRole("link", { name: "Browse services" })
  const confirmationHeading = page.getByRole("heading", {
    name: "Inquiry received",
  })
  await expect(returnLink).toHaveCSS("background-color", "rgb(32, 63, 140)")
  for (const width of [1440, 820, 390]) {
    await page.setViewportSize({ width, height: 844 })
    await expect(returnLink).toBeVisible()
    const icon = await confirmationHeading.locator("svg").boundingBox()
    const text = await confirmationHeading
      .getByText("Inquiry received")
      .boundingBox()
    expect(icon!.x + icon!.width).toBeLessThan(text!.x)
    expect(
      Math.abs(icon!.y + icon!.height / 2 - text!.y - text!.height / 2),
    ).toBeLessThan(2)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width)
  }
  expect(keys).toEqual([keys[0], keys[0]])
  expect(pageErrors).toEqual([])
  await returnLink.click()
  await expect(page).toHaveURL("/explore/services")
})

test("public entry points retain light styling under dark system preference", async ({
  page,
}) => {
  test.setTimeout(60_000)
  await page.emulateMedia({ colorScheme: "dark" })
  for (const path of [
    "/",
    "/explore/services",
    "/explore/services/test-service",
    "/explore/services/test-service/inquire",
    "/login",
    "/register",
  ]) {
    expect((await page.goto(path))?.ok()).toBe(true)
    await expect(page.locator("body")).not.toHaveAttribute(
      "data-portal-appearance",
    )
    await expect(page.locator("body")).toHaveCSS("color-scheme", "light")
  }
})
