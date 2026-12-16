import { expect, test } from "@playwright/test"

test("the logo draws before hydration on a fresh visit and stays hidden on reload", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.route("**/_next/static/**/*.js", (route) => route.abort())
  await page.goto("/", { waitUntil: "commit" })
  const loader = page.getByRole("status", {
    name: "Loading EXP Digital Solutions",
    includeHidden: true,
  })
  await expect(loader).toBeVisible()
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

test("the homepage logo fades out before the X-shaped wipe", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.goto("/")
  const loader = page.getByRole("status", {
    name: "Loading EXP Digital Solutions",
  })
  await expect(loader).toBeVisible()
  await page.waitForFunction(() => {
    const logo = document.querySelector("[data-logo-fill]")?.parentElement
    const wipe = document.querySelector("[data-x-reveal]")
    if (!logo || !wipe) return false
    const opacity = Number(getComputedStyle(logo).opacity)
    return (
      opacity > 0 && opacity < 1 && wipe.getAttribute("stroke-width") === "0"
    )
  })
  await expect
    .poll(async () =>
      Number(
        await loader.locator("[data-x-reveal]").getAttribute("stroke-width"),
      ),
    )
    .toBeGreaterThan(0)
  await expect(loader.locator("[data-logo-fill]").locator("..")).toHaveCSS(
    "opacity",
    "0",
  )
  await expect(loader).toBeHidden({ timeout: 10000 })
  await expect(
    page.getByRole("link", { name: "Explore Services", exact: true }).first(),
  ).toBeVisible()
  await page.reload({ waitUntil: "commit" })
  await expect(
    page.getByRole("link", { name: "Explore Services", exact: true }).first(),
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
  await page
    .getByRole("link", { name: "Explore Services", exact: true })
    .first()
    .click()
  await expect(page).toHaveURL(/\/explore\/services/)
  await page.goBack()
  await expect(
    page.getByRole("status", { name: "Loading EXP Digital Solutions" }),
  ).toHaveCount(0)
})
