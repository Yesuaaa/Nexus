import { expect, test } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "../regression-support"

configureRegressionTest()

for (const width of [320, 375, 390, 768, 1024]) {
  test(`Reports navigation at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 620 })
    await restoreSession(page, "ADMIN")
    await page.goto("/billing-finance/reports/revenue")
    const sidebar = page.getByRole("complementary", {
      name: "Primary navigation",
    })
    const reports = sidebar.getByRole("button", {
      name: "Reports",
      exact: true,
    })
    const project = "Project Financial Performance"
    if (width < 768) {
      await page.getByRole("button", { name: "Open navigation menu" }).click()
      await expect(sidebar).toBeVisible()
      await expect(reports).toHaveAttribute("aria-expanded", "true")
      const expenses = sidebar.getByRole("button", {
        name: "Expenses",
        exact: true,
      })
      if ((await expenses.getAttribute("aria-expanded")) === "false")
        await expenses.click()
      await expect(
        sidebar.getByRole("link", { name: "Expense Records" }),
      ).toBeVisible()
      await expect(
        sidebar.getByRole("link", { name: "Revenue Overview" }),
      ).toHaveAttribute("aria-current", "page")
      await page.screenshot({ path: info.outputPath("reports.png") })
      await sidebar.getByRole("link", { name: project, exact: true }).click()
      await expect(sidebar).toBeHidden()
      await expect(
        page.getByRole("button", { name: "Open navigation menu" }),
      ).toHaveAttribute("aria-expanded", "false")
    } else {
      const collapse = sidebar.getByRole("button", { name: "Collapse sidebar" })
      if (await collapse.isVisible()) await collapse.click()
      await reports.press("Enter")
      const menu = page.getByRole("menu")
      await expect(
        menu.getByRole("menuitem", { name: "Expense Overview", exact: true }),
      ).toHaveText("Expense Overview")
      await expect(
        menu.getByRole("menuitem", { name: "Revenue Overview", exact: true }),
      ).toHaveAttribute("aria-current", "page")
      await expect(
        menu.getByRole("menuitem", { name: "Expense Records", exact: true }),
      ).toBeVisible()
      const item = menu.getByRole("menuitem", { name: project, exact: true })
      expect(
        await item.evaluate((node) => {
          const text = document.createRange()
          text.selectNodeContents(node)
          const label = text.getBoundingClientRect()
          const menuBox = node.closest("[role=menu]")!.getBoundingClientRect()
          return (
            label.right <= menuBox.right &&
            menuBox.left >= 0 &&
            menuBox.right <= innerWidth &&
            menuBox.top >= 0 &&
            menuBox.bottom <= innerHeight
          )
        }),
      ).toBe(true)
      await page.screenshot({ path: info.outputPath("reports.png") })
      await menu.press("Escape")
      await expect(reports).toBeFocused()
      await page.setViewportSize({ width, height: 240 })
      await reports.press("Enter")
      await expect
        .poll(() =>
          menu.evaluate((node) => node.scrollHeight > node.clientHeight),
        )
        .toBe(true)
      await menu.press("End")
      await expect(
        menu.getByRole("menuitem", { name: "Cash Planning" }),
      ).toBeFocused()
      await expect
        .poll(() => menu.evaluate((node) => node.scrollTop))
        .toBeGreaterThan(0)
      await menu.press("Escape")
      await page.setViewportSize({ width, height: 620 })
      const billing = sidebar.getByRole("button", {
        name: "Billing & Finance",
        exact: true,
      })
      await billing.press("Enter")
      for (const name of [
        "Overview",
        "Invoices",
        "Payments",
        "Recurring Billing",
      ]) {
        await expect(
          menu.getByRole("menuitem", { name, exact: true }),
        ).toBeVisible()
      }
      await menu.press("Escape")
      await expect(billing).toBeFocused()
      await reports.click()
      await item.click()
    }
    await expect(page).toHaveURL(/\/project-financial-performance$/)
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true)
    await page.goBack()
    await expect(page).toHaveURL(/\/reports\/revenue$/)
    await page.goForward()
    await expect(page).toHaveURL(/\/project-financial-performance$/)
  })
}
