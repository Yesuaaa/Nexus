import { expect, test } from "@playwright/test"
import type { Employee } from "../../src/features/employees/api/employees-api"
import { configureRegressionTest, restoreSession } from "../regression-support"

configureRegressionTest()

async function openEmployeeForm(page: import("@playwright/test").Page) {
  await restoreSession(page, "ADMIN")
  await page.goto("/employees")
  await page.getByRole("button", { name: "Create Employee" }).click()
  return page.getByRole("dialog")
}

async function fillEmployeeFields(
  dialog: import("@playwright/test").Locator,
  contactNumber = "09123456789",
) {
  await dialog.locator("#employee-id").fill("0042")
  await dialog.locator("#employee-full-name").fill(" Jordan Reyes ")
  await dialog.locator("#employee-email").fill("jordan@example.com")
  await dialog.locator("#employee-contact-number").fill(contactNumber)
  await dialog.locator("#employee-position").fill(" Designer ")
  await dialog.getByRole("combobox", { name: "Employment type" }).click()
  await dialog.page().getByRole("option", { name: "Full Time" }).click()
  await dialog.locator("#employee-start-date").fill("2099-01-15")
  await dialog.getByRole("combobox", { name: "Department" }).click()
  await dialog.page().getByRole("option", { name: "Engineering" }).click()
  await dialog.getByRole("combobox", { name: "Team" }).click()
  await dialog.page().getByRole("option", { name: "No Team" }).click()
  await dialog.locator("#employee-password").fill("ValidPassword1!")
  await dialog
    .locator("#employee-password-confirmation")
    .fill("ValidPassword1!")
}

for (const role of ["Staff", "Admin"] as const) {
  test(`Superadmin selects ${role} before entering employee details`, async ({
    page,
  }) => {
    await restoreSession(page, "SUPERADMIN")
    if (role === "Admin") {
      await page.setViewportSize({ width: 900, height: 603 })
      await page.route("**/api/auth/settings", (route) =>
        route.fulfill({
          json: { preferences: { appearance: "dark" }, sessions: [] },
        }),
      )
    }
    const submissions: Record<string, unknown>[] = []
    let catalogRequests = 0
    await page.route("**/api/employees", async (route) => {
      if (route.request().method() !== "POST") return route.fallback()
      submissions.push(route.request().postDataJSON())
      await route.fulfill({
        status: 201,
        json: { employee: { fullName: "Jordan Reyes" } },
      })
    })
    await page.route("**/api/users/access-catalog", async (route) => {
      catalogRequests += 1
      if (catalogRequests === 1) {
        return route.fulfill({
          status: 503,
          json: { error: "Permissions unavailable" },
        })
      }
      await route.fulfill({
        json: {
          pages: [
            {
              id: "employees",
              group: "People & HR",
              label: "Employee Management",
              actions: ["read", "edit"],
            },
          ],
          presets: [],
        },
      })
    })
    await page.goto("/accounts/employees")
    if (role === "Admin") {
      await expect(page.locator("body")).toHaveAttribute(
        "data-portal-appearance",
        "dark",
      )
    }
    await page.getByRole("button", { name: "Create Employee" }).click()
    const dialog = page.getByRole("dialog")
    await expect(
      dialog.getByRole("button", { name: "Continue" }),
    ).toBeDisabled()
    await expect(dialog.locator("#employee-id")).toHaveCount(0)
    const progress = dialog.getByRole("navigation", {
      name: "Employee creation progress",
    })
    await expect(progress.locator('[aria-current="step"]')).toContainText(
      "Role",
    )
    const roleLabel = role === "Admin" ? "Administrator" : "Staff"
    await dialog.getByText(roleLabel, { exact: true }).click()
    await expect(
      dialog.getByRole("radio", { name: roleLabel, exact: true }),
    ).toBeChecked()
    await dialog.getByRole("button", { name: "Continue" }).click()
    await expect(progress.locator('[aria-current="step"]')).toContainText(
      "Details",
    )
    await fillEmployeeFields(dialog)

    if (role === "Admin") {
      await dialog.getByRole("button", { name: "Configure Access" }).click()
      await expect(progress.locator('[aria-current="step"]')).toContainText(
        "Access",
      )
      await expect(dialog.getByText("Permissions unavailable")).toBeVisible()
      await expect(
        dialog.getByRole("button", { name: "Create Admin" }),
      ).toBeDisabled()
      await dialog.getByRole("button", { name: "Retry permissions" }).click()
      await dialog
        .getByRole("switch", { name: "Edit Employee Management", exact: true })
        .click()
      await dialog.getByRole("button", { name: "Back" }).click()
      await expect(dialog.locator("#employee-email")).toHaveValue(
        "jordan@example.com",
      )
      await dialog.getByRole("button", { name: "Configure Access" }).click()
      await expect(
        dialog.getByRole("switch", {
          name: "Read Employee Management",
          exact: true,
        }),
      ).toBeChecked()
      await expect(
        dialog.getByRole("switch", {
          name: "Edit Employee Management",
          exact: true,
        }),
      ).toBeChecked()
    } else {
      await expect(progress.getByText("Access", { exact: true })).toHaveCount(0)
    }
    expect(submissions).toHaveLength(0)
    await dialog.getByRole("button", { name: `Create ${role}` }).click()
    await expect(dialog).toHaveCount(0)
    expect(submissions).toHaveLength(1)
    expect(submissions[0].accountRole).toBe(role.toUpperCase())
    if (role === "Admin") {
      expect(submissions[0].adminPageAccess).toEqual([
        "employees:edit",
        "employees:read",
      ])
    } else {
      expect(catalogRequests).toBe(0)
      expect(submissions[0]).not.toHaveProperty("adminPageAccess")
    }
  })
}

