import { expect, test } from "@playwright/test"

test("the About page uses the supplied images, videos, and awards", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1296, height: 900 })
  await page.goto("/about")

  const intro = page.getByRole("region", { name: "About EXP." })
  await expect(intro.getByRole("heading")).toBeVisible()
  await expect(intro.locator("[data-hero-ring]")).toHaveCount(10)
  await expect(
    page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", { name: "About" }),
  ).toHaveAttribute("aria-current", "page")
  const video = page.getByRole("button", { name: "Expand with the Experts" })
  await expect(video).toHaveAttribute("aria-haspopup", "dialog")
  await expect(video.locator("img")).toHaveJSProperty("naturalWidth", 1024)
  const stats = page.locator('dl[aria-label="EXP in numbers"]')
  await expect(stats.locator("dd .sr-only")).toHaveText([
    "10+",
    "100M+",
    "5,000+",
    "100+",
    "5★",
  ])
  await expect(stats.locator('dd [aria-hidden="true"]:visible')).toHaveCount(0)

  const work = page.getByRole("region", { name: "What we do." })
  const meeting = work.getByRole("img", { name: "The EXP team in a meeting" })
  await expect(meeting).toHaveJSProperty("naturalWidth", 1024)
  await expect(
    work.getByRole("link", { name: "Talk to an EXPert" }),
  ).toHaveAttribute("href", "#contact")
  const workHeading = work.getByRole("heading")
  expect((await meeting.boundingBox())!.x).toBeGreaterThan(
    (await workHeading.boundingBox())!.x,
  )
  await expect(
    page.getByRole("region", { name: "Clarence Yarte." }).getByRole("img"),
  ).toBeVisible()

  const awards = page.getByRole("region", { name: "Our awards." })
  await expect(
    awards.getByRole("button", { name: "Watch the ceremony" }),
  ).toHaveAttribute("aria-haspopup", "dialog")
  const years = awards.locator("details")
  await expect(years.locator("summary")).toHaveText(["2023", "2022", "2021"])
  await expect(awards.locator("details[open]")).toHaveCount(0)
  for (const [index, count] of [4, 3, 1].entries()) {
    await years.nth(index).locator("summary").click()
    await expect(awards.locator("details[open]")).toHaveCount(1)
    await expect(years.nth(index).locator("li:visible")).toHaveCount(count)
  }
  await expect(
    page.getByRole("heading", { name: "Our mission." }),
  ).toBeVisible()
  await expect(page.getByRole("heading", { name: "Our vision." })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Our EXPerts." })).toHaveCount(
    0,
  )
  const contact = page.getByRole("region", { name: "Let’s work together." })
  await expect(
    contact.getByRole("link", { name: "Start a project" }),
  ).toHaveAttribute("href", "/explore/services")
  await expect(
    page.getByRole("contentinfo").getByRole("link", { name: "Contact" }),
  ).toHaveAttribute("href", "#contact")

  await page.setViewportSize({ width: 320, height: 800 })
  expect((await meeting.boundingBox())!.y).toBeGreaterThan(
    (await workHeading.boundingBox())!.y,
  )
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  )
})

test("About stats count up when scrolled into view", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.setViewportSize({ width: 1296, height: 590 })
  await page.goto("/about")

  const stats = page.locator('dl[aria-label="EXP in numbers"]')
  const values = stats.locator('dd [aria-hidden="true"]')
  await expect(stats).not.toBeInViewport()
  await expect(values).toHaveText(["0+", "0M+", "0+", "0+", "0★"])

  const advanced = await values.nth(1).evaluate(async (element) => {
    element.scrollIntoView({ block: "center", behavior: "instant" })
    const deadline = performance.now() + 3000
    while (performance.now() < deadline) {
      await new Promise(requestAnimationFrame)
      const count = Number.parseInt(element.textContent ?? "", 10)
      if (count > 0 && count < 100) return true
    }
    return false
  })
  expect(advanced).toBe(true)
  await expect(values).toHaveText(["10+", "100M+", "5,000+", "100+", "5★"])
})

test("both About videos open and close an embedded player after client-side navigation", async ({
  page,
}) => {
  const requests: string[] = []
  await page.route(
    "https://www.youtube-nocookie.com/embed/**",
    async (route) => {
      requests.push(new URL(route.request().url()).pathname)
      await route.fulfill({
        contentType: "text/html",
        body: "<!doctype html><title>Test player</title><h1>Video frame loaded</h1>",
      })
    },
  )
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1296, height: 900 })
  await page.goto("/")
  await expect(page.locator("[data-landing-intro]")).toHaveCount(0)
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "About" })
    .click()
  await expect(page).toHaveURL("/about")
  expect(requests).toEqual([])

  for (const [label, title, id] of [
    ["Expand with the Experts", "Expand with the Experts", "My9sPOb0tHo"],
    ["Watch the ceremony", "Golden Globe Awards 2022", "m32W6F7u6Mw"],
  ]) {
    if (id === "m32W6F7u6Mw") {
      await page.setViewportSize({ width: 390, height: 844 })
    }
    const trigger = page.getByRole("button", { name: label })
    await trigger.click()
    const dialog = page.getByRole("dialog", { name: title })
    await expect(dialog).toBeVisible()
    const iframe = dialog.locator("iframe")
    await expect(iframe).toHaveAttribute(
      "src",
      `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1`,
    )
    await expect(iframe).toHaveAttribute(
      "referrerpolicy",
      "strict-origin-when-cross-origin",
    )
    await expect(
      iframe
        .contentFrame()
        .getByRole("heading", { name: "Video frame loaded" }),
    ).toBeVisible()
    await expect(
      dialog.getByRole("link", { name: "Watch on YouTube" }),
    ).toHaveAttribute("href", `https://www.youtube.com/watch?v=${id}`)
    if (id === "m32W6F7u6Mw") {
      await page.setViewportSize({ width: 844, height: 390 })
      await expect
        .poll(async () => {
          const frame = await dialog.boundingBox()
          return !!frame && frame.y >= 0 && frame.y + frame.height <= 390
        })
        .toBe(true)
    }
    const close = dialog.getByRole("button", { name: "Close video" })
    await expect(close).toBeFocused()
    if (id === "My9sPOb0tHo") await page.keyboard.press("Escape")
    else await close.click()
    await expect(dialog).toHaveCount(0)
    await expect(trigger).toBeFocused()
  }
  expect(requests).toEqual(["/embed/My9sPOb0tHo", "/embed/m32W6F7u6Mw"])
})
