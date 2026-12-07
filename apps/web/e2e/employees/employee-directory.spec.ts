import { expect, test } from "@playwright/test"
import type { Employee } from "../../src/features/employees/api/employees-api"
import {
  configureRegressionTest,
  regressionAppearance,
  restoreSession,
} from "../regression-support"

configureRegressionTest()

test("employee directory applies filters and resets pagination to the first page", async ({
  page,
}) => {
  const employees: Employee[] = Array.from({ length: 12 }, (_, index) => {
    const first = index === 0
    const number = String(index + 1).padStart(2, "0")
    const departmentId = index === 1 ? "dept-other" : "dept-1"
    return {
      id: `employee-${number}`,
      employeeId: `EXP-DIR-${number}`,
      fullName: first
        ? "Jordan Reyes"
        : index < 4
          ? `Jordan ${number}`
          : `Directory Person ${number}`,
      email: first ? "jordan@example.com" : `person${number}@example.com`,
      contactNumber: "09123456789",
      position: "Designer",
      employmentType: index < 5 && index !== 2 ? "CONTRACT" : "FULL_TIME",
      status: index < 5 && index !== 3 ? "ON_LEAVE" : "ACTIVE",
      startDate: "2026-01-15",
      departmentId,
      teamId: null,
      department: {
        id: departmentId,
        name: index === 1 ? "Design" : "Engineering",
        code: index === 1 ? "DES" : "ENG",
        color: "teal",
      },
      team: null,
      hasAccount: true,
      accountIsActive: true,
      createdAt: "2026-01-15T00:00:00Z",
      updatedAt: "2026-01-15T00:00:00Z",
    }
  })
  const requests: URLSearchParams[] = []
  await restoreSession(page, "ADMIN", { initialEmployees: employees })
  await page.route("**/api/employees*", async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.pathname !== "/api/employees" || request.method() !== "GET") {
      await route.fallback()
      return
    }

    requests.push(url.searchParams)
    const requestedPage = Number(url.searchParams.get("page") ?? "1")
    const pageSize = 10
    await route.fulfill({
      json: {
        employees: employees.slice(
          (requestedPage - 1) * pageSize,
          requestedPage * pageSize,
        ),
        total: employees.length,
        page: requestedPage,
        pageSize,
      },
    })
  })

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/employees")
  const sort = page
    .getByRole("columnheader")
    .getByRole("button", { name: "Sort by employee name" })
  await expect(sort).toBeVisible()
  await expect(sort).toHaveCSS(
    "color",
    regressionAppearance === "dark" ? "rgb(237, 243, 255)" : "rgb(7, 15, 31)",
  )
  await expect(
    page.getByText("Showing 1–10 of 12", { exact: true }),
  ).toBeVisible()
  await page
    .getByRole("navigation", { name: "Employee pages" })
    .getByRole("button", { name: "Next page" })
    .click()
  await expect(
    page.getByText("Showing 11–12 of 12", { exact: true }),
  ).toBeVisible()
  expect([...new Set(requests.map((query) => query.get("page")))]).toEqual([
    "1",
    "2",
  ])
  const loadRequestCount = requests.length

  await page.getByRole("combobox", { name: "Filter by department" }).click()
  await page.getByRole("option", { name: "Engineering" }).click()
  await page
    .getByRole("combobox", { name: "Filter by employment type" })
    .click()
  await page.getByRole("option", { name: "Contract" }).click()
  await page
    .getByRole("combobox", { name: "Filter by employee status" })
    .click()
  await page.getByRole("option", { name: "On Leave" }).click()
  await expect(
    page.getByText("Showing 1–2 of 2", { exact: true }),
  ).toBeVisible()
  await page
    .getByRole("searchbox", { name: "Search employees" })
    .fill(" Jordan ")
  await expect(page.getByRole("row", { name: /Jordan Reyes/ })).toBeVisible()
  await expect(
    page.getByText("Showing 1–1 of 1", { exact: true }),
  ).toBeVisible()
  expect(requests).toHaveLength(loadRequestCount)
})
