import { expect, test } from "@playwright/test"
import { configureRegressionTest, restoreSession } from "../regression-support"

configureRegressionTest()
const fixture = {
  id: "workspace-1",
  rowId: "group:workspace-1",
  kind: "group",
  name: "Brand launch",
  structure: "SEPARATE",
  status: "IN_PROGRESS",
  client: { id: "client", fullName: "Demo Client" },
  updatedAt: "2026-11-20T00:00:00Z",
  activityCount: 1,
  canCreate: true,
  canManage: true,
  canRename: true,
  workstreams: [
    {
      id: "project-1",
      requestId: null,
      name: "Brand launch",
      description: "A real project scope",
      serviceName: "Design",
      referenceNumber: null,
      workflowState: null,
      status: "IN_PROGRESS",
      startDate: "2026-01-01T00:00:00Z",
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-11-20T00:00:00Z",
      templateKey: null,
      taskCount: 3,
      completedTaskCount: 1,
      canUploadDeliverables: false,
      canAssign: false,
      plan: {
        phases: [
          {
            id: "phase-1",
            title: "Discovery",
            tasks: [
              {
                id: "task-1",
                title: "Research",
                role: "Designer",
                status: "DONE",
              },
              {
                id: "task-2",
                title: "Prepare assets",
                role: "Designer",
                status: "IN_PROGRESS",
                employeeId: "staff-1",
                dueDate: "2099-11-20",
              },
            ],
          },
          { id: "phase-2", title: "Unplanned", tasks: [] },
          {
            id: "phase-3",
            title: "Complete",
            tasks: [
              {
                id: "task-3",
                title: "Finished",
                role: "Designer",
                status: "DONE",
              },
            ],
          },
        ],
      },
      milestones: [
        { id: "m-1", title: "Design", deliveryStatus: "SENT_TO_CLIENT" },
        {
          id: "m-2",
          title: "Report",
          deliveryStatus: "APPROVED",
          canSendToClient: true,
        },
      ],
      staff: [
        {
          id: "staff-1",
          fullName: "Alex Morgan",
          position: "Designer",
          status: "ACTIVE",
          profileSpecialties: [],
          approvedAt: "2026-01-01T00:00:00Z",
          isTeamLead: true,
        },
      ],
    },
  ],
  activity: [
    {
      id: "event-1",
      type: "TASK_UPDATED",
      summary: "Updated the project task.",
      createdAt: "2026-11-20T10:00:00Z",
      actor: { fullName: "Alex Morgan" },
      projectName: "Brand launch",
    },
  ],
  kanbanColumns: [],
  kanbanAssignments: [],
}

