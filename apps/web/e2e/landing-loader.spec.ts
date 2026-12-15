import { expect, test } from "@playwright/test"

test("the logo begins drawing on reload before hydration", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.goto("/")
  await expect(
    page.getByRole("link", { name: "Explore Services", exact: true }).first(),
  ).toBeVisible()
  await page.route("**/_next/static/**/*.js", (route) => route.abort())
  await page.reload({ waitUntil: "commit" })
  await expect(
    page.getByRole("status", { name: "Loading EXP Digital Solutions" }),
  ).toBeVisible()
  const paths = page.locator("[data-logo-fill] [data-draw]")
  await expect(paths).toHaveCount(8)
  const lastPath = paths.last()
  const dashOffset = (element: Element) =>
    Number.parseFloat(getComputedStyle(element).strokeDashoffset)
  await expect.poll(() => lastPath.evaluate(dashOffset)).toBeLessThan(1.01)
  await expect.poll(() => lastPath.evaluate(dashOffset)).toBe(0)
})

test("a fresh homepage visit shows the logo loader and releases the page", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.goto("/")
  const loader = page.getByRole("status", {
    name: "Loading EXP Digital Solutions",
  })
  await expect(loader).toBeVisible()
  await expect
    .poll(async () =>
      Number(
        await loader.locator("[data-x-reveal]").getAttribute("stroke-width"),
      ),
    )
    .toBeGreaterThan(0)
  await expect(loader).toBeHidden({ timeout: 10000 })
  await expect(
    page.getByRole("link", { name: "Explore Services", exact: true }).first(),
  ).toBeVisible()
  await page.reload({ waitUntil: "commit" })
  await expect(loader).toBeVisible()
  await expect(loader).toBeHidden()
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
