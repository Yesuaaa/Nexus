import assert from "node:assert/strict"
import { test } from "node:test"
import { Permissions } from "../src/features/auth/model/permissions.ts"
import {
  canAccessRoute,
  findRoutePolicy,
  getActiveWorkspaceModuleId,
  getNavigationLabel,
  getNavigationPolicies,
  isNavigationActive,
} from "../src/features/workspaces/model/route-policy.ts"

const permissionsByRole = {
  USER: [
    Permissions.DASHBOARD_READ,
    Permissions.PROFILE_READ,
    Permissions.PROFILE_CHANGE_PASSWORD,
  ],
  STAFF: [
    Permissions.DASHBOARD_READ,
    Permissions.PROFILE_READ,
    Permissions.PROFILE_CHANGE_PASSWORD,
    Permissions.DEPARTMENTS_READ,
  ],
  ADMIN: [
    Permissions.DASHBOARD_READ,
    Permissions.PROFILE_READ,
    Permissions.PROFILE_CHANGE_PASSWORD,
    Permissions.DEPARTMENTS_READ,
    Permissions.DEPARTMENTS_DETAILS,
    Permissions.DEPARTMENTS_MANAGE,
    Permissions.DEPARTMENTS_DELETE,
    Permissions.EMPLOYEES_READ,
    Permissions.EMPLOYEES_MANAGE,
    Permissions.WORKFORCE_READ,
    Permissions.WORKFORCE_MANAGE,
    Permissions.BILLING_READ,
    Permissions.BILLING_MANAGE,
    Permissions.SERVICES_READ,
    Permissions.SERVICES_MANAGE,
    Permissions.CLIENTS_READ,
    Permissions.PAYROLL_READ,
    Permissions.PAYROLL_MANAGE,
  ],
  SUPERADMIN: [
    Permissions.MODULES_ACCESS_ALL,
    Permissions.ORGANIZATION_READ_ALL,
    Permissions.SERVICES_READ,
    Permissions.SERVICES_MANAGE,
    Permissions.EMPLOYEES_READ,
    Permissions.EMPLOYEES_MANAGE,
    Permissions.WORKFORCE_READ,
    Permissions.WORKFORCE_MANAGE,
    Permissions.BILLING_READ,
    Permissions.CLIENTS_READ,
    Permissions.DASHBOARD_READ,
    Permissions.PROFILE_READ,
    Permissions.PROFILE_CHANGE_PASSWORD,
    Permissions.DEPARTMENTS_READ,
    Permissions.DEPARTMENTS_DETAILS,
    Permissions.DEPARTMENTS_MANAGE,
    Permissions.DEPARTMENTS_DELETE,
    Permissions.PAYROLL_READ,
    Permissions.ACCOUNTS_READ,
    Permissions.ACCOUNTS_RESET_PASSWORD,
    Permissions.ACCOUNTS_CREATE_BASIC,
    Permissions.ACCOUNTS_CREATE_PRIVILEGED,
    Permissions.ACCOUNTS_ASSIGN_BASIC,
    Permissions.ACCOUNTS_ASSIGN_PRIVILEGED,
    Permissions.ACCOUNTS_STATUS_BASIC,
    Permissions.ACCOUNTS_STATUS_PRIVILEGED,
  ],
}

function account(
  role,
  { headOf = null, permissions = permissionsByRole[role] } = {},
) {
  return {
    id: `${role.toLowerCase()}-1`,
    email: `${role.toLowerCase()}@example.com`,
    fullName: role,
    contactNumber: null,
    role,
    isActive: true,
    permissions,
    headOf,
    createdAt: "2026-01-01T00:00:00.000Z",
  }
}

