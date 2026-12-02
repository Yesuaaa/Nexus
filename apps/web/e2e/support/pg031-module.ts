import { expect, type Page } from "@playwright/test"

export const modules = {
  "people-hr": [
    "People & HR",
    "Manage employee records and department structure.",
    "/employees",
  ],
  "attendance-monitoring": [
    "Workforce Compliance",
    "Review attendance, time logs, and attendance policies.",
    "/attendance/time-logs/overview",
  ],
  administration: [
    "Administration",
    "Manage user accounts, access controls, and the public project showcase.",
    "/accounts",
  ],
  "billing-finance": [
    "Billing & Finance",
    "Manage invoicing and financial activity.",
    "/billing-finance/overview",
  ],
  "project-management": [
    "Project Management",
    "Coordinate projects, milestones, and deliverables.",
    "/project-management/overview",
  ],
  "service-operations": [
    "Service Operations",
    "Browse services and manage service requests.",
    "/services",
  ],
} as const

export function moduleDetail(id: keyof typeof modules) {
  const [title, description, href] = modules[id]
  return { module: { id, title, description, href } }
}

export const detailPath = (id: string) => `/api/modules/${id}`
export const emptyProjects = {
  projects: [],
  departments: [],
  total: 0,
  page: 1,
  pageSize: 20,
}
export const workspace = (page: Page) =>
  page.getByRole("main", { name: "Administrative workspace" })

export function observeReads(page: Page) {
  const paths: string[] = []
  page.on("request", (request) => {
    const { pathname } = new URL(request.url())
    if (request.method() === "GET" && pathname.startsWith("/api/"))
      paths.push(pathname)
  })
  return paths
}

export function deferred() {
  let release!: () => void
  const promise = new Promise<void>((resolve) => {
    release = resolve
  })
  return { promise, release }
}

export async function expectFallback(page: Page, id: keyof typeof modules) {
  const { title, description } = moduleDetail(id).module
  const main = workspace(page)
  await expect(
    main.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible()
  await expect(main.getByText(description, { exact: true })).toBeVisible()
  await expect(
    main.getByText(
      "Additional administrative tools are not available here yet. Operational work remains with the assigned staff.",
      { exact: true },
    ),
  ).toBeVisible()
}
