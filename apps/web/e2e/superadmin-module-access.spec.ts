import { expect, test } from "@playwright/test"
import {
  configureRegressionTest,
  live,
  restoreSession,
} from "./regression-support"
import {
  deferred,
  emptyProjects,
  moduleDetail,
  observeReads,
  workspace,
} from "./support/pg031-module"
import type { ProjectManagementOverview } from "../src/features/admin-project-management/api/project-management-api"

configureRegressionTest()
test.skip(live, "Module entry coverage uses isolated API fixtures")

const emptyProjectManagementOverview: ProjectManagementOverview = {
  totals: {
    totalProjects: 0,
    planned: 0,
    inProgress: 0,
    onHold: 0,
    completed: 0,
    cancelled: 0,
    workspaceGroups: 0,
    departmentsWithProjects: 0,
    projectsWithoutDepartment: 0,
    projectsWithTasks: 0,
    projectsWithoutTasks: 0,
    totalTasks: 0,
    completedTasks: 0,
    activeProjects: 0,
    activeProjectsWithoutLead: 0,
    activeProjectsWithoutTeam: 0,
    activeAssignments: 0,
  },
  statusDistribution: [],
  departments: [],
  topStaffAssignments: [],
  recentlyUpdatedProjects: [],
}

for (const [title, path, heading] of [
  ["Service Operations", "/services", "Service Management"],
  ["Project Management", "/project-management/overview", "Project Overview"],
  ["People & HR", "/employees", "Employee Management"],
  [
    "Workforce Compliance",
    "/attendance/time-logs/overview",
    "Time Logs Overview",
  ],
  ["Administration", "/accounts/employees", "Employee Management"],
] as const) {
  test(`Superadmin selects and enters ${title}`, async ({ page }) => {
    await restoreSession(page, "SUPERADMIN")
    if (title === "Project Management")
      await page.route("**/api/project-management/overview", (route) =>
        route.fulfill({ json: emptyProjectManagementOverview }),
      )
    const personalReads: string[] = []
    page.on("request", (request) => {
      if (request.url().includes("/api/attendance/me/"))
        personalReads.push(request.url())
    })
    await page.route("**/api/attendance/**", async (route) => {
      const path = new URL(route.request().url()).pathname
      const overview = {
        asOf: "2026-11-14T00:00:00.000Z",
        scope: "ORGANIZATION",
        employees: 0,
        recordedDays: 0,
        workedHours: 0,
        requiredHours: 0,
        completeDays: 0,
        activeSessions: 0,
        excessDays: 0,
        pendingCorrections: 0,
        overnightReviews: 0,
        statusBreakdown: {},
        checkIns: {
          employees: 0,
          total: 0,
          closed: 0,
          working: 0,
          onBreak: 0,
          recentActivity: [],
        },
      }
      await route.fulfill({
        json: path.endsWith("/departments")
          ? { departments: [] }
          : path.endsWith("/policies")
            ? {
                policies: [],
                summary: {
                  totalPolicies: 0,
                  activePolicies: 0,
                  archivedPolicies: 0,
                  assignmentPeriods: 0,
                },
              }
            : path.endsWith("/audit")
              ? { audit: [], total: 0, actionCounts: [] }
              : path.includes("/adjustments/")
                ? { groups: [] }
                : overview,
      })
    })
    await page.goto("/module")
    const entry = page.getByRole("link", {
      name: `Open ${title} workspace`,
      exact: true,
    })
    await entry.focus()
    await entry.click()
    await expect(page).toHaveURL(path)
    await expect(
      page.getByRole("heading", { name: heading, exact: true }),
    ).toBeVisible()
    if (path === "/attendance/time-logs/overview") {
      await page.goto("/attendance")
      await expect(page).toHaveURL(/\/attendance\/time-logs\/overview$/)
    }
    expect(personalReads).toEqual([])
  })
}