const routeMatrix = {
  USER: [
    "/dashboard",
    "/messages?request=request-1",
    "/projects",
    "/projects/project-1",
    "/projects/project-1/deliverables/deliverable-1",
    "/services",
    "/service-requests",
    "/help",
    "/billing-logs",
    "/booked-services",
    "/calendar",
    "/profile",
    "/settings",
  ],
  STAFF: [
    "/dashboard",
    "/messages?project=project-1",
    "/projects",
    "/projects/project-1",
    "/project-workspace",
    "/project-workspace/new",
    "/project-workspace/project-1",
    "/calendar",
    "/profile",
    "/settings",
  ],
  STAFF_HEAD: [
    "/dashboard",
    "/messages",
    "/projects",
    "/project-workspace",
    "/request-inbox",
    "/request-inbox/overview",
    "/staff-workload",
    "/staff-workload/overview",
    "/calendar",
    "/profile",
    "/settings",
  ],
  ADMIN: [
    "/dashboard",
    "/messages",
    "/services",
    "/clients",
    "/departments",
    "/employees",
    "/module/payroll/runs",
    "/calendar",
    "/profile",
    "/settings",
  ],
  SUPERADMIN: [
    "/dashboard",
    "/services",
    "/clients",
    "/departments",
    "/employees",
    "/module/payroll/runs",
    "/messages",
    "/accounts",
    "/module/project-management",
    "/project-management",
    "/project-management/overview",
    "/project-management/departments/department-1/projects",
    "/module/service-operations/workload",
    "/module/project-management/workload",
    "/module/project-management/workload/overview",
    "/calendar",
    "/profile",
    "/settings",
  ],
}

const protectedRoutes = [
  "/module/service-operations/workload",
  "/module/project-management/workload",
  "/module/project-management/workload/overview",
  "/accounts",
  "/projects",
  "/project-workspace",
  "/project-management",
  "/project-management/overview",
  "/project-management/departments/department-1/projects",
  "/departments",
  "/employees",
  "/services",
  "/service-requests",
  "/help",
  "/billing-logs",
  "/clients",
  "/booked-services",
  "/staff-workload",
  "/staff-workload/overview",
  "/request-inbox",
  "/module/payroll/runs",
  "/request-inbox/overview",
]

for (const [actor, allowedRoutes] of Object.entries(routeMatrix)) {
  test(`${actor} keeps the characterized route-policy access matrix`, () => {
    const role = actor === "STAFF_HEAD" ? "STAFF" : actor
    const currentAccount = account(role, {
      headOf:
        actor === "STAFF_HEAD" ? { id: "department-1", name: "Design" } : null,
    })

    for (const pathname of allowedRoutes)
      assert.equal(canAccessRoute(currentAccount, pathname.split("?")[0]), true)

    for (const pathname of protectedRoutes) {
      const shouldAllow = allowedRoutes.some(
        (allowed) => allowed.split("?")[0] === pathname,
      )
      if (!shouldAllow)
        assert.equal(
          canAccessRoute(currentAccount, pathname),
          false,
          `${actor} unexpectedly accessed ${pathname}`,
        )
    }
  })
}

test("dynamic project routes are explicit and unknown descendants are denied", () => {
  assert.equal(findRoutePolicy("/projects/project-1")?.id, "projects-detail")
  assert.equal(
    findRoutePolicy("/projects/project-1/deliverables/deliverable-1")?.id,
    "projects-deliverable",
  )
  assert.equal(findRoutePolicy("/projects/project-1/unknown")?.id, undefined)
  assert.equal(
    findRoutePolicy("/project-workspace/new")?.id,
    "project-workspace-new",
  )
  assert.equal(
    findRoutePolicy("/project-workspace/overview")?.id,
    "project-workspace-overview",
  )
  assert.equal(
    findRoutePolicy("/project-workspace/project-1")?.id,
    "project-workspace-detail",
  )
  assert.equal(
    findRoutePolicy("/project-management")?.id,
    "admin-project-management",
  )
  assert.equal(
    findRoutePolicy("/project-management/overview")?.id,
    "admin-project-management-overview",
  )
  assert.equal(
    findRoutePolicy("/project-management/departments/department-1/projects")
      ?.id,
    "admin-project-management-department",
  )
  assert.equal(
    findRoutePolicy(
      "/project-management/departments/department-1/projects/extra",
    ),
    undefined,
  )
})

