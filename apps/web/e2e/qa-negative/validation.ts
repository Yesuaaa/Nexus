import { expect, test, type Locator, type Page } from "@playwright/test"
import { configureRegressionTest, live } from "../regression-support"

export function configureValidation() {
  configureRegressionTest()
  test.beforeEach(({ baseURL }) => {
    if (
      live ||
      !baseURL ||
      !["localhost", "127.0.0.1", "[::1]"].includes(new URL(baseURL).hostname)
    )
      throw new Error(
        "Run these fixture-based cases with the local Playwright configuration.",
      )
  })
}

export async function rejectInvalid(
  page: Page,
  field: Locator,
  submit: Locator,
  value: string,
  feedback: RegExp,
  endpoint: RegExp,
) {
  const writes: string[] = []
  await page.route(endpoint, async (route) => {
    if (["GET", "HEAD", "OPTIONS"].includes(route.request().method()))
      return route.fallback()
    writes.push(
      route.request().method() + " " + new URL(route.request().url()).pathname,
    )
    await route.fulfill({ status: 422, json: { error: "Unexpected QA write" } })
  })
  await expect(field).toBeVisible()
  await field.fill(value)
  await field.press("Tab")
  await expect(submit).toBeVisible()
  // A native validation bubble belongs to the focused invalid field. Listen before submission.
  await field.evaluate((el) =>
    el.addEventListener(
      "invalid",
      () => el.setAttribute("data-qa-invalid", "shown"),
      { once: true },
    ),
  )
  if (await submit.isEnabled()) await submit.click()
  else await expect(submit).toBeDisabled()
  await expect(field).toBeVisible()
  expect(writes, "Invalid input reached the mutation endpoint").toEqual([])
  const native = await field.evaluate((el) =>
    el === document.activeElement &&
    el.hasAttribute("data-qa-invalid") &&
    (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)
      ? el.validationMessage
      : "",
  )
  if (native) expect(native).toMatch(feedback)
  else
    await expect(
      page
        .locator(
          '[role="alert"], [data-field-error], [id$="-error"], [data-toast="error"]',
        )
        .filter({ hasText: feedback, visible: true })
        .first(),
    ).toBeVisible({ timeout: 2000 })
  expect(writes).toEqual([])
}