test("Superadmin enters Project Management without Staff reads and retains module navigation", async ({
  page,
}) => {
  await restoreSession(page, "SUPERADMIN")
  await page.route("**/api/project-management/overview", (route) =>
    route.fulfill({ json: emptyProjectManagementOverview }),
  )
  const operationalReads: string[] = []
  await page.route("**/api/projects/calendar**", (route) =>
    route.fulfill({
      json: { events: [], organization: true, canViewTeam: true },
    }),
  )
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname
    if (
      /^\/api\/(project-workspace|request-inbox|workload|attendance\/me)(\/|$)/.test(
        path,
      )
    )
      operationalReads.push(path)
  })
  await page.goto("/module")
  const entry = page.getByRole("link", {
    name: "Open Project Management workspace",
    exact: true,
  })
  await entry.focus()
  await entry.click()
  await expect(page).toHaveURL("/project-management/overview")
  await expect(
    page.getByRole("heading", {
      name: "Project Overview",
      exact: true,
    }),
  ).toBeVisible()
  const menu = page.getByRole("complementary", { name: "Primary navigation" })
  await expect(
    menu.getByRole("link", { name: "Project Workspace overview", exact: true }),
  ).toHaveAttribute("aria-current", "page")
  await expect(
    menu.getByRole("link", { name: "Project Workspace", exact: true }),
  ).toHaveCount(0)
  await expect(
    menu.getByRole("button", { name: "Staff Workload", exact: true }),
  ).toBeVisible()
  await menu.getByRole("link", { name: "Calendar", exact: true }).click()
  await expect(page).toHaveURL("/calendar")
  await expect(
    menu.getByText("Project Management", { exact: true }),
  ).toBeVisible()
  const projectWorkspace = menu.getByRole("button", {
    name: "Project Workspace",
    exact: true,
  })
  await expect(projectWorkspace).toHaveAttribute("aria-expanded", "false")
  await projectWorkspace.click()
  await menu
    .getByRole("link", { name: "Project Workspace overview", exact: true })
    .click()
  await expect(
    page.getByRole("heading", {
      name: "Project Overview",
      exact: true,
    }),
  ).toBeVisible()
  expect(operationalReads).toEqual([])
})

