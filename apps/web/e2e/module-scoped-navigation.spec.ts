import { expect, test, type Page } from "@playwright/test"
import {
  configureRegressionTest,
  accountFor,
  live,
  restoreSession,
} from "./regression-support"
import type { ProjectManagementOverview } from "../src/features/admin-project-management/api/project-management-api"

configureRegressionTest()
test.skip(live, "Module navigation regressions use isolated API fixtures")

function mainMenu(page: Page) {
  return page.getByRole("navigation", { name: "Main menu", exact: true })
}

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

for (const role of ["SUPERADMIN"] as const) {
  test(`${role} enters the read-only Project Management directory`, async ({
    page,
  }) => {
    const projectDataRequests: string[] = []
    const departmentDirectoryRequests: string[] = []
    page.on("request", (request) => {
      const pathname = new URL(request.url()).pathname
      if (
        pathname.startsWith("/api/project-workspace") ||
        pathname.startsWith("/api/project-conversations") ||
        pathname.startsWith("/api/projects")
      )
        projectDataRequests.push(pathname)
    })
    await restoreSession(page, role)
    await page.route("**/api/project-management/overview", (route) =>
      route.fulfill({ json: emptyProjectManagementOverview }),
    )
    await page.route(
      "**/api/departments/project-management-directory",
      (route) => {
        departmentDirectoryRequests.push(
          new URL(route.request().url()).pathname,
        )
        return route.fulfill({ json: { departments: [] } })
      },
    )
    await page.goto("/module")
    await expect(page.getByRole("img", { name: "Converyn" })).toBeVisible()
    await expect(
      page.getByRole("button", { name: /^Notifications/ }),
    ).toBeVisible()
    await page
      .getByRole("link", {
        name: "Open Project Management workspace",
        exact: true,
      })
      .click()
    await expect(page).toHaveURL("/project-management/overview")
    const workspaceGroup = mainMenu(page).getByRole("button", {
      name: "Project Workspace",
      exact: true,
    })
    if ((await workspaceGroup.getAttribute("aria-expanded")) !== "true")
      await workspaceGroup.click()
    await mainMenu(page)
      .getByRole("link", {
        name: "Project Workspace Management",
        exact: true,
      })
      .click()
    await expect(page).toHaveURL(/\/project-management$/)

    const menu = mainMenu(page)
    await expect(
      menu.getByRole("link", {
        name: "Project Workspace Management",
        exact: true,
      }),
    ).toHaveAttribute("aria-current", "page")
    await expect(
      menu.getByRole("link", {
        name: "Project Workspace overview",
        exact: true,
      }),
    ).toBeVisible()
    await expect(
      menu.getByRole("link", { name: "Project Messages", exact: true }),
    ).toHaveCount(0)
    await expect(
      menu.getByRole("link", { name: "Calendar", exact: true }),
    ).toBeVisible()
    await expect(
      menu.getByRole("link", { name: "Internal Messages", exact: true }),
    ).toBeVisible()
    await expect(
      page.getByRole("heading", {
        name: "Project Management",
        exact: true,
      }),
    ).toBeVisible()
    await expect(page.getByText("No departments created yet.")).toBeVisible()
    expect(departmentDirectoryRequests).toContain(
      "/api/departments/project-management-directory",
    )
    expect(projectDataRequests).toEqual([])

    await menu
      .getByRole("link", {
        name: "Project Workspace overview",
        exact: true,
      })
      .click()
    await expect(page).toHaveURL(/\/project-management\/overview$/)
    await expect(
      page.getByRole("heading", {
        name: "Project Overview",
        exact: true,
      }),
    ).toBeVisible()
    await expect(
      page
        .getByRole("navigation", { name: "Breadcrumb" })
        .getByText("Overview"),
    ).toBeVisible()
    await expect(page.getByText("No project records yet.")).toBeVisible()

    await menu
      .getByRole("link", { name: "Switch Workspace", exact: true })
      .click()
    await expect(page).toHaveURL(/\/module$/)
    expect(projectDataRequests).toEqual([])
  })
}

