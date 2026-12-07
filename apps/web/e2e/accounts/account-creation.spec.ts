import { expect, test } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "../regression-support"

configureRegressionTest()

test("[NEX-002] Superadmin selects an Admin role in Create Employee", async ({
  page,
}) => {
  await restoreSession(page, "SUPERADMIN")
  let createAttempts = 0
  await page.route("**/api/employees?**", (route) =>
    route.fulfill({
      json: {
        employees:
          createAttempts === 2
            ? [
                {
                  id: "created-admin",
                  employeeId: "EXP-0123",
                  accountId: "created-admin-account",
                  accountRole: "ADMIN",
                  fullName: "Nexus Regression Employee",
                  email: "nex002-employee@example.com",
                  hasEmployeeRecord: true,
                  hasAccount: true,
                  accountIsActive: true,
                  status: "ACTIVE",
                  employmentType: "FULL_TIME",
                },
              ]
            : [],
        total: createAttempts === 2 ? 1 : 0,
        page: 1,
        pageSize: 10,
      },
    }),
  )
  await page.route("**/api/employees", async (route) => {
    createAttempts += 1
    expect(route.request().headers().authorization).toBe("Bearer test-session")
    expect(route.request().postDataJSON()).toMatchObject({
      employeeId: "EXP-0123",
      accountRole: "ADMIN",
      email: "nex002-employee@example.com",
      departmentId: "dept-1",
      teamId: null,
    })
    await route.fulfill(
      createAttempts === 1
        ? {
            status: 503,
            json: { error: "Employee creation is temporarily unavailable." },
          }
        : {
            status: 201,
            json: { employee: { fullName: "Nexus Regression Employee" } },
          },
    )
  })

  await page.goto("/accounts/employees")
  await page
    .getByRole("button", { name: "Create Employee", exact: true })
    .click()
  const dialog = page.getByRole("dialog", { name: "Add Employee" })
  const role = dialog.getByRole("combobox", { name: "Account role" })
  await expect(role).toHaveText("Staff")
  await role.click()
  await expect(
    page.getByRole("option", { name: "Staff", exact: true }),
  ).toBeVisible()
  await page.getByRole("option", { name: "Admin", exact: true }).click()
  await dialog.getByRole("button", { name: "Add Employee" }).click()
  await expect(dialog.getByText("Full name is required.")).toBeVisible()
  expect(createAttempts).toBe(0)

  await dialog.locator("#employee-id").fill("0123")
  await dialog.locator("#employee-full-name").fill("Nexus Regression Employee")
  await dialog.locator("#employee-email").fill("nex002-employee@example.com")
  await dialog.locator("#employee-contact-number").fill("09123456789")
  await dialog.locator("#employee-position").fill("Designer")
  await dialog.getByRole("combobox", { name: "Employment type" }).click()
  await page.getByRole("option", { name: "Full Time" }).click()
  await dialog.locator("#employee-start-date").fill("2026-01-15")
  await dialog.getByRole("combobox", { name: "Department" }).click()
  await page.getByRole("option", { name: "Engineering" }).click()
  await dialog.getByRole("combobox", { name: "Team" }).click()
  await page.getByRole("option", { name: "No Team" }).click()
  await dialog.locator("#employee-password").fill("ValidPassword1!")
  await dialog
    .locator("#employee-password-confirmation")
    .fill("ValidPassword1!")
  await dialog.getByRole("button", { name: "Add Employee" }).click()
  await expect(
    dialog.getByText("Employee creation is temporarily unavailable."),
  ).toBeVisible()
  await expect(role).toHaveText("Admin")

  await dialog.getByRole("button", { name: "Add Employee" }).click()
  await expect(dialog).toHaveCount(0)
  await expect(
    page
      .getByRole("row")
      .filter({ hasText: "nex002-employee@example.com" })
      .getByText("Admin", { exact: true }),
  ).toBeVisible()
  expect(createAttempts).toBe(2)
})