test("Payroll Runs is an explicit reader route for Admin and Superadmin", () => {
  assert.equal(findRoutePolicy("/module/payroll/runs")?.id, "payroll-runs")
  for (const role of ["ADMIN", "SUPERADMIN"])
    assert.equal(canAccessRoute(account(role), "/module/payroll/runs"), true)
  for (const role of ["STAFF", "USER"])
    assert.equal(canAccessRoute(account(role), "/module/payroll/runs"), false)
})

test("department-first Project Management routes require the current global read grants", () => {
  const superadmin = account("SUPERADMIN")
  const departmentRoutes = [
    "/project-management",
    "/project-management/departments/department-1/projects",
  ]
  const allRoutes = [...departmentRoutes, "/project-management/overview"]

  for (const pathname of allRoutes) {
    assert.equal(canAccessRoute(superadmin, pathname), true, pathname)
    assert.equal(
      getActiveWorkspaceModuleId(superadmin, pathname),
      "project-management",
    )
  }

  for (const role of ["ADMIN", "STAFF", "USER"]) {
    for (const pathname of allRoutes)
      assert.equal(
        canAccessRoute(account(role), pathname),
        false,
        `${role}: ${pathname}`,
      )
  }

  for (const permission of [
    Permissions.MODULES_ACCESS_ALL,
    Permissions.ORGANIZATION_READ_ALL,
  ]) {
    const withoutPermission = {
      ...superadmin,
      permissions: superadmin.permissions.filter((item) => item !== permission),
    }
    for (const pathname of allRoutes)
      assert.equal(canAccessRoute(withoutPermission, pathname), false, pathname)
  }

  const withoutDepartmentRead = {
    ...superadmin,
    permissions: superadmin.permissions.filter(
      (item) => item !== Permissions.DEPARTMENTS_READ,
    ),
  }
  assert.equal(
    canAccessRoute(withoutDepartmentRead, "/project-management/overview"),
    true,
  )
  for (const pathname of departmentRoutes)
    assert.equal(
      canAccessRoute(withoutDepartmentRead, pathname),
      false,
      pathname,
    )

  const managementNavigation = getNavigationPolicies(superadmin, "main").find(
    (policy) => policy.id === "admin-project-management",
  )
  assert.ok(managementNavigation)
  assert.equal(
    getNavigationPolicies(account("ADMIN"), "main").some(
      (policy) => policy.id === "admin-project-management",
    ),
    false,
  )
})

test("route policies reject unknown subroutes and prefix lookalikes", () => {
  assert.equal(findRoutePolicy("/departments/team-1")?.id, undefined)
  assert.equal(findRoutePolicy("/services/custom"), undefined)
  assert.equal(findRoutePolicy("/accounts-legacy"), undefined)
  assert.equal(findRoutePolicy("/booked-services/legacy-1")?.id, undefined)
})

test("workload oversight requires administrative module and organization-read grants", () => {
  const path = "/module/project-management/workload"
  assert.equal(findRoutePolicy(path)?.moduleId, "project-management")
  const actor = account("SUPERADMIN")
  assert.equal(canAccessRoute(actor, path), true)
  assert.equal(canAccessRoute(actor, "/staff-workload"), false)
  for (const permission of [
    Permissions.MODULES_ACCESS_ALL,
    Permissions.ORGANIZATION_READ_ALL,
  ]) {
    assert.equal(
      canAccessRoute(
        {
          ...actor,
          permissions: actor.permissions.filter((item) => item !== permission),
        },
        path,
      ),
      false,
    )
  }
  for (const role of ["ADMIN", "STAFF", "USER"]) {
    assert.equal(
      canAccessRoute(
        account(role, { headOf: { id: "head", name: "Design" } }),
        path,
      ),
      false,
    )
  }
  assert.equal(findRoutePolicy(`${path}/edit`), undefined)
})