test("overview shows authorized project progress and navigates to work", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await restoreSession(page, "STAFF", {
    account: { headOf: { id: "design", name: "Design" } },
  })
  await page.route("**/api/auth/settings", (route) =>
    route.request().method() === "PATCH"
      ? route.fulfill({ json: route.request().postDataJSON() })
      : route.fallback(),
  )
  await page.route("**/api/project-workspace/**", (route) =>
    route.fulfill({ json: fixture }),
  )
  await page.goto("/project-workspace/group%3Aworkspace-1")
  const main = page.getByRole("main")
  const hero = main.locator("header")
  await expect(
    hero.getByRole("heading", { name: "Brand launch", level: 1 }),
  ).toBeVisible()
  await expect(main).toHaveCSS("border-top-width", "0px")
  await expect(main).toHaveCSS("padding-left", "0px")
  await expect(
    hero.getByRole("link", { name: "View deliverables" }),
  ).toHaveAttribute("href", /\?tab=deliverables$/)
  const summary = page.getByRole("region", { name: "Project summary" })
  await expect(summary).toContainText("67%")
  await expect(summary).toContainText("2 of 3 tasks complete")
  await expect(summary).toContainText("1 / 3")
  await expect(summary).toContainText("1 / 2")
  await expect(
    page
      .getByRole("region", { name: "Project timeline" })
      .locator('[aria-current="step"]'),
  ).toContainText("Client review")
  const desktopHero = (await hero.boundingBox())!
  const desktopSummary = (await summary.boundingBox())!
  expect(desktopSummary.x).toBeGreaterThanOrEqual(
    desktopHero.x + desktopHero.width,
  )
  await expect(
    page.getByRole("region", { name: "Phase progress" }),
  ).toContainText("No tasks")
  await expect(
    page.getByRole("region", { name: "Upcoming tasks" }),
  ).toContainText("Prepare assets")
  await expect(
    page.getByRole("region", { name: "Project details" }),
  ).toContainText("A real project scope")
  await expect(
    page.getByRole("region", { name: "Recent activity" }),
  ).toContainText("Updated the project task.")
  const readyToSend = main.getByRole("link", {
    name: "1 deliverable ready to send",
  })
  const blue = await page.evaluate(() => {
    const sample = document.createElement("div")
    sample.style.backgroundColor = "var(--color-blue-100)"
    document.body.append(sample)
    const color = getComputedStyle(sample).backgroundColor
    sample.remove()
    return color
  })
  await expect(readyToSend).toHaveCSS("background-color", blue)
  await page.getByRole("button", { name: "Switch to dark mode" }).click()
  await expect(page.locator("body")).toHaveAttribute(
    "data-portal-appearance",
    "dark",
  )
  const chromeColor = await page
    .locator("[data-portal-topbar]")
    .evaluate((element) => getComputedStyle(element).backgroundColor)
  await expect(page.locator("#app-sidebar")).toHaveCSS(
    "background-color",
    chromeColor,
  )
  for (const panel of ["Project timeline", "Upcoming tasks"]) {
    await expect(main.getByRole("region", { name: panel })).toHaveCSS(
      "background-color",
      chromeColor,
    )
  }
  await expect(main.locator("[data-project-overview-hero]")).toHaveCSS(
    "background-color",
    "rgb(32, 42, 59)",
  )
  await page.getByRole("button", { name: "Switch to light mode" }).click()
  await page.screenshot({
    path: testInfo.outputPath("overview-desktop.png"),
    fullPage: true,
  })
  await page.setViewportSize({ width: 390, height: 844 })
  const mobileHero = (await hero.boundingBox())!
  const mobileSummary = (await summary.boundingBox())!
  expect(mobileSummary.y).toBeGreaterThanOrEqual(
    mobileHero.y + mobileHero.height,
  )
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true)
  await page.screenshot({
    path: testInfo.outputPath("overview-mobile.png"),
    fullPage: true,
  })
  await page.getByRole("link", { name: "View work" }).first().click()
  await expect(page).toHaveURL(/\?tab=work$/)
  await expect(page.getByRole("region", { name: "Project plan" })).toBeVisible()
  await page.setViewportSize({ width: 1280, height: 720 })
  await expect(
    page.getByRole("link", { name: "Work", exact: true }),
  ).toHaveAttribute("aria-current", "page")
})

test("empty optional sections remain honest", async ({ page }) => {
  await restoreSession(page, "STAFF", {
    account: { headOf: { id: "design", name: "Design" } },
  })
  await page.route("**/api/project-workspace/**", (route) =>
    route.fulfill({ json: { ...fixture, workstreams: [], activity: [] } }),
  )
  await page.goto("/project-workspace/group%3Aworkspace-1")
  await expect(
    page.getByText("No project phases have been planned yet."),
  ).toBeVisible()
  await expect(
    page.getByText("No upcoming incomplete tasks with due dates."),
  ).toBeVisible()
  await expect(page.getByText("No staff assigned yet.")).toBeVisible()
  await expect(page.getByText("No project activity yet.")).toBeVisible()
})

test("denied workspace data stays hidden and a failed request can retry", async ({
  page,
}) => {
  await restoreSession(page, "STAFF", {
    account: { headOf: { id: "design", name: "Design" } },
  })
  let denied = true
  await page.route("**/api/project-workspace/**", (route) =>
    route.fulfill(
      denied
        ? { status: 403, json: { error: "Workspace access denied" } }
        : { json: fixture },
    ),
  )
  await page.goto("/project-workspace/group%3Aworkspace-1")
  await expect(page.getByText("Workspace access denied")).toBeVisible()
  await expect(page.getByText("A real project scope")).toHaveCount(0)
  denied = false
  await page.getByRole("button", { name: "Try again" }).click()
  await expect(page.getByText("A real project scope")).toBeVisible()
})