const topbarActors = [
  {
    label: "Superadmin Administration",
    role: "SUPERADMIN",
    path: "/accounts",
  },
  {
    label: "Superadmin Project Management",
    role: "SUPERADMIN",
    path: "/project-management",
  },
  { label: "Staff", role: "STAFF", path: "/project-workspace" },
  {
    label: "Department Head",
    role: "STAFF",
    path: "/project-workspace",
    account: { headOf: { id: "design", name: "Design" } },
  },
  { label: "Client", role: "USER", path: "/dashboard" },
] as const

for (const actor of topbarActors) {
  for (const viewport of [
    { label: "desktop", width: 1440, expectedHeight: 60 },
    { label: "tablet", width: 900, expectedHeight: 60 },
    { label: "mobile", width: 390, expectedHeight: 58 },
  ]) {
    test(`${actor.label} topbar stays compact and aligned on ${viewport.label}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: viewport.width, height: 844 })
      await restoreSession(page, actor.role, {
        account: "account" in actor ? actor.account : undefined,
      })
      await page.goto(actor.path)

      const topbar = page.locator("[data-portal-topbar]")
      const topbarBox = await topbar.boundingBox()
      expect(topbarBox).not.toBeNull()
      if (!topbarBox) throw new Error("Topbar is not visible")
      expect(topbarBox.height).toBe(viewport.expectedHeight)

      const childCenterOffsets = await topbar.evaluate((element) => {
        const bounds = element.getBoundingClientRect()
        return Array.from(element.children)
          .filter((child) => child.getBoundingClientRect().height > 0)
          .map((child) => {
            const childBounds = child.getBoundingClientRect()
            return Math.abs(
              childBounds.top +
                childBounds.height / 2 -
                (bounds.top + bounds.height / 2),
            )
          })
      })
      expect(childCenterOffsets.every((offset) => offset < 1)).toBe(true)

      if (viewport.width >= 768) {
        const sidebarBox = await page.locator("#app-sidebar").boundingBox()
        expect(sidebarBox).not.toBeNull()
        if (!sidebarBox) throw new Error("Sidebar is not visible")
        expect(topbarBox.x - sidebarBox.x - sidebarBox.width).toBeCloseTo(8, 1)
        expect(topbarBox.y + topbarBox.height).toBeCloseTo(
          sidebarBox.y + viewport.expectedHeight,
          1,
        )
      } else {
        await expect(
          page.getByRole("button", { name: "Open navigation menu" }),
        ).toBeVisible()
      }
    })
  }
}

test("Staff cannot access the Admin Project Management shell routes", async ({
  page,
}) => {
  await restoreSession(page, "STAFF")
  await page.goto("/project-management")
  await expect(page).toHaveURL(/\/module$/)
  await expect(
    page.getByRole("link", {
      name: "Open Project Management workspace",
      exact: true,
    }),
  ).toHaveAttribute("href", "/project-workspace")
})

test("Admin cannot access the Superadmin Project Management routes", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  for (const path of [
    "/project-management",
    "/project-management/overview",
    "/project-management/departments/department-1/projects",
  ]) {
    await page.goto(path)
    await expect(page).toHaveURL(/\/module$/)
  }
  await expect(
    page.getByRole("link", {
      name: "Open Project Management workspace",
      exact: true,
    }),
  ).toHaveCount(0)
})

test("Client moves directly between services and projects without switching workspaces", async ({
  page,
}) => {
  await restoreSession(page, "USER")
  await page.goto("/dashboard")
  const menu = mainMenu(page)

  await expect(menu.getByRole("link", { name: "Dashboard" })).toBeVisible()
  await expect(menu.getByRole("link", { name: "Calendar" })).toBeVisible()
  await expect(menu.getByRole("link", { name: "Services" })).toBeVisible()
  await expect(menu.getByRole("link", { name: "My Projects" })).toBeVisible()

  await page
    .getByRole("link", {
      name: "Services",
      exact: true,
    })
    .click()
  await expect(page).toHaveURL(/\/services$/)
  await expect(
    menu.getByText("Service Operations", { exact: true }),
  ).toHaveCount(0)
  await expect(
    menu.getByRole("link", { name: "Switch Workspace", exact: true }),
  ).toHaveCount(0)
  await expect(
    menu.getByRole("link", { name: "Services", exact: true }),
  ).toHaveAttribute("aria-current", "page")
  await expect(
    menu.getByRole("link", { name: "Booked Requests", exact: true }),
  ).toBeVisible()
  await expect(
    menu.getByRole("link", { name: "My Projects", exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole("link", { name: "Help & Support", exact: true }),
  ).toBeVisible()
  await expect(
    menu.getByRole("link", { name: "Chats", exact: true }),
  ).toBeVisible()

  await page.route("**/api/projects", (route) => route.fulfill({ json: [] }))
  await page
    .getByRole("link", {
      name: "My Projects",
      exact: true,
    })
    .click()
  await expect(page).toHaveURL(/\/projects$/)
  await expect(
    menu.getByText("Project Management", { exact: true }),
  ).toHaveCount(0)
  await expect(
    menu.getByRole("link", { name: "My Projects", exact: true }),
  ).toHaveAttribute("aria-current", "page")
  await expect(menu.getByRole("link", { name: "Services" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Help & Support" })).toHaveCount(
    1,
  )
  await page.reload()
  await expect(menu.getByRole("link", { name: "Services" })).toBeVisible()
  await expect(
    menu.getByRole("link", { name: "Switch Workspace" }),
  ).toHaveCount(0)
})

for (const workspace of [
  {
    title: "Service Operations",
    link: "Service Management",
    hidden: "Employee Management",
  },
  {
    title: "People & HR",
    link: "Employee Management",
    hidden: "Service Management",
  },
]) {
  test(`${workspace.title} retains its shell through shared utilities and reload`, async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN")
    await page.route("**/api/internal-conversations/contacts", (route) =>
      route.fulfill({ json: [] }),
    )
    await page.route("**/api/projects/calendar?**", (route) =>
      route.fulfill({ json: [] }),
    )
    await page.route("**/api/auth/profile", (route) =>
      route.fulfill({
        json: { user: accountFor("ADMIN"), employee: null, specialist: null },
      }),
    )
    await page.goto("/module")
    await page
      .getByRole("link", {
        name: `Open ${workspace.title} workspace`,
        exact: true,
      })
      .click()
    const menu = mainMenu(page)

    await menu
      .getByRole("link", { name: "Internal Messages", exact: true })
      .click()
    await expect(page).toHaveURL(/\/messages\?mode=internal$/)
    await expect(page.locator("#app-sidebar")).toHaveCount(0)

    await page.goto("/messages?mode=internal")
    await page.reload()
    await expect(page.locator("#app-sidebar")).toHaveCount(0)
    await expect(
      page.getByRole("button", { name: "Notifications", exact: true }),
    ).toBeVisible()

    await page.goto("/calendar")
    await expect(page).toHaveURL(/\/calendar$/)
    await expect(
      menu.getByRole("link", { name: workspace.link, exact: true }),
    ).toBeVisible()

    for (const label of ["Profile", "Settings"]) {
      await page
        .getByRole("button", { name: "Account menu", exact: true })
        .click()
      await page.getByRole("menuitem", { name: label, exact: true }).click()
      await expect(page).toHaveURL(
        label === "Profile" ? /\/profile$/ : /\/settings$/,
      )
      await expect(
        menu.getByText(workspace.title, { exact: true }),
      ).toBeVisible()
    }

    await menu
      .getByRole("link", { name: "Switch Workspace", exact: true })
      .click()
    await expect(page).toHaveURL(/\/module$/)
    await expect(page.locator("#app-sidebar")).toHaveCount(0)
    await expect(page.locator("[data-portal-topbar]")).toHaveCount(1)
    await expect
      .poll(() =>
        page.evaluate(() => sessionStorage.getItem("nexus.workspace.actor")),
      )
      .toBeNull()

    await page.goto("/messages?mode=internal")
    await expect(page.locator("#app-sidebar")).toHaveCount(0)
  })
}

test("management access loss clears People & HR context", async ({ page }) => {
  await restoreSession(page, "ADMIN")
  await page.goto("/employees")
  await page.route("**/api/internal-conversations/contacts", (route) =>
    route.fulfill({ json: [] }),
  )
  await mainMenu(page)
    .getByRole("link", { name: "Internal Messages", exact: true })
    .click()
  await expect(page).toHaveURL(/\/messages\?mode=internal$/)
  await expect(page.locator("#app-sidebar")).toHaveCount(0)

  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ json: { user: accountFor("ADMIN", { permissions: [] }) } }),
  )
  await page.evaluate(() =>
    window.dispatchEvent(new Event("nexus:account-updated")),
  )
  await expect(page.locator("#app-sidebar")).toHaveCount(0)
  await page.goto("/employees")
  await expect(page).toHaveURL(/\/module$/)
  await expect(page.locator("#app-sidebar")).toHaveCount(0)
  await expect(page.locator("[data-portal-topbar]")).toHaveCount(1)
})

test("remembered module context is isolated by account", async ({ page }) => {
  await restoreSession(page, "ADMIN", { account: { id: "second-admin" } })
  await page.route("**/api/internal-conversations/contacts", (route) =>
    route.fulfill({ json: [] }),
  )
  await page.addInitScript(() =>
    sessionStorage.setItem("nexus.workspace.actor", "people-hr"),
  )
  await page.goto("/messages?mode=internal")
  await expect(page.locator("#app-sidebar")).toHaveCount(0)
})

test("authorized deep links replace the previous module and browser history restores it", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await page.goto("/employees")
  const menu = mainMenu(page)
  await expect(menu.getByText("People & HR", { exact: true })).toBeVisible()
  await page.goto("/services")
  await expect(
    menu.getByText("Service Operations", { exact: true }),
  ).toBeVisible()
  await expect(
    menu.getByRole("link", { name: "Employee Management" }),
  ).toHaveCount(0)
  await page.goBack()
  await expect(menu.getByText("People & HR", { exact: true })).toBeVisible()
})

test("Admin switches between Service Operations and People & HR scopes", async ({
  page,
}) => {
  await restoreSession(page, "ADMIN")
  await page.goto("/dashboard")
  const menu = mainMenu(page)

  await page
    .getByRole("link", {
      name: "Open Service Operations workspace",
      exact: true,
    })
    .click()
  await expect(
    menu.getByRole("link", { name: "Service Management", exact: true }),
  ).toBeVisible()
  await expect(
    menu.getByRole("link", { name: "Client Management", exact: true }),
  ).toBeVisible()
  await expect(
    menu.getByRole("link", { name: "Employee Management" }),
  ).toHaveCount(0)

  await menu
    .getByRole("link", { name: "Switch Workspace", exact: true })
    .click()
  await page
    .getByRole("link", { name: "Open People & HR workspace", exact: true })
    .click()
  await expect(page).toHaveURL(/\/employees$/)
  await expect(menu.getByText("People & HR", { exact: true })).toBeVisible()
  await expect(
    menu.getByRole("button", { name: "Attendance", exact: true }),
  ).toHaveCount(0)
  await expect(
    menu.getByRole("link", { name: "Department Management", exact: true }),
  ).toBeVisible()
  await expect(
    menu.getByRole("link", { name: "Employee Management", exact: true }),
  ).toHaveAttribute("aria-current", "page")
  await expect(
    menu.getByRole("link", { name: "Service Management" }),
  ).toHaveCount(0)
})

test("department head keeps request and workload navigation in their approved modules", async ({
  page,
}) => {
  await restoreSession(page, "STAFF", {
    account: { headOf: { id: "design", name: "Design" } },
  })
  await page.route("**/api/workload?**", (route) =>
    route.fulfill({
      json: {
        department: { id: "design", name: "Design" },
        staff: [],
        projects: [],
      },
    }),
  )
  await page.route("**/api/request-inbox/overview", (route) =>
    route.fulfill({
      json: {
        department: { id: "design", name: "Design" },
        total: 0,
        statusCounts: {},
        recentRequests: [],
      },
    }),
  )
  await page.route("**/api/request-inbox?**", (route) =>
    route.fulfill({
      json: {
        department: { id: "design", name: "Design" },
        serviceRequests: [],
        total: 0,
        page: 1,
        pageSize: 10,
      },
    }),
  )
  await page.goto("/dashboard")
  const menu = mainMenu(page)

  await page
    .getByRole("link", {
      name: "Open Service Operations workspace",
      exact: true,
    })
    .click()
  await expect(page).toHaveURL(/\/request-inbox\/overview$/)
  await expect(
    menu.getByRole("button", { name: "Service", exact: true }),
  ).toHaveAttribute("aria-expanded", "true")
  await expect(
    menu.getByRole("link", { name: "Request overview", exact: true }),
  ).toHaveAttribute("aria-current", "page")
  await expect(
    menu.getByRole("button", { name: "Staff Workload" }),
  ).toHaveCount(0)
  await expect(
    menu.getByRole("link", { name: "Project Workspace" }),
  ).toHaveCount(0)
  const request = menu.getByRole("link", { name: "Request Inbox", exact: true })
  await expect(request).toHaveText("Request")
  await request.click()
  await expect(page).toHaveURL(/\/request-inbox$/)
  await expect(request).toHaveAttribute("aria-current", "page")
  await expect(
    page.getByRole("navigation", { name: "Breadcrumb" }),
  ).toContainText("Service")

  await menu
    .getByRole("link", { name: "Switch Workspace", exact: true })
    .click()
  await page
    .getByRole("link", {
      name: "Open Project Management workspace",
      exact: true,
    })
    .click()
  await expect(page).toHaveURL(/\/project-workspace$/)
  await expect(
    menu.getByRole("button", { name: "Project Workspace", exact: true }),
  ).toHaveAttribute("aria-expanded", "true")
  await expect(
    menu.getByRole("link", {
      name: "Project Workspace Management",
      exact: true,
    }),
  ).toHaveAttribute("aria-current", "page")
  await expect(
    menu.getByRole("button", { name: "Staff Workload", exact: true }),
  ).toBeVisible()
  await expect(menu.getByRole("link", { name: "Request Inbox" })).toHaveCount(0)
  await menu
    .getByRole("button", { name: "Staff Workload", exact: true })
    .click()
  await menu
    .getByRole("link", { name: "Staff Workload overview", exact: true })
    .click()
  await expect(page).toHaveURL(/\/staff-workload\/overview$/)
  await expect(
    page.getByRole("heading", { name: "Staff Workload Overview" }),
  ).toBeVisible()
  await menu
    .getByRole("link", { name: "Staff Workload Management", exact: true })
    .click()
  await expect(page).toHaveURL(/\/staff-workload$/)
})

test("Superadmin retains the Administration module scope", async ({ page }) => {
  await restoreSession(page, "SUPERADMIN")
  await page.goto("/dashboard")
  const entry = page.getByRole("link", {
    name: "Open Administration workspace",
    exact: true,
  })
  await entry.focus()
  await entry.click()

  const menu = mainMenu(page)
  await expect(page).toHaveURL(/\/accounts\/employees$/)
  await expect(menu.getByText("Administration", { exact: true })).toBeVisible()
  await expect(
    menu.getByRole("button", { name: "Account Management", exact: true }),
  ).toHaveAttribute("aria-expanded", "true")
  await expect(
    menu.getByRole("link", { name: "Employee Management", exact: true }),
  ).toHaveAttribute("aria-current", "page")
  await expect(
    menu.getByRole("link", { name: "Switch Workspace", exact: true }),
  ).toBeVisible()
})

test("shared and compatibility deep links derive the correct navigation scope", async ({
  page,
}) => {
  await restoreSession(page, "USER")
  await page.route("**/api/project-conversations/project-1", (route) =>
    route.fulfill({
      json: {
        conversation: {
          fullName: "Website launch",
          imageUrl: null,
          position: "Project group chat",
          department: null,
        },
        participants: [],
        project: {
          id: "project-1",
          name: "Website launch",
          description: null,
          status: "IN_PROGRESS",
          startDate: null,
          workspaceId: "group:workspace-1",
          serviceName: "Website Development",
          referenceNumber: "SR-WEB-001",
        },
        archived: false,
        canSend: true,
        canSubmitDeliverables: false,
        deliverables: [],
        messages: [],
        nextCursor: null,
      },
    }),
  )
  await page.route("**/api/service-requests?**", (route) =>
    route.fulfill({
      json: { serviceRequests: [], total: 0, page: 1, pageSize: 10 },
    }),
  )
  await page.route("**/api/request-workflows/billing", (route) =>
    route.fulfill({ json: [] }),
  )
  const menu = mainMenu(page)

  await page.goto("/messages?project=project-1")
  await expect(page).toHaveURL(/\/messages\?project=project-1$/)
  await expect(page.locator("#app-sidebar")).toHaveCount(0)
  await expect(
    page.getByRole("navigation", { name: "Conversations" }),
  ).toBeVisible()
  await page.getByRole("link", { name: "Back to dashboard" }).click()
  await expect(menu.getByRole("link", { name: "Dashboard" })).toBeVisible()
  await expect(
    menu.getByRole("link", { name: "Switch Workspace" }),
  ).toHaveCount(0)
  await expect(menu.getByRole("link", { name: "Services" })).toBeVisible()
  await expect(menu.getByRole("link", { name: "My Projects" })).toBeVisible()

  await page.goto("/booked-services")
  await expect(
    menu.getByRole("link", { name: "Switch Workspace", exact: true }),
  ).toHaveCount(0)
  await expect(
    menu.getByText("Service Operations", { exact: true }),
  ).toHaveCount(0)
  await expect(menu.getByRole("link", { name: "Services" })).toBeVisible()

  await page.goto("/billing-logs")
  await expect(menu.getByRole("link", { name: "Dashboard" })).toBeVisible()
  await expect(
    menu.getByRole("link", { name: "Switch Workspace" }),
  ).toHaveCount(0)
  await expect(menu.getByRole("link", { name: "Calendar" })).toBeVisible()
})

test("client mobile drawer retains direct navigation when collapsed and closes after navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await restoreSession(page, "USER")
  await page.addInitScript(() =>
    sessionStorage.setItem("nexus.layout.sidebar-collapsed", "true"),
  )
  await page.goto("/services")
  await page.getByRole("button", { name: "Open navigation menu" }).click()

  const sidebar = page.getByRole("complementary", {
    name: "Primary navigation",
  })
  await expect(
    sidebar.getByText("Service Operations", { exact: true }),
  ).toHaveCount(0)
  await expect(
    sidebar.getByRole("link", { name: "Switch Workspace", exact: true }),
  ).toHaveCount(0)
  await expect(
    sidebar.getByRole("link", { name: "Booked Requests", exact: true }),
  ).toBeVisible()
  await expect(sidebar.getByRole("link", { name: "My Projects" })).toHaveCount(
    1,
  )

  await sidebar.getByRole("link", { name: "Dashboard", exact: true }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.locator("#app-sidebar")).toHaveAttribute(
    "data-drawer-open",
    "false",
  )
})