test("route policies record the approved module ownership without claiming shared pages", () => {
  const expectedOwnership = {
    "/services": "service-operations",
    "/request-inbox": "service-operations",
    "/clients": "service-operations",
    "/projects/project-1": "project-management",
    "/project-workspace/project-1": "project-management",
    "/project-management": "project-management",
    "/project-management/overview": "project-management",
    "/project-management/departments/department-1/projects":
      "project-management",
    "/staff-workload": "project-management",
    "/employees": "people-hr",
    "/departments": "people-hr",
    "/accounts": "administration",
    "/messages": null,
    "/calendar": null,
    "/billing-logs": null,
    "/profile": null,
    "/settings": null,
  }

  for (const [pathname, moduleId] of Object.entries(expectedOwnership))
    assert.equal(findRoutePolicy(pathname)?.moduleId, moduleId)
})

test("the active workspace is derived from the current authorized pathname", () => {
  const client = account("USER")
  const staff = account("STAFF")
  const head = account("STAFF", {
    headOf: { id: "department-1", name: "Design" },
  })
  const admin = account("ADMIN")
  const superadmin = account("SUPERADMIN")

  assert.equal(
    getActiveWorkspaceModuleId(client, "/booked-services"),
    "service-operations",
  )
  assert.equal(
    getActiveWorkspaceModuleId(client, "/projects/project-1"),
    "project-management",
  )
  assert.equal(
    getActiveWorkspaceModuleId(staff, "/project-workspace/project-1"),
    "project-management",
  )
  assert.equal(
    getActiveWorkspaceModuleId(head, "/request-inbox"),
    "service-operations",
  )
  assert.equal(
    getActiveWorkspaceModuleId(head, "/staff-workload"),
    "project-management",
  )
  assert.equal(getActiveWorkspaceModuleId(admin, "/employees"), "people-hr")
  assert.equal(
    getActiveWorkspaceModuleId(admin, "/clients"),
    "service-operations",
  )
  assert.equal(
    getActiveWorkspaceModuleId(superadmin, "/accounts"),
    "administration",
  )

  for (const pathname of [
    "/dashboard",
    "/messages",
    "/calendar",
    "/profile",
    "/settings",
    "/billing-logs",
  ])
    assert.equal(getActiveWorkspaceModuleId(client, pathname), null)

  assert.equal(getActiveWorkspaceModuleId(staff, "/request-inbox"), null)
})

test("navigation is generated from the same policies without changing role visibility", () => {
  const expectedLabels = {
    USER: [
      "Dashboard",
      "Services",
      "Booked Requests",
      "Calendar",
      "My Projects",
    ],
    STAFF: [
      "Module",
      "Attendance",
      "Requests & Approvals",
      "My Payroll",
      "Calendar",
      "Project Workspace",
    ],
    STAFF_HEAD: [
      "Module",
      "Attendance",
      "Time Logs",
      "Requests & Approvals",
      "Audit Trail",
      "My Payroll",
      "Calendar",
      "Staff Workload",
      "Request Inbox",
      "Project Workspace",
    ],
    ADMIN: [
      "Module",
      "Overview",
      "Department Management",
      "Employee Management",
      "Attendance",
      "Time Logs",
      "Requests & Approvals",
      "Policies",
      "Audit Trail",
      "Payroll",
      "Service Management",
      "My Payroll",
      "Calendar",
      "Client Management",
    ],
    SUPERADMIN: [
      "Module",
      "Overview",
      "Request Overview",
      "Account Management",
      "Department Management",
      "Employee Management",
      "Time Logs",
      "Requests & Approvals",
      "Policies",
      "Audit Trail",
      "Payroll",
      "Service Management",
      "Calendar",
      "Staff Workload",
      "Client Management",
      "Project Workspace Management",
    ],
  }

  for (const [actor, labels] of Object.entries(expectedLabels)) {
    const role = actor === "STAFF_HEAD" ? "STAFF" : actor
    const currentAccount = account(role, {
      headOf:
        actor === "STAFF_HEAD" ? { id: "department-1", name: "Design" } : null,
    })
    assert.deepEqual(
      getNavigationPolicies(currentAccount, "main").map((policy) =>
        getNavigationLabel(policy, currentAccount),
      ),
      labels,
    )
    assert.deepEqual(
      getNavigationPolicies(currentAccount, "system-tool").map((policy) =>
        getNavigationLabel(policy, currentAccount),
      ),
      actor === "SUPERADMIN"
        ? [
            "Project Logs",
            "Service Logs",
            "People & HR Logs",
            "Workforce Logs",
            "Administration Logs",
          ]
        : [],
    )
    assert.deepEqual(
      getNavigationPolicies(currentAccount, "footer").map((policy) =>
        getNavigationLabel(policy, currentAccount),
      ),
      actor === "USER" ? ["Help & Support"] : [],
    )
  }
})

