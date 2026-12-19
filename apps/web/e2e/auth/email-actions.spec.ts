import { expect, test } from "@playwright/test"
import { accountFor, mockApi, storedTokens } from "../regression-support"

test("registration waits for the verification code before signing in", async ({
  page,
}) => {
  await mockApi(page, "USER")
  const code = "007123"
  const challengeId = "211f65b9-bad3-41f8-8b46-17c5cb6859ce"
  await page.route("**/api/auth/register", async (route) => {
    const body = route.request().postDataJSON() as {
      email: string
      challengeId?: string
      verificationCode?: string
    }
    expect(body.email).toBe("client@example.com")
    expect(body).not.toHaveProperty("contactNumber")
    if (!body.challengeId)
      return route.fulfill({ status: 202, json: { challengeId } })
    expect(body.challengeId).toBe(challengeId)
    expect(body.verificationCode).toMatch(/^\d{6}$/)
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
    page.getByText("Track your bookings and work with your EXP team."),
  ).toBeVisible()
  await page.getByLabel("First name", { exact: true }).fill("Taylor")
  await page.getByLabel("Last name", { exact: true }).fill("Client")
  await page
    .getByLabel("Email address", { exact: true })
    .fill("client@example.com")
  await page.getByLabel("Password", { exact: true }).fill("Original-password1!")
  await page
    .getByLabel("Confirm Password", { exact: true })
    .fill("Original-password1!")
  await page.locator("#registration-terms").check()
  const create = page.getByRole("button", {
    name: "Create Account",
    exact: true,
  })
  await create.click()
  await expect(
    page.getByRole("heading", { name: "Verify your email" }),
  ).toBeVisible()
  expect(await storedTokens(page)).toEqual([null, null])

  const input = page.getByRole("textbox", {
    name: "Verification code",
    exact: true,
  })
  const slots = page.locator('[data-slot="verification-code-digit"]')
  await expect(input).toBeFocused()
  await expect(input).toHaveAttribute("autocomplete", "one-time-code")
  await expect(slots).toHaveCount(6)
  await input.pressSequentially("12a")
  await expect(input).toHaveValue("12")
  await create.click()
  await expect(
    page.getByText("Enter the six-digit verification code."),
  ).toBeVisible()
  await expect(input).toBeFocused()

  await input.pressSequentially("34567")
  await expect(input).toHaveValue("123456")
  await expect(slots).toHaveText("123456".split(""))
  await create.click()
  await expect(page.getByText(/This code is invalid or expired/)).toBeVisible()
  expect(await storedTokens(page)).toEqual([null, null])

  await input.focus()
  await input.evaluate((element) => {
    const clipboardData = new DataTransfer()
    clipboardData.setData("text/plain", "007 123")
    element.dispatchEvent(
      new ClipboardEvent("paste", { bubbles: true, clipboardData }),
    )
  })
  await expect(input).toHaveValue(code)
  await expect(slots).toHaveText(code.split(""))
  await create.click()
  await expect(page).toHaveURL(/\/dashboard$/)
  expect(await storedTokens(page)).toEqual(["test-session", "test-refresh"])
})

test("an emailed code still works after the tab reloads or the form is reopened", async ({
  page,
}) => {
  await mockApi(page, "USER")
  const challengeId = "211f65b9-bad3-41f8-8b46-17c5cb6859ce"
  let codesSent = 0
  await page.route("**/api/auth/register", async (route) => {
    const body = route.request().postDataJSON() as {
      challengeId?: string
      verificationCode?: string
    }
    if (!body.challengeId) {
      codesSent += 1
      return codesSent === 1
        ? route.fulfill({ status: 202, json: { challengeId } })
        : route.fulfill({ status: 429, json: { error: "Wait a minute" } })
    }
    expect(body).toMatchObject({
      challengeId,
      fullName: "Anne-Marie O'Brien",
      verificationCode: "007123",
    })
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
  const create = page.getByRole("button", {
    name: "Create Account",
    exact: true,
  })
  const password = page.getByLabel("Password", { exact: true })
  const confirmation = page.getByLabel("Confirm Password", { exact: true })
  const codeStep = page.getByRole("heading", { name: "Verify your email" })

  await page.goto("/register")
  await page.getByLabel("First name", { exact: true }).fill("Anne-Marie")
  await page.getByLabel("Last name", { exact: true }).fill("O'Brien")
  await page
    .getByLabel("Email address", { exact: true })
    .fill("client@example.com")
  await password.fill("Original-password1!")
  await confirmation.fill("Original-password1!")
  await page.locator("#registration-terms").check()
  await create.click()
  await expect(codeStep).toBeVisible()
  await expect(
    page.getByRole("button", { name: /Send a new code \(\d+s\)/ }),
  ).toBeDisabled()

  await page.getByRole("button", { name: "Change email address" }).click()
  await expect(page.getByText("We already sent a code to")).toBeVisible()
  await create.click()
  await expect(codeStep).toBeVisible()

  await page.reload()
  await expect(page.getByLabel("Last name", { exact: true })).toHaveValue(
    "O'Brien",
  )
  await expect(password).toHaveValue("")
  expect(
    await page.evaluate(() => JSON.stringify({ ...sessionStorage })),
  ).not.toContain("Original-password1!")
  await password.fill("Original-password1!")
  await confirmation.fill("Original-password1!")
  await page.locator("#registration-terms").check()
  await create.click()
  await expect(codeStep).toBeVisible()
  await page.getByLabel("Verification code").fill("007123")
  await create.click()
  await expect(page).toHaveURL(/\/dashboard$/)
  expect(codesSent).toBe(1)
})

test("password recovery centers the form and illustration as a group", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1916, height: 944 })
  await page.goto("/forgot-password")

  const heading = page.getByRole("heading", { name: "Reset your password" })
  const form = heading.locator("..")
  const illustration = page.locator("[data-password-recovery-illustration]")
  const artworkFrame = illustration.locator("..")
  const submit = page.getByRole("button", { name: "Send reset link" })
  await expect(form).toHaveCSS("box-shadow", "none")
  await expect(illustration).toBeVisible()
  await expect(illustration).toHaveJSProperty("complete", true)
  expect(
    await illustration.evaluate((img: HTMLImageElement) => img.naturalWidth),
  ).toBeGreaterThan(0)
  const desktopArtwork = await artworkFrame.boundingBox()
  const desktopForm = await form.boundingBox()
  if (!desktopArtwork || !desktopForm)
    throw new Error("Recovery layout is missing")
  expect(desktopArtwork.x).toBeGreaterThan(desktopForm.x + desktopForm.width)
  expect(
    Math.abs(
      (desktopForm.x + desktopArtwork.x + desktopArtwork.width) / 2 - 958,
    ),
  ).toBeLessThan(2)
  expect(
    Math.abs(desktopArtwork.y + desktopArtwork.height / 2 - 472),
  ).toBeLessThan(2)
  expect(Math.abs(desktopForm.y + desktopForm.height / 2 - 472)).toBeLessThan(2)

  await page.setViewportSize({ width: 320, height: 640 })
  const mobileArtwork = await artworkFrame.boundingBox()
  const mobileForm = await form.boundingBox()
  if (!mobileArtwork || !mobileForm)
    throw new Error("Mobile recovery layout is missing")
  expect(mobileArtwork.y + mobileArtwork.height).toBeLessThan(mobileForm.y)
  expect(
    Math.abs(mobileArtwork.x + mobileArtwork.width / 2 - 160),
  ).toBeLessThan(2)
  expect(
    Math.abs((mobileArtwork.y + mobileForm.y + mobileForm.height) / 2 - 320),
  ).toBeLessThan(2)
  await expect(submit).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  )
})

