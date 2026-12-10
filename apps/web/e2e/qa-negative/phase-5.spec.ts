import { test, type Page } from "@playwright/test"
import { restoreSession } from "../regression-support"
import { configureValidation, rejectInvalid } from "./validation"
configureValidation()
async function openProject(page: Page) {
  await restoreSession(page, "USER")
  await page.route("**/api/projects/qa-project", (r) =>
    r.fulfill({
      json: {
        id: "qa-project",
        name: "Example project",
        description: "Example brief",
        status: "IN_PROGRESS",
        startDate: "2026-03-01T00:00:00Z",
        createdAt: "2026-03-01T00:00:00Z",
        request: {
          id: "request-a",
          referenceNumber: "REF-A",
          service: { name: "Design" },
        },
        workspaceManaged: false,
        canManage: false,
        canReviewChanges: false,
        progress: { completed: 0, total: 1 },
        milestones: [],
        changeRequests: [],
        notes: [],
        deliverables: [],
      },
    }),
  )
  await page.goto("/projects/qa-project")
}

const briefCases = [
  {
    id: "NEG-UI-P5-001",
    field: "Project name",
    problem: "Missing",
    value: "",
    feedback: /please fill|between 2/i,
  },
  {
    id: "NEG-UI-P5-002",
    field: "Project name",
    problem: "Spaces only",
    value: "   ",
    feedback: /between 2/i,
  },
  {
    id: "NEG-UI-P5-003",
    field: "Project name",
    problem: "One character",
    value: "A",
    feedback: /between 2/i,
  },
] as const
for (const c of briefCases) {
  test(`[${c.id}] Edit project brief - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    await openProject(page)
    await page.getByRole("button", { name: "Edit brief" }).click()
    const panel = page.getByRole("dialog")
    await rejectInvalid(
      page,
      panel.getByLabel(c.field),
      panel.getByRole("button", { name: "Save brief" }),
      c.value,
      c.feedback,
      /\/api\/projects\/qa-project\/brief$/,
    )
  })
}

const changeCases = [
  {
    id: "NEG-UI-P5-004",
    field: "Request details",
    problem: "Empty",
    value: "",
    feedback:
      /at least 10|10 characters minimum|please (fill|lengthen)|enter.*reason/i,
  },
  {
    id: "NEG-UI-P5-005",
    field: "Request details",
    problem: "Spaces only",
    value: "           ",
    feedback:
      /at least 10|10 characters minimum|please (fill|lengthen)|enter.*reason/i,
  },
  {
    id: "NEG-UI-P5-006",
    field: "Request details",
    problem: "Nine characters",
    value: "123456789",
    feedback:
      /at least 10|10 characters minimum|please (fill|lengthen)|enter.*reason/i,
  },
  {
    id: "NEG-UI-P5-007",
    field: "Request details",
    problem: "Single emoji",
    value: "🙂",
    feedback:
      /at least 10|10 characters minimum|please (fill|lengthen)|enter.*reason/i,
  },
] as const
for (const c of changeCases) {
  test(`[${c.id}] Project change request - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    await openProject(page)
    await page.getByRole("button", { name: "New project request" }).click()
    const panel = page.getByRole("dialog")

    await rejectInvalid(
      page,
      panel.getByRole("textbox"),
      panel.getByRole("button", { name: "Send change request" }),
      c.value,
      c.feedback,
      /\/api\/projects\/qa-project\/change-requests$/,
    )
  })
}

const cancellationCases = [
  {
    id: "NEG-UI-P5-008",
    field: "Request details",
    problem: "Empty",
    value: "",
    feedback:
      /at least 10|10 characters minimum|please (fill|lengthen)|enter.*reason/i,
  },
  {
    id: "NEG-UI-P5-009",
    field: "Request details",
    problem: "Spaces only",
    value: "           ",
    feedback:
      /at least 10|10 characters minimum|please (fill|lengthen)|enter.*reason/i,
  },
  {
    id: "NEG-UI-P5-010",
    field: "Request details",
    problem: "Nine characters",
    value: "123456789",
    feedback:
      /at least 10|10 characters minimum|please (fill|lengthen)|enter.*reason/i,
  },
  {
    id: "NEG-UI-P5-011",
    field: "Request details",
    problem: "Single emoji",
    value: "🙂",
    feedback:
      /at least 10|10 characters minimum|please (fill|lengthen)|enter.*reason/i,
  },
] as const
for (const c of cancellationCases) {
  test(`[${c.id}] Project cancellation request - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    await openProject(page)
    await page.getByRole("button", { name: "New project request" }).click()
    const panel = page.getByRole("dialog")
    await panel.getByRole("combobox", { name: "Project request type" }).click()
    await page
      .getByRole("option", { name: "Request cancellation", exact: true })
      .click()
    await rejectInvalid(
      page,
      panel.getByRole("textbox"),
      panel.getByRole("button", { name: "Send cancellation request" }),
      c.value,
      c.feedback,
      /\/api\/projects\/qa-project\/cancellation-requests$/,
    )
  })
}

async function openCapacity(page: Page) {
  const department = { id: "planning", name: "Planning" }
  await restoreSession(page, "STAFF", { account: { headOf: department } })
  await page.route("**/api/workload?**", (r) =>
    r.fulfill({
      json: {
        department,
        week: new URL(r.request().url()).searchParams.get("week"),
        staff: [
          {
            id: "alice",
            fullName: "Alice",
            position: "Planner",
            status: "ACTIVE",
            profileSpecialties: [],
            team: null,
            capacity: { scheduledHours: 40, timeOffHours: 0 },
            assignments: [],
          },
        ],
        projects: [],
      },
    }),
  )
  await page.goto("/staff-workload")
  await page.getByRole("button", { name: "More actions for Alice" }).click()
  await page.getByRole("menuitem", { name: "Edit capacity" }).click()
  return page.getByRole("dialog")
}
const capacityCases = [
  {
    id: "NEG-UI-P5-012",
    field: "Scheduled hours",
    problem: "Missing",
    value: "",
    feedback:
      /required|between|enter a value|cannot exceed|at least|greater than|less than/i,
  },
  {
    id: "NEG-UI-P5-013",
    field: "Scheduled hours",
    problem: "Negative hours",
    value: "-1",
    feedback:
      /required|between|enter a value|cannot exceed|at least|greater than|less than/i,
  },
  {
    id: "NEG-UI-P5-014",
    field: "Scheduled hours",
    problem: "Over 168 hours",
    value: "169",
    feedback:
      /required|between|enter a value|cannot exceed|at least|greater than|less than/i,
  },
  {
    id: "NEG-UI-P5-015",
    field: "Time off / holiday hours",
    problem: "Negative time off",
    value: "-1",
    feedback: /cannot exceed|enter a value|at least|greater than|between/i,
  },
  {
    id: "NEG-UI-P5-016",
    field: "Time off / holiday hours",
    problem: "Above scheduled hours",
    value: "41",
    feedback: /cannot exceed|enter a value|at least|greater than|between/i,
  },
] as const
for (const c of capacityCases) {
  test(`[${c.id}] Workload capacity - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    const panel = await openCapacity(page)
    await rejectInvalid(
      page,
      panel.getByLabel(c.field, { exact: true }),
      panel.getByRole("button", { name: "Save capacity" }),
      c.value,
      c.feedback,
      /\/api\/workload\/capacity$/,
    )
  })
}
