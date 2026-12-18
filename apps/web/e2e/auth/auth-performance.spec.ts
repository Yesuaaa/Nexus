import { expect, test } from "@playwright/test"

test("login and registration labels float for focus and filled values", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  for (const path of ["/login", "/internal/login", "/register"]) {
    await page.goto(path)
    const input = page.locator("#email")
    const label = page.locator('label[for="email"]')
    const password = page.locator("#password")
    const pageBackground = await page
      .locator("main")
      .evaluate((element) => getComputedStyle(element).backgroundColor)
    const expectedBackground = pageBackground
    await expect(input).toHaveCSS("background-color", expectedBackground)
    await expect(password).toHaveCSS("background-color", expectedBackground)
    await expect(label).toHaveCSS("background-color", expectedBackground)
    const labelOffset = () =>
      label.evaluate((element) => {
        const input = document.getElementById("email")!
        return (
          element.getBoundingClientRect().top -
          input.getBoundingClientRect().top
        )
      })
    const initial = await labelOffset()
    await input.focus()
    const focused = await labelOffset()
    expect(focused).toBeLessThan(initial)
    await input.fill("person@example.com")
    await input.blur()
    expect(await labelOffset()).toBeCloseTo(focused, 0)
    await input.fill("")
    await input.blur()
    expect(await labelOffset()).toBeCloseTo(initial, 0)

    const passwordLabel = page.locator('label[for="password"]')
    const passwordOffset = () =>
      passwordLabel.evaluate((element) => {
        const input = document.getElementById("password")!
        return (
          element.getBoundingClientRect().top -
          input.getBoundingClientRect().top
        )
      })
    const emptyPassword = await passwordOffset()
    await password.fill("password123!")
    await page
      .getByRole("button", { name: "Show password", exact: true })
      .click()
    await page
      .getByRole("button", { name: "Hide password", exact: true })
      .blur()
    expect(await passwordOffset()).toBeLessThan(emptyPassword)
  }
})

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
      page.getByLabel(
        route === "/internal/login" ? "Work email" : "Email address",
        {
          exact: true,
        },
      ),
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

test("staff login keeps the artwork inside the desktop container and the form usable on mobile", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/internal/login")

  const main = page.getByRole("main")
  const form = main.locator("form")
  const artwork = main.locator("[data-staff-login-artwork]")
  await expect(
    main.getByRole("heading", { name: "Staff sign in" }),
  ).toBeVisible()
  await expect(
    main.getByText("Use your workforce credentials to continue."),
  ).toBeVisible()
  await expect(form.getByLabel("Work email", { exact: true })).toHaveCSS(
    "height",
    "44px",
  )
  await expect(form.getByLabel("Password", { exact: true })).toHaveCSS(
    "height",
    "44px",
  )
  await expect(
    form.getByRole("link", { name: "Forgot password?" }),
  ).toHaveAttribute("href", "/forgot-password?portal=workforce")
  await expect(
    main.getByText("Need access? Contact your department head."),
  ).toBeVisible()
  await expect(main.locator('a[href="/login"]')).toHaveCount(0)
  await expect(main.getByText(/preview with sample credentials/i)).toHaveCount(
    0,
  )
  await expect(main).toHaveCSS("background-image", "none")
  await expect(artwork).toHaveCSS("background-image", /linear-gradient/)
  await expect(artwork.locator("[data-staff-login-rings]")).toBeVisible()
  await expect(artwork.locator("img")).toHaveAttribute(
    "src",
    "/auth/exp-logo-white.svg",
  )
  await expect(artwork.locator("img")).toHaveJSProperty("complete", true)

  const formBox = await form.boundingBox()
  const artworkBox = await artwork.boundingBox()
  if (!formBox || !artworkBox)
    throw new Error("Staff login columns are missing")
  expect(formBox.x + formBox.width).toBeLessThan(artworkBox.x)
  expect(
    await artwork.evaluate((panel) => {
      const frame = panel.parentElement!.getBoundingClientRect()
      const inset = panel.getBoundingClientRect()
      return Math.min(
        inset.top - frame.top,
        frame.right - inset.right,
        frame.bottom - inset.bottom,
      )
    }),
  ).toBeGreaterThan(0)
  await expect(artwork).not.toHaveCSS("border-top-left-radius", "0px")

  await page.setViewportSize({ width: 320, height: 640 })
  await expect(artwork).toBeHidden()
  await expect(main).toHaveCSS("background-image", "none")
  await expect(
    form.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  )
})

test("client photo carousel responds to keyboard controls with reduced motion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1350, height: 940 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/login")
  const panel = page.getByRole("complementary", {
    name: "EXP Digital Solutions community",
  })
  const first = panel.getByRole("button", { name: "Show photo 1", exact: true })
  const second = panel.getByRole("button", {
    name: "Show photo 2",
    exact: true,
  })
  const third = panel.getByRole("button", { name: "Show photo 3", exact: true })
  await expect(first).toHaveAttribute("aria-current", "true")
  await expect(panel.getByRole("heading")).toHaveText(
    "Your projects, in one place.",
  )
  await second.press("Enter")
  await expect(second).toHaveAttribute("aria-current", "true")
  await expect(first).not.toHaveAttribute("aria-current")
  await expect(panel.locator("picture").nth(1)).toHaveCSS("opacity", "1")
  await expect(panel.getByRole("heading")).toHaveText(
    "Your next idea starts here.",
  )
  await expect(
    panel.getByRole("heading").locator("[data-reveal-line]").first(),
  ).toHaveCSS("animation-name", "none")
  await third.press("Space")
  await expect(third).toHaveAttribute("aria-current", "true")
  await expect(panel.locator("picture").nth(2)).toHaveCSS("opacity", "1")
})