test("client recovery gives each result one primary action", async ({
  page,
}) => {
  let attempts = 0
  await page.clock.install()
  await page.route("**/api/auth/forgot-password", async (route) => {
    attempts++
    expect(route.request().postDataJSON()).toEqual({
      email: "client@example.com",
    })
    return route.fulfill({ status: attempts === 1 ? 204 : 404 })
  })

  await page.goto("/forgot-password")
  const email = page.getByLabel("Email address")
  const send = page.getByRole("button", { name: "Send reset link" })
  const primaryColor = await send.evaluate(
    (button) => getComputedStyle(button).backgroundColor,
  )
  await email.fill("client@example.com")
  await send.click()
  await page.mouse.move(0, 0)

  await expect(
    page.getByRole("heading", { name: "Check your email" }),
  ).toBeVisible()
  await expect(page.getByRole("status")).toContainText(
    "If the account is eligible",
  )
  const retry = page.getByRole("button", { name: "Request a new link" })
  await expect(retry).toHaveCSS("background-color", primaryColor)
  await expect(page.getByRole("link", { name: "Contact us" })).toHaveAttribute(
    "href",
    "/#contact",
  )
  await expect(
    page.getByRole("link", { name: "Back to sign in" }),
  ).toHaveAttribute("href", "/login")
  await retry.click()

  await expect(email).toHaveValue("client@example.com")
  // The API sends one email a minute to each address, so this one has to wait.
  await expect(send).toBeDisabled()
  await email.fill("corrected@example.com")
  await expect(send).toBeEnabled()
  await email.fill("client@example.com")
  await expect(send).toBeDisabled()
  await page.clock.runFor(66_000)
  await send.click()
  await page.mouse.move(0, 0)
  await expect(
    page.getByRole("heading", { name: "Password reset unavailable" }),
  ).toBeVisible()
  await expect(page.getByRole("link", { name: "Contact us" })).toHaveCSS(
    "background-color",
    primaryColor,
  )

  await page.goto("/reset-password#token=invalid")
  await expect(
    page.getByRole("heading", { name: "Reset link unavailable" }),
  ).toBeVisible()
  await expect(
    page.getByRole("link", { name: "Request a new link" }),
  ).toHaveAttribute("href", "/forgot-password")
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
  await expect(
    page.getByRole("heading", { name: "Check your email" }),
  ).toBeVisible()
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
  await expect(
    page.getByRole("heading", { name: "Password updated" }),
  ).toBeVisible()
  await expect(page.getByRole("status")).toHaveText(
    "You can now sign in with your new password.",
  )
  await expect(page).toHaveURL(/\/reset-password\?portal=workforce$/)
  await expect(
    page.getByRole("link", { name: "Sign in", exact: true }),
  ).toHaveAttribute("href", "/internal/login")
})
