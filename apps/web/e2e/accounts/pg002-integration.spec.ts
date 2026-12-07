import { expect, test } from "@playwright/test"
import { configureRegressionTest } from "../regression-support"

configureRegressionTest()

test("[PG-002-F001-A003-T010] create persists through the browser, Next proxy, Express and PGlite", async ({
  page,
}) => {
  const email = "pg002-browser-created@example.test"
  const fullName = "PG Browser Created"
  const password = "Pg002CreatedUser123!"
  await page.goto("/login")
  const loginResponse = await page.evaluate(async (loginPassword: string) => {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "pg002-fixture-admin@example.test",
        password: loginPassword,
      }),
    })
    return {
      status: response.status,
      body: (await response.json()) as {
        token: string
        refreshToken: string
        user: { role: string; email: string }
      },
    }
  }, "PG002FixturePassword1!")
  expect(loginResponse.status).toBe(200)
  expect(loginResponse.body.user.role).toBe("SUPERADMIN")
  await page.evaluate(
    ({ token, refreshToken }) => {
      sessionStorage.setItem("nexus.auth.token", token)
      sessionStorage.setItem("nexus.auth.refreshToken", refreshToken)
    },
    {
      token: loginResponse.body.token,
      refreshToken: loginResponse.body.refreshToken,
    },
  )

  await page.goto("/accounts/employees")
  const table = page.getByRole("table", { name: "Employees", exact: true })
  await page
    .getByRole("button", { name: "Create Employee", exact: true })
    .click()
  const dialog = page.getByRole("dialog", { name: "Add Employee" })
  await dialog.locator("#employee-id").fill("0200")
  await dialog.locator("#employee-email").fill(email)
  await dialog.locator("#employee-full-name").fill(fullName)
  await dialog.locator("#employee-contact-number").fill("09123456789")
  await dialog.locator("#employee-position").fill("Engineer")
  await dialog.getByRole("combobox", { name: "Employment type" }).click()
  await page.getByRole("option", { name: "Full Time" }).click()
  await dialog.locator("#employee-start-date").fill("2026-01-15")
  await dialog.getByRole("combobox", { name: "Department" }).click()
  await page.getByRole("option", { name: "Engineering" }).click()
  await dialog.getByRole("combobox", { name: "Team" }).click()
  await page.getByRole("option", { name: "No Team" }).click()
  await dialog.getByRole("combobox", { name: "Account role" }).click()
  await page.getByRole("option", { name: "Admin", exact: true }).click()
  await dialog.locator("#employee-password").fill(password)
  await dialog.locator("#employee-password-confirmation").fill(password)

  const createResponsePromise = page.waitForResponse((response) => {
    const request = response.request()
    return (
      request.method() === "POST" &&
      new URL(response.url()).pathname === "/api/employees"
    )
  })
  await dialog
    .getByRole("button", { name: "Add Employee", exact: true })
    .click()
  const createResponse = await createResponsePromise
  expect(createResponse.status()).toBe(201)
  expect(new URL(createResponse.url()).origin).toBe("http://127.0.0.1:5274")
  const createdPayload = (await createResponse.json()) as {
    employee: { id: string; employeeId: string; email: string }
  }
  expect(createdPayload.employee.email).toBe(email)
  expect(createdPayload.employee.employeeId).toBe("EXP-0200")
  await expect(dialog).toHaveCount(0)
  await expect(table.getByText(email, { exact: true })).toBeVisible()

  await page.reload()
  const reloadedTable = page.getByRole("table", {
    name: "Employees",
    exact: true,
  })
  await expect(reloadedTable.getByText(email, { exact: true })).toBeVisible()

  const stateResponse = await page.request.get(
    "http://127.0.0.1:31372/state?email=" + encodeURIComponent(email),
  )
  expect(stateResponse.status()).toBe(200)
  const state = (await stateResponse.json()) as {
    user: {
      id: string
      email: string
      fullName: string
      role: string
      isActive: boolean
      accountDeletedAt: string | null
      employeeId: string | null
    }
    createdHistory: Array<{
      actorAccountId: string
      actorRoleAtTime: string
      origin: string
    }>
    workforceCount: number
  }
  expect(state.user).toEqual({
    id: expect.any(String),
    email,
    fullName,
    role: "ADMIN",
    isActive: true,
    accountDeletedAt: null,
    employeeId: createdPayload.employee.id,
  })
  expect(state.createdHistory).toEqual([
    {
      actorAccountId: "pg002-browser-root",
      actorRoleAtTime: "SUPERADMIN",
      origin: "EMPLOYEE_MANAGEMENT",
    },
  ])
  expect(state.workforceCount).toBe(2)
})
