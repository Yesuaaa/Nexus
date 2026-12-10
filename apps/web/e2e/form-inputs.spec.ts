import { expect, test, type Locator } from "@playwright/test"
import {
  accountFor,
  configureRegressionTest,
  live,
  regressionAppearance,
  restoreSession,
} from "./regression-support"

configureRegressionTest()
test.skip(live, "Uses mocked accounts and profile writes")

// Tailwind can serialize a zero-width focus ring as a colored, zero-size layer.
const noVisibleShadow = /^(none|(?:rgba?\([\d., ]+\) 0px 0px 0px 0px,? ?)+)$/
const portalFocusBorder =
  regressionAppearance === "dark" ? "rgb(131, 162, 255)" : "rgb(41, 74, 155)"
const portalInvalidBorder =
  regressionAppearance === "dark" ? "rgb(181, 104, 120)" : "rgb(214, 69, 87)"
const portalInactiveBackground =
  regressionAppearance === "dark" ? "rgb(34, 43, 60)" : "rgb(245, 247, 250)"

async function expectBaseStyle(
  field: Locator,
  multiline = false,
  expectedHeight = "40px",
  paddingLeft = "12px",
) {
  await expect(field).toHaveCSS("font-size", "14px")
  await expect(field).toHaveCSS("font-weight", "400")
  await expect(field).toHaveCSS("line-height", "20px")
  await expect(field).toHaveCSS("border-radius", "8px")
  await expect(field).toHaveCSS("padding-left", paddingLeft)
  await expect(field).toHaveCSS("outline-style", "none")
  await expect(field).toHaveCSS("box-shadow", noVisibleShadow)
  if (!multiline) await expect(field).toHaveCSS("height", expectedHeight)
}

for (const width of [1440, 390]) {
  test(`account text and password fields share styling and error states at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await restoreSession(page, "SUPERADMIN")
    await page.goto("/accounts/employees")
    await page
      .getByRole("button", { name: "Create Employee", exact: true })
      .click()
    const dialog = page.getByRole("dialog")
    const email = dialog.locator("#employee-email")
    const password = dialog.locator("#employee-password")
    const name = dialog.locator("#employee-full-name")
    for (const field of [email, name])
      await expectBaseStyle(field, false, "40px", "11px")
    await expectBaseStyle(password)

    await email.fill("invalid")
    await expect(email).toHaveCSS("border-color", portalInvalidBorder)
    await expect(email).toHaveCSS("box-shadow", noVisibleShadow)
    await email.fill("new@example.com")
    await expect(email).toHaveCSS("border-color", portalFocusBorder)
    await name.fill("New Account")
    await password.fill("StrongPassword123!")
    await password.focus()
    await password.press("Tab")
    const toggle = dialog.getByRole("button", {
      name: "Show password",
      exact: true,
    })
    await expect(toggle).toBeFocused()
    await expect(password).toHaveCSS("border-color", portalFocusBorder)
    await expect(toggle).toHaveCSS("outline-style", "none")
    await toggle.press("Space")
    await expect(password).toHaveAttribute("type", "text")
    await expect(password).toHaveValue("StrongPassword123!")
    await expectBaseStyle(password)
    await expect(dialog).toBeVisible()
  })

  test(`authentication uses the same border-only input focus at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/login")
    const email = page.locator("#email")
    const password = page.locator("#password")
    // Auth fields deliberately override the shared 40px management control.
    await expectBaseStyle(email, false, "48px")
    await expectBaseStyle(password, false, "48px")
    await email.fill("user@example.com")
    await email.focus()
    await expect(email).toHaveCSS("border-color", "rgb(154, 174, 203)")
    await expectBaseStyle(email, false, "48px")
    await password.fill("StrongPassword123!")
    await password.focus()
    await password.press("Tab")
    const toggle = page.getByRole("button", {
      name: "Show password",
      exact: true,
    })
    await expect(toggle).toBeFocused()
    await toggle.press("Space")
    await expect(password).toHaveAttribute("type", "text")
    await expectBaseStyle(password, false, "48px")
    await page.goto("/register")
    const firstName = page.getByLabel("First name", { exact: true })
    const lastName = page.getByLabel("Last name", { exact: true })
    const contactNumber = page.getByLabel("Contact number", { exact: true })
    const registrationEmail = page.getByLabel("Email address", { exact: true })
    const registrationPassword = page.getByLabel("Password", { exact: true })
    const confirmation = page.getByLabel("Confirm Password", { exact: true })
    for (const field of [
      firstName,
      lastName,
      contactNumber,
      registrationEmail,
      registrationPassword,
      confirmation,
    ]) {
      await expectBaseStyle(field, false, "48px")
    }
    await contactNumber.focus()
    await expect(contactNumber).toBeFocused()
    await expect(contactNumber).toHaveCSS("border-color", "rgb(154, 174, 203)")
    await expectBaseStyle(contactNumber, false, "48px")
  })

  test(`service text and multiline fields share styling at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await restoreSession(page, "ADMIN")
    await page.goto("/services")
    await page
      .getByRole("button", { name: "Create Service", exact: true })
      .click()
    const dialog = page.getByRole("dialog")
    const name = dialog.getByLabel("Service Name")
    const description = dialog.getByLabel("Description", { exact: false })
    await expectBaseStyle(name)
    await expectBaseStyle(description, true)
    await description.fill("Service description")
    await description.focus()
    await expect(description).toHaveCSS("border-color", portalFocusBorder)
    await expectBaseStyle(description, true)
  })
}

test("profile form read-only and pending fields retain shared states", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  const profile = {
    user: accountFor("ADMIN"),
    employee: null,
    specialist: null,
  }
  let release: () => void = () => {}
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route("**/api/auth/profile", async (route) => {
    if (route.request().method() === "PATCH") await pending
    await route.fulfill({ json: profile })
  })
  await page.goto("/profile")
  await page
    .getByRole("button", { name: "Edit contact information", exact: true })
    .click()
  const dialog = page.getByRole("dialog")
  const email = dialog.getByLabel("Email address", { exact: false })
  await expect(email).toHaveAttribute("readonly", "")
  await expect(email).toHaveCSS("background-color", portalInactiveBackground)
  await expectBaseStyle(email)
  const name = dialog.getByLabel("Full name", { exact: true })
  await name.fill("Updated Person")
  await dialog.getByRole("button", { name: "Save personal details" }).click()
  try {
    await expect(name).toBeDisabled()
    await expect(name).toHaveCSS("background-color", portalInactiveBackground)
    await expect(name).toHaveCSS("opacity", "0.6")
    await expectBaseStyle(name)
  } finally {
    release()
  }
  await expect(dialog).toBeHidden()
})