test("employee creation blocks invalid contact data before making an API request", async ({
  page,
}) => {
  let createRequests = 0
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      new URL(request.url()).pathname === "/api/employees"
    ) {
      createRequests += 1
    }
  })

  const dialog = await openEmployeeForm(page)
  await expect(
    dialog.getByRole("combobox", { name: "Account role" }),
  ).toHaveCount(0)
  await fillEmployeeFields(dialog, "07123456789")
  await dialog.getByRole("button", { name: "Add Employee" }).click()

  await expect(dialog.locator("#employee-contact-number")).toHaveAttribute(
    "aria-invalid",
    "true",
  )
  await expect(
    dialog.getByText("Enter 11 digits starting with 09 or 08.", {
      exact: true,
    }),
  ).toBeVisible()
  expect(createRequests).toBe(0)
})

test("employee creation keeps the form after a conflict and retries with normalized fields", async ({
  page,
}) => {
  const submissions: Record<string, unknown>[] = []
  await restoreSession(page, "ADMIN")
  await page.route("**/api/employees*", async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.pathname !== "/api/employees" || request.method() !== "POST") {
      await route.fallback()
      return
    }

    const body = request.postDataJSON() as Record<string, unknown>
    submissions.push(body)
    if (submissions.length === 1) {
      await route.fulfill({
        status: 409,
        json: { error: "Employee email already exists." },
      })
      return
    }

    const saved: Employee = {
      id: "employee-created",
      employeeId: String(body.employeeId),
      fullName: String(body.fullName),
      email: String(body.email),
      contactNumber: String(body.contactNumber),
      position: String(body.position),
      employmentType: "FULL_TIME",
      status: "ACTIVE",
      startDate: "2099-01-15T00:00:00.000Z",
      departmentId: "dept-1",
      teamId: null,
      department: {
        id: "dept-1",
        name: "Engineering",
        code: "ENG",
        color: "teal",
      },
      team: null,
      hasAccount: true,
      accountIsActive: true,
      createdAt: "2099-01-15T00:00:00.000Z",
      updatedAt: "2099-01-15T00:00:00.000Z",
    }
    await route.fulfill({ status: 201, json: { employee: saved } })
  })

  await page.goto("/employees")
  await page.getByRole("button", { name: "Create Employee" }).click()
  const dialog = page.getByRole("dialog")
  await fillEmployeeFields(dialog)
  await dialog.getByRole("button", { name: "Add Employee" }).click()

  await expect(dialog.getByText("Employee email already exists.")).toBeVisible()
  await expect(dialog.locator("#employee-full-name")).toHaveValue(
    " Jordan Reyes ",
  )
  await expect(dialog.locator("#employee-password")).toHaveValue(
    "ValidPassword1!",
  )
  await dialog.locator("#employee-email").fill("jordan.reyes@example.com")
  await dialog.getByRole("button", { name: "Add Employee" }).click()

  await expect(dialog).toHaveCount(0)
  expect(submissions).toHaveLength(2)
  expect(submissions[1]).toEqual({
    employeeId: "EXP-0042",
    fullName: "Jordan Reyes",
    email: "jordan.reyes@example.com",
    contactNumber: "09123456789",
    position: "Designer",
    employmentType: "FULL_TIME",
    startDate: "2099-01-15T00:00:00.000Z",
    departmentId: "dept-1",
    teamId: null,
    password: "ValidPassword1!",
  })
})