for (const route of ["/login", "/register"]) {
  test(`${route} reveals the active panel headline on entry and slide changes`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.emulateMedia({ reducedMotion: "no-preference" })
    await page.goto(route)

    const panel = page.getByRole("complementary", {
      name: "EXP Digital Solutions community",
    })
    const heading = panel.getByRole("heading")
    const lines = heading.locator("[data-reveal-line]")
    await expect(lines.first()).toHaveCSS(
      "animation-name",
      "landing-text-reveal",
    )
    await expect(lines.last()).toHaveCSS("animation-delay", "0.15s")

    const firstSlide = route === "/login" ? 1 : 2
    await panel.getByRole("button", { name: "Show photo 3" }).click()
    await expect(heading).toHaveText("Better work, together.")
    await expect(lines.first()).toHaveCSS(
      "animation-name",
      "landing-text-reveal",
    )
    await expect(
      panel.locator('h2[aria-hidden="true"] [data-reveal-line]').first(),
    ).toHaveCSS("animation-name", "none")

    await panel
      .getByRole("button", { name: "Show photo " + firstSlide })
      .click()
    await expect(lines.last()).toHaveCSS(
      "animation-name",
      "landing-text-reveal",
    )
  })

  test(`${route} puts the blue-tinted photos to the left and collapses below 850px`, async ({
    page,
  }, testInfo) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.setViewportSize({ width: 1440, height: 720 })
    await page.goto(route)
    const form = page.locator("main form")
    const panel = page.getByRole("complementary", {
      name: "EXP Digital Solutions community",
    })
    const brand = page.getByRole("link", { name: "EXP Digital Solutions home" })
    const language = page.getByRole("button", { name: "Language: English" })
    const formBox = await form.boundingBox()
    const panelBox = await panel.boundingBox()
    expect(
      formBox && panelBox && panelBox.x + panelBox.width <= formBox.x,
    ).toBe(true)
    expect(panelBox?.x).toBeGreaterThan(0)
    expect(panelBox?.y).toBeGreaterThan(0)
    await expect(panel).not.toHaveCSS("border-top-left-radius", "0px")
    await expect(panel.locator("[data-hero-rings]")).toBeVisible()
    await expect(panel.locator("source")).toHaveCount(3)
    const firstPhoto = panel.locator("img").nth(route === "/register" ? 1 : 0)
    await expect(firstPhoto).toHaveJSProperty("complete", true)
    expect(
      await firstPhoto.evaluate((img: HTMLImageElement) => img.naturalWidth),
    ).toBeGreaterThan(1)
    await expect(panel.locator("[data-client-photo-overlay]")).toHaveCSS(
      "background-image",
      /linear-gradient/,
    )
    await expect(brand).toBeVisible()
    await expect(brand).toHaveText("")
    await expect(page.getByRole("link", { name: /staff portal/i })).toHaveCount(
      0,
    )
    await expect(
      page.getByText(/preview with sample credentials/i),
    ).toHaveCount(0)
    await expect(language).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
    await page.screenshot({ path: testInfo.outputPath("desktop.png") })
    const legal = page.getByRole("navigation", { name: "Legal" })
    await legal.scrollIntoViewIfNeeded()
    await expect(legal).toBeInViewport()

    await page.setViewportSize({ width: 850, height: 900 })
    await expect(panel).toBeVisible()
    if (route === "/register") {
      const lines = panel.getByRole("heading").locator("[data-reveal-line]")
      await expect(lines).toHaveText(["Your next idea", "starts here."])
      const heading = await panel.getByRole("heading").boundingBox()
      const panelBounds = await panel.boundingBox()
      expect(heading).not.toBeNull()
      expect(panelBounds).not.toBeNull()
      expect(heading!.x + heading!.width).toBeLessThanOrEqual(
        panelBounds!.x + panelBounds!.width,
      )
    }
    await page.setViewportSize({ width: 849, height: 900 })
    await expect(panel).toBeHidden()
    await page.setViewportSize({ width: 390, height: 844 })
    const mobilePhotoRequests: string[] = []
    page.on("request", (request) => {
      if (
        /\/(auth\/client-(desk|laptop)|landing\/converyn-team-strategy)\.webp$/.test(
          request.url(),
        )
      )
        mobilePhotoRequests.push(request.url())
    })
    await page.reload()
    await expect(brand).toBeVisible()
    await expect(language).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
    await expect(
      form.getByRole("button", { name: /Sign In|Create Account/ }),
    ).toBeInViewport()
    await expect(form.getByLabel("Email address", { exact: true })).toHaveCSS(
      "height",
      "44px",
    )
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390)
    expect(mobilePhotoRequests).toEqual([])
    await page.screenshot({
      path: testInfo.outputPath("mobile.png"),
      fullPage: true,
    })
  })
}