test("Admin account sections and Administration Logs require Superadmin account access", () => {
  const superadmin = account("SUPERADMIN")
  const admin = account("ADMIN")
  for (const path of [
    "/accounts/employees",
    "/accounts/clients",
    "/module/administration/logs",
  ]) {
    assert.equal(canAccessRoute(superadmin, path), true)
    assert.equal(getActiveWorkspaceModuleId(superadmin, path), "administration")
    assert.equal(canAccessRoute(admin, path), false)
  }
  assert.equal(canAccessRoute(superadmin, "/accounts/admins"), false)
  assert.equal(canAccessRoute(superadmin, "/accounts/roles"), false)
})

test("An Admin's page grants limit navigation within a module", () => {
  const admin = {
    ...account("ADMIN"),
    adminPageAccess: [
      "billing-expenses:read",
      "payroll-reports:read",
      "workforce-policies:read",
    ],
  }
  assert.equal(canAccessRoute(admin, "/billing-finance/expenses"), true)
  assert.equal(
    canAccessRoute(admin, "/billing-finance/management/invoices"),
    false,
  )
  assert.equal(canAccessRoute(admin, "/module/payroll/reports"), true)
  assert.equal(canAccessRoute(admin, "/module/payroll/runs"), false)
  assert.equal(canAccessRoute(admin, "/attendance/policies/management"), true)
  assert.equal(canAccessRoute(admin, "/attendance/time-logs/records"), false)
  assert.equal(canAccessRoute(admin, "/attendance/check-ins"), true)
})

test("Payroll settings subpages use the existing Settings read grant", () => {
  const allowed = {
    ...account("ADMIN"),
    adminPageAccess: ["payroll-settings:read"],
  }
  const denied = { ...account("ADMIN"), adminPageAccess: ["payroll-runs:read"] }
  for (const section of [
    "schedule",
    "overtime-premium",
    "payslips",
    "disbursements",
    "readiness",
    "audit-history",
  ]) {
    const path = "/module/payroll/settings/" + section
    assert.equal(canAccessRoute(allowed, path), true, path)
    assert.equal(canAccessRoute(denied, path), false, path)
    assert.equal(
      getActiveWorkspaceModuleId(allowed, path),
      getActiveWorkspaceModuleId(allowed, "/module/payroll/settings"),
      path,
    )
  }
})

test("project navigation remains active on current dynamic project routes", () => {
  const client = account("USER")
  const projectsPolicy = getNavigationPolicies(client, "main").find(
    (policy) => policy.id === "projects",
  )
  assert.ok(projectsPolicy)
  assert.equal(isNavigationActive(projectsPolicy, "/projects/project-1"), true)

  const staff = account("STAFF")
  const workspacePolicy = getNavigationPolicies(staff, "main").find(
    (policy) => policy.id === "project-workspace",
  )
  assert.ok(workspacePolicy)
  assert.equal(
    isNavigationActive(workspacePolicy, "/project-workspace/project-1"),
    true,
  )
})

for (const moduleId of [
  "service-operations",
  "project-management",
  "people-hr",
  "attendance-monitoring",
])
  test(`${moduleId} logs require a current Superadmin and both administrative grants`, () => {
    const path = `/module/${moduleId}/logs`
    const sa = account("SUPERADMIN")
    assert.equal(canAccessRoute(sa, path), true)
    assert.equal(getActiveWorkspaceModuleId(sa, path), moduleId)
    for (const role of ["ADMIN", "STAFF", "USER"])
      assert.equal(
        canAccessRoute(account(role, { permissions: sa.permissions }), path),
        false,
      )
    assert.equal(canAccessRoute({ ...sa, isActive: false }, path), false)
    for (const permission of [
      Permissions.MODULES_ACCESS_ALL,
      Permissions.ORGANIZATION_READ_ALL,
    ])
      assert.equal(
        canAccessRoute(
          {
            ...sa,
            permissions: sa.permissions.filter((value) => value !== permission),
          },
          path,
        ),
        false,
      )
  })

