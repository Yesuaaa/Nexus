import { expect, test } from "@playwright/test"

test("the logo draws before hydration on a fresh visit and stays hidden on reload", async ({
  page,
}) => {
  await page.emulateMedia({
    colorScheme: "light",
    reducedMotion: "no-preference",
  })
  await page.route("**/_next/static/**/*.js", (route) => route.abort())
  await page.goto("/", { waitUntil: "commit" })
  const loader = page.getByRole("status", {
    name: "Loading EXP Digital Solutions",
    includeHidden: true,
  })
  await expect(loader).toBeVisible()
  await expect(loader.locator("[data-x-overlay]")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  )
  const paths = page.locator("[data-logo-fill] [data-draw]")
  await expect(paths).toHaveCount(8)
  const lastPath = paths.last()
  const dashOffset = (element: Element) =>
    Number.parseFloat(getComputedStyle(element).strokeDashoffset)
  await expect.poll(() => lastPath.evaluate(dashOffset)).toBeLessThan(1.01)
  await expect.poll(() => lastPath.evaluate(dashOffset)).toBe(0)

  await page.reload({ waitUntil: "commit" })
  await expect(loader).toBeAttached()
  await expect(loader).toBeHidden()
})

test("the homepage cuts a thin EXP X before sliding four panels outward", async ({
  page,
}) => {
  await page.emulateMedia({
    colorScheme: "dark",
    reducedMotion: "no-preference",
  })
  const heroRequest = Promise.withResolvers<void>()
  const releaseHero = Promise.withResolvers<void>()
  await page.route(
    "**/landing/exp-stop-the-scroll-poster.webp",
    async (route) => {
      heroRequest.resolve()
      await releaseHero.promise
      await route.continue()
    },
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await heroRequest.promise
  const loader = page.getByRole("status", {
    name: "Loading EXP Digital Solutions",
  })
  const overlay = loader.locator("[data-x-overlay]")
  const wipe = loader.locator("[data-x-reveal] line")
  const content = page.locator("[data-landing-page]").locator("..")
  const headline = content.locator("h1 [data-reveal-line]")
  const media = content.locator("[data-showreel-image]")
  const preview = media.locator("..")
  const dimensions = (element: HTMLElement) => [
    element.offsetWidth,
    element.offsetHeight,
  ]
  const previewSize = await preview.evaluate(dimensions)
  try {
    await expect(loader).toBeVisible()
    await expect(overlay).toHaveCSS("background-color", "rgb(255, 255, 255)")
    await loader.locator("[data-logo-fill]").evaluate(async (logo) => {
      await Promise.all(
        logo
          .getAnimations({ subtree: true })
          .map((animation) => animation.finished),
      )
    })
    await expect(wipe).toHaveCount(2)
    await expect(wipe.first()).toHaveCSS("stroke-width", "0px")
    await expect(content).toHaveCSS("opacity", "0.94")
    await expect(headline).toHaveCount(3)
    await expect(headline.first()).toHaveCSS("animation-play-state", "paused")
    await expect(headline.nth(1)).toHaveCSS("animation-delay", "0.08s")
    await expect(media).toHaveCSS("scale", "1.08")
    await expect(overlay).toHaveCSS("opacity", "1")
    await expect(wipe.first().locator("..")).toHaveAttribute(
      "transform",
      "rotate(-47)",
    )
    await expect(wipe.last().locator("..")).toHaveAttribute(
      "transform",
      "rotate(47)",
    )
  } finally {
    releaseHero.resolve()
  }

  await page.waitForFunction(() => {
    const wipe = document.querySelector("[data-x-reveal] line")
    const overlay = document.querySelector("[data-x-overlay]")
    const panels = document.querySelectorAll("[data-x-panel]")
    if (!wipe || !overlay || panels.length !== 4) return false
    const width = Number.parseFloat(getComputedStyle(wipe).strokeWidth)
    return (
      width > 0 &&
      width <= 3 &&
      getComputedStyle(overlay).opacity === "1" &&
      Array.from(panels).every(
        (panel) => getComputedStyle(panel).transform === "none",
      )
    )
  })
  await page.waitForFunction(() => {
    const left = document.querySelector('[data-x-panel="left"]')
    const right = document.querySelector('[data-x-panel="right"]')
    const top = document.querySelector('[data-x-panel="top"]')
    const bottom = document.querySelector('[data-x-panel="bottom"]')
    const overlay = document.querySelector("[data-x-overlay]")
    const content = document.querySelector("[data-landing-page]")?.parentElement
    if (!left || !right || !top || !bottom || !overlay || !content) return false
    const matrix = (panel: Element) =>
      new DOMMatrixReadOnly(getComputedStyle(panel).transform)
    const overlayOpacity = Number(getComputedStyle(overlay).opacity)
    const pageStyle = getComputedStyle(content)
    const scale = new DOMMatrixReadOnly(pageStyle.transform).a
    return (
      matrix(left).e < 0 &&
      matrix(right).e > 0 &&
      matrix(top).f < 0 &&
      matrix(bottom).f > 0 &&
      matrix(left).f === 0 &&
      matrix(right).f === 0 &&
      matrix(top).e === 0 &&
      matrix(bottom).e === 0 &&
      overlayOpacity > 0 &&
      overlayOpacity < 1 &&
      scale > 0.985 &&
      scale < 1 &&
      Number(pageStyle.opacity) < 1
    )
  })
  await expect(loader).toBeHidden()
  await expect(headline.last()).toHaveCSS("animation-play-state", "running")
  await page.waitForFunction(() => {
    const image = document.querySelector("[data-showreel-image]")
    if (!image) return false
    const scale = Number(getComputedStyle(image).scale)
    return scale > 1 && scale < 1.08
  })
  await expect(media).toHaveCSS("scale", "none")
  expect(await preview.evaluate(dimensions)).toEqual(previewSize)
  await expect(content).toHaveCSS("opacity", "1")
  await expect(content).toHaveCSS("transform", "none")
  await expect(
    page.getByRole("link", { name: "Explore services", exact: true }).first(),
  ).toBeVisible()
  await page.reload({ waitUntil: "commit" })
  await expect(
    page.getByRole("link", { name: "Explore services", exact: true }).first(),
  ).toBeVisible()
  await expect(
    page.getByRole("status", {
      name: "Loading EXP Digital Solutions",
      includeHidden: true,
    }),
  ).toHaveCount(0)
})

test("reduced motion releases the homepage and navigation does not replay the intro", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/")
  await expect(
    page.getByRole("status", { name: "Loading EXP Digital Solutions" }),
  ).toBeHidden()
  await expect(page.locator("h1 [data-reveal-line]").first()).toHaveCSS(
    "animation-name",
    "none",
  )
  await expect(page.locator("[data-hero-ring]").first()).toHaveCSS(
    "animation-name",
    "none",
  )
  await expect(page.locator("[data-showreel-image]")).toHaveCSS(
    "animation-name",
    "none",
  )
  await page
    .getByRole("link", { name: "Explore services", exact: true })
    .first()
    .click()
  await expect(page).toHaveURL(/\/explore\/services/)
  await page.goBack()
  await expect(
    page.getByRole("status", { name: "Loading EXP Digital Solutions" }),
  ).toHaveCount(0)
})
