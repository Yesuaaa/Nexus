import { expect, test } from "@playwright/test"
import { accountFor, mockApi, storedTokens } from "../regression-support"

test("registration waits for the verification code before signing in", async ({
  page,
}) => {
  await mockApi(page, "USER")
  const code = "00712345"
  const challengeId = "211f65b9-bad3-41f8-8b46-17c5cb6859ce"
  await page.route("**/api/auth/register", async (route) => {
    const body = route.request().postDataJSON() as {
      email: string
      challengeId?: string
      verificationCode?: string
    }
    expect(body.email).toBe("client@example.com")
    if (!body.challengeId)
      return route.fulfill({ status: 202, json: { challengeId } })
    expect(body.challengeId).toBe(challengeId)
    if (body.verificationCode !== code)
      return route.fulfill({ status: 400, json: { error: "Invalid code" } })
    return route.fulfill({
      status: 201,
      json: {
        token: "test-session",
        refreshToken: "test-refresh",
        expiresIn: 900,
        user: accountFor("USER"),
      },
    })
  })
  await page.goto("/register")
  await expect(
    page.getByText(
      "We'll email you a verification code. Enter it to create your Converyn account.",
    ),
  ).toBeVisible()
  await page.getByLabel("First name", { exact: true }).fill("Taylor")
  await page.getByLabel("Last name", { exact: true }).fill("Client")
  await page.getByLabel("Contact number", { exact: true }).fill("09123456789")
  await page
    .getByLabel("Email address", { exact: true })
    .fill("client@example.com")
  await page.getByLabel("Password", { exact: true }).fill("Original-password1!")
  await page
    .getByLabel("Confirm Password", { exact: true })
    .fill("Original-password1!")
  const create = page.getByRole("button", {
    name: "Create Account",
    exact: true,
  })
  await create.click()
  await expect(
    page.getByRole("heading", { name: "Verify your email" }),
  ).toBeVisible()
  expect(await storedTokens(page)).toEqual([null, null])

  const input = page.getByLabel("Verification code")
  await input.fill("12345678")
  await create.click()
  await expect(page.getByText(/This code is invalid or expired/)).toBeVisible()
  expect(await storedTokens(page)).toEqual([null, null])
  await input.fill(code)
  await create.click()
  await expect(page).toHaveURL(/\/dashboard$/)
  expect(await storedTokens(page)).toEqual(["test-session", "test-refresh"])
})

test("workforce recovery requests a link and resets with its fragment token", async ({
  page,
}) => {
  const token = "t".repeat(43)
  const newPassword = "Updated-password2!"
  await page.route("**/api/auth/forgot-password", async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      email: "staff@example.com",
    })
    return route.fulfill({ status: 204 })
  })
  await page.route("**/api/auth/reset-password", async (route) => {
    expect(route.request().postDataJSON()).toEqual({ token, newPassword })
    return route.fulfill({ status: 204 })
  })

  await page.goto("/forgot-password?portal=workforce")
  await page.getByLabel("Email address").fill("staff@example.com")
  await page.getByRole("button", { name: "Send reset link" }).click()
  await expect(page.getByText(/If the account is eligible/)).toBeVisible()

  await page.goto(`/reset-password?portal=workforce#token=${token}`)
  await page.getByLabel("New password", { exact: true }).fill(newPassword)
  const confirm = page.getByLabel("Confirm Password", { exact: true })
  await confirm.fill(`${newPassword}a`)
  const save = page.getByRole("button", { name: "Save new password" })
  await save.click()
  await expect(page.getByText(/Passwords do not match/)).toBeVisible()
  await confirm.fill(newPassword)
  await save.click()
  await expect(page.getByText(/Your password has been changed/)).toBeVisible()
  await expect(page).toHaveURL(/\/reset-password\?portal=workforce$/)
  await expect(
    page.getByRole("link", { name: "Back to sign in" }),
  ).toHaveAttribute("href", "/internal/login")
})