test("backend denial prevents administrative entry content even when the browser has a capability", async ({
  page,
}) => {
  await restoreSession(page, "SUPERADMIN")
  // PG-031-F005-A001-T011
  const first = deferred()
  let calls = 0
  await page.route("**/api/administrative-projects?*", (route) =>
    route.fulfill({ json: emptyProjects }),
  )
  await page.route("**/api/modules/project-management", async (route) => {
    calls++
    if (calls > 1)
      return route.fulfill({ json: moduleDetail("project-management") })
    await first.promise
    await route.fulfill({
      status: 403,
      json: { error: "Administrative module access is required" },
    })
  })
  try {
    await page.goto("/module/project-management")
    await expect
      .soft(workspace(page).getByRole("status"))
      .toHaveText("Opening workspace…")
  } finally {
    first.release()
  }
  await expect(
    page
      .getByRole("alert")
      .getByText("Administrative module access is required", { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole("heading", { name: "Project Management", exact: true }),
  ).toHaveCount(0)
  const retry = workspace(page).getByRole("button", {
    name: "Retry",
    exact: true,
  })
  for (
    let tab = 0;
    tab < 40 &&
    !(await retry.evaluate((button) => button === document.activeElement));
    tab++
  )
    await page.keyboard.press("Tab")
  await expect(retry).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(
    workspace(page).getByRole("heading", {
      name: "Project Management",
      exact: true,
    }),
  ).toBeVisible()
  await expect(workspace(page).getByRole("alert")).toHaveCount(0)
  expect(calls).toBe(2)
})

for (const [role, width, readOnly] of [
  ["ADMIN", 390, false],
  ["SUPERADMIN", 1440, true],
] as const)
  test(`${role} opens Payroll from People & HR at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    await restoreSession(page, role)
    await page.route("**/api/payroll/overview?**", (route) =>
      route.fulfill({
        json: {
          scope: { periods: 0, from: null, to: null },
          approvedNet: "0.00",
          approvedRuns: 0,
          realConfirmedPaid: "0.00",
          pendingApprovals: 0,
          currentExceptions: 0,
          trend: [],
          payoutCounts: {},
          exceptionCounts: [],
          attention: [],
        },
      }),
    )
    await page.route("**/api/payroll/compensation?**", (route) =>
      route.fulfill({
        json: { rows: [], total: 0, page: 1, pageSize: 10 },
      }),
    )
    await page.route("**/api/departments", (route) =>
      route.fulfill({ json: { departments: [] } }),
    )
    await page.goto("/module")

    const payroll = page.getByRole("link", {
      name: "Open Payroll workspace",
      exact: true,
    })
    await expect(payroll).toHaveCount(0)
    await page.getByRole("link", { name: "Open People & HR workspace" }).click()
    if (width < 768)
      await page.getByRole("button", { name: "Open navigation menu" }).click()
    const sidebar = page.getByRole("complementary", {
      name: "Primary navigation",
    })
    await expect(sidebar).toContainText("People & HR")
    await expect(sidebar).not.toContainText("Workforce Compliance")
    await sidebar.getByRole("button", { name: "Payroll", exact: true }).click()
    const payrollOverview = sidebar.getByRole("link", {
      name: "Payroll overview",
      exact: true,
    })
    await expect(payrollOverview).toHaveAttribute("href", "/module/payroll")
    await payrollOverview.click()
    await expect(page).toHaveURL("/module/payroll")
    await expect(
      page.getByRole("heading", { name: "Payroll Overview", exact: true }),
    ).toBeVisible()
    await expect(
      page.getByRole("navigation", { name: "Breadcrumb" }),
    ).toContainText("People & HR")
    await expect(
      page.getByRole("region", { name: "Payroll totals", exact: true }),
    ).toBeVisible()

    if (width < 768)
      await page.getByRole("button", { name: "Open navigation menu" }).click()
    const overview = sidebar.getByRole("link", {
      name: "Payroll overview",
      exact: true,
    })
    await expect(overview).toHaveAttribute("aria-current", "page")
    const sections = [
      "Compensation",
      "Settings",
      "Payroll Runs",
      "Approvals",
      "Disbursements",
      "Payslips & History",
    ]
    for (const section of sections) {
      const link = sidebar.getByRole("link", { name: section, exact: true })
      await expect(link).toBeVisible()
      await expect(link).not.toHaveAttribute("aria-disabled", "true")
    }
    await sidebar
      .getByRole("link", { name: "Compensation", exact: true })
      .click()
    await expect(page).toHaveURL("/module/payroll/compensation")
    await expect(
      page.getByRole("heading", { name: "Employee Compensation", exact: true }),
    ).toBeVisible()
    await expect(page.getByText("Read only", { exact: true })).toHaveCount(
      readOnly ? 1 : 0,
    )
    if (width >= 768) {
      await page.getByRole("button", { name: "Collapse sidebar" }).click()
      await sidebar
        .getByRole("button", { name: "Payroll", exact: true })
        .click()
      const flyout = page.getByRole("menu")
      for (const section of sections) {
        const item = flyout.getByRole("menuitem", { name: section })
        await expect(item).toBeVisible()
        await expect(item).not.toHaveAttribute("aria-disabled", "true")
      }
      await page.keyboard.press("Escape")
      await page.getByRole("button", { name: "Expand sidebar" }).click()
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
  })

for (const role of ["STAFF", "USER"] as const)
  test(`${role} cannot open the administrative Payroll route`, async ({
    page,
  }) => {
    await restoreSession(page, role)
    const reads: string[] = []
    page.on("request", (request) => {
      if (request.url().includes("/api/modules/payroll"))
        reads.push(request.url())
    })
    await page.goto("/module/payroll")
    await expect(page).toHaveURL(role === "USER" ? /\/dashboard$/ : /\/module$/)
    expect(reads).toEqual([])
    await expect(
      page.getByRole("heading", { name: "Payroll Management", exact: true }),
    ).toHaveCount(0)
  })

test("an unauthenticated visitor cannot open the administrative Payroll route", async ({
  page,
}) => {
  await page.goto("/module/payroll")
  await expect(page).toHaveURL(/\/(login|internal\/login)$/)
  await expect(
    page.getByRole("heading", { name: "Payroll Management", exact: true }),
  ).toHaveCount(0)
})

for (const role of ["ADMIN", "STAFF", "USER"] as const)
  test(`${role} cannot enter the global administrative module route`, async ({
    page,
  }) => {
    await restoreSession(page, role)
    const reads: string[] = []
    page.on("request", (request) => {
      if (request.url().includes("/api/modules/")) reads.push(request.url())
    })
    await page.goto("/module/project-management")
    await expect(page).toHaveURL(role === "USER" ? /\/dashboard$/ : /\/module$/)
    expect(reads).toEqual([])
  })

test("unknown and unavailable module routes disclose no administrative entry", async ({
  page,
  context,
}) => {
  await restoreSession(page, "SUPERADMIN")
  const reads = observeReads(page)
  for (const id of ["unknown-module"]) {
    const response = await page.goto(`/module/${id}`)
    await expect(
      page.getByRole("main", { name: "Administrative workspace" }),
    ).toHaveCount(0)
    await test.step("PG-031-F001-A001-T001 unknown module document", async () => {
      expect.soft(response?.status()).toBe(404)
      expect
        .soft(reads.filter((path) => path.startsWith("/api/modules")))
        .toEqual([])
    })
  }
  for (const role of ["STAFF", "SUPERADMIN"] as const) {
    await test.step(`PG-031-F001-A002-T003 staff-only dynamic route as ${role}`, async () => {
      const actorPage = await context.newPage()
      try {
        await restoreSession(actorPage, role)
        const actorReads = observeReads(actorPage)
        await actorPage.goto("/module/my-payroll")
        await expect.soft(actorPage).toHaveURL(/\/module$/)
        expect.soft(actorReads).not.toContain("/api/modules/my-payroll")
      } finally {
        await actorPage.close()
      }
    })
  }
})