test("department-head handoff immediately removes head-only routes and navigation", () => {
  const currentHead = account("STAFF", {
    headOf: { id: "department-1", name: "Design" },
  })
  const ordinaryStaff = { ...currentHead, headOf: null }

  assert.equal(canAccessRoute(currentHead, "/request-inbox"), true)
  assert.equal(canAccessRoute(ordinaryStaff, "/request-inbox"), false)
  assert.deepEqual(
    getNavigationPolicies(ordinaryStaff, "main").map((policy) => policy.id),
    [
      "dashboard",
      "attendance",
      "attendance-requests",
      "staff-my-payroll",
      "calendar",
      "project-workspace",
    ],
  )
})

test("Module route and launcher links remain internal-only", () => {
  const client = account("USER")
  assert.equal(canAccessRoute(client, "/module"), false)
  for (const role of ["STAFF", "ADMIN", "SUPERADMIN"]) {
    const actor = account(role)
    assert.equal(canAccessRoute(actor, "/module"), true)
    const navigation = getNavigationPolicies(actor, "main").find(
      (policy) => policy.id === "dashboard",
    ).navigation
    assert.equal(navigation.href(actor), "/module")
  }
})

test("management overviews retain authorization and module context", () => {
  for (const [path, moduleId] of [
    ["/departments/overview", "people-hr"],
    ["/employees/overview", "people-hr"],
    ["/services/overview", "service-operations"],
  ]) {
    assert.equal(canAccessRoute(account("ADMIN"), path), true)
    assert.equal(getActiveWorkspaceModuleId(account("ADMIN"), path), moduleId)
    assert.equal(canAccessRoute(account("SUPERADMIN"), path), true)
    assert.equal(
      getActiveWorkspaceModuleId(account("SUPERADMIN"), path),
      moduleId,
    )
    for (const role of ["USER", "STAFF"])
      assert.equal(canAccessRoute(account(role), path), false)
  }
  assert.equal(canAccessRoute(account("USER"), "/services"), true)
})

test("reconciliation workspaces retain the existing role and permission boundary", () => {
  for (const suffix of ["", "/overview", "/employees", "/exceptions"]) {
    const path = "/module/payroll/reconciliation" + suffix
    assert.equal(canAccessRoute(account("ADMIN"), path), true)
    assert.equal(canAccessRoute(account("SUPERADMIN"), path), true)
    assert.equal(canAccessRoute(account("STAFF"), path), false)
    assert.equal(canAccessRoute(account("USER"), path), false)
    assert.equal(
      canAccessRoute(
        account("ADMIN", {
          permissions: permissionsByRole.ADMIN.filter(
            (permission) => permission !== Permissions.PAYROLL_READ,
          ),
        }),
        path,
      ),
      false,
    )
  }
})

test("payroll overview routes retain their corresponding page grants", () => {
  for (const section of ["compensation", "disbursements", "reconciliation"]) {
    const path = `/module/payroll/${section}/overview`
    const allowed = {
      ...account("ADMIN"),
      adminPageAccess: [`payroll-${section}:read`],
    }
    const denied = {
      ...account("ADMIN"),
      adminPageAccess: ["payroll-runs:read"],
    }
    assert.equal(canAccessRoute(allowed, path), true, path)
    assert.equal(canAccessRoute(denied, path), false, path)
    assert.equal(canAccessRoute(account("SUPERADMIN"), path), true, path)
    assert.equal(canAccessRoute(account("STAFF"), path), false, path)
  }
  assert.equal(
    canAccessRoute(account("ADMIN"), "/module/payroll/compensation/unknown"),
    false,
  )
})
