import { expect, test } from "@playwright/test"

for (const route of ["/login", "/register", "/internal/login"]) {
  test(`${route} fetches its preloaded font without waiting for CSS`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const fonts: string[] = []
    page.on("request", (request) => {
      if (request.resourceType() === "font") fonts.push(request.url())
    })
    let releaseStyles!: () => void
    const stylesReleased = new Promise<void>((resolve) => {
      releaseStyles = resolve
    })
    await page.route("**/_next/static/**/*.css", async (request) => {
      await stylesReleased
      await request.continue()
    })

    let preloadedFont: string
    try {
      // Holding CSS makes a font discovered through @font-face unable to load.
      const fontRequest = page.waitForRequest(
        (request) => request.resourceType() === "font",
        { timeout: 5000 },
      )
      const response = await page.goto(route, { waitUntil: "commit" })
      preloadedFont = (await fontRequest).url()
      const link = await response?.headerValue("link")
      expect(link).toContain(
        `<${new URL(preloadedFont).pathname}>; rel=preload; as="font"; crossorigin=""`,
      )
    } finally {
      releaseStyles()
    }

    await page.waitForLoadState("load")
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    await expect(
      page.getByLabel("Email address", { exact: true }),
    ).toBeVisible()
    // The preloaded resource must be reused by CSS instead of downloading twice.
    expect(fonts).toEqual([preloadedFont])
  })
}

test("guest login form is visible before JavaScript hydrates", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  const response = await page.goto(`${baseURL}/login`)
  expect(response?.status()).toBe(200)
  await expect(page.getByLabel("Email address", { exact: true })).toBeVisible()
  await expect(page.getByLabel("Password", { exact: true })).toBeVisible()
  await expect(page.locator("main[lang]")).toHaveCSS("display", "grid")
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator("main[lang]")).toHaveCSS("display", "block")
  await expect(page.locator("aside")).toBeHidden()
  await context.close()
})

test("client workflow responds to keyboard controls with reduced motion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1350, height: 940 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/login")
  const panel = page.getByRole("complementary", { name: "Converyn community" })
  const discuss = panel.getByRole("button", { name: "Discuss.", exact: true })
  const quote = panel.getByRole("button", { name: "Quote.", exact: true })
  await expect(discuss).toHaveAttribute("aria-current", "step")
  await quote.press("Enter")
  await expect(quote).toHaveAttribute("aria-current", "step")
  await expect(discuss).not.toHaveAttribute("aria-current")
  await expect(
    panel.getByRole("heading", { name: /Instant quotations/ }),
  ).toBeVisible()
})

for (const route of ["/login", "/register"]) {
  test(`${route} puts the workflow to the right and collapses below 850px`, async ({
    page,
  }, testInfo) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.setViewportSize({ width: 1440, height: 720 })
    await page.goto(route)
    const form = page.locator("main form")
    const panel = page.getByRole("complementary", {
      name: "Converyn community",
    })
    const brand = page.getByRole("link", { name: "Converyn home" })
    const language = page.getByRole("button", { name: "Language: English" })
    const formBox = await form.boundingBox()
    const panelBox = await panel.boundingBox()
    expect(formBox && panelBox && formBox.x + formBox.width <= panelBox.x).toBe(
      true,
    )
    await expect(brand).toBeVisible()
    await expect(language).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
    await expect(
      page.getByRole("navigation", { name: "Legal" }),
    ).toBeInViewport()
    await page.screenshot({ path: testInfo.outputPath("desktop.png") })

    await page.setViewportSize({ width: 850, height: 900 })
    await expect(panel).toBeVisible()
    await page.setViewportSize({ width: 849, height: 900 })
    await expect(panel).toBeHidden()
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(brand).toBeVisible()
    await expect(language).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
    await expect(
      form.getByRole("button", { name: /Sign In|Create Account/ }),
    ).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390)
    await page.screenshot({
      path: testInfo.outputPath("mobile.png"),
      fullPage: true,
    })
  })
}
