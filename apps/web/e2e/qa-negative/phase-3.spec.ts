import { test, type Page } from "@playwright/test"
import { restoreSession } from "../regression-support"
import { configureValidation, rejectInvalid } from "./validation"
configureValidation()
async function openPayroll(page: Page, button: string) {
  await restoreSession(page, "ADMIN")
  await page.route("**/api/payroll/**", (r) =>
    r.fulfill({ json: { rows: [], total: 0, page: 1, pageSize: 10 } }),
  )
  await page.goto("/module/payroll/runs")
  await page.getByRole("button", { name: button, exact: true }).first().click()
}
async function openLeave(page: Page) {
  await restoreSession(page, "STAFF")
  await page.route("**/api/leave/requests**", (r) =>
    r.fulfill({
      json: {
        requests: [],
        capabilities: { submit: true },
        total: 0,
        page: 1,
        pageSize: 20,
      },
    }),
  )
  await page.route("**/api/leave/preview", (r) =>
    r.fulfill({
      json: {
        days: [
          {
            workDate: "2026-12-08",
            timeZone: "Asia/Manila",
            policyName: "Weekdays",
            baseRequiredMinutes: 480,
            leaveMinutes: 480,
          },
        ],
        totalMinutes: 480,
      },
    }),
  )
  await page.goto("/attendance/requests/leave")
  await page.getByRole("button", { name: "Request leave", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Leave start date").fill("2026-12-08")
  await dialog.getByLabel("Leave end date").fill("2026-12-08")
  await dialog.getByLabel("Private reason").fill("Annual leave request")
  await dialog.getByRole("button", { name: "Submit request" }).waitFor()
  await dialog.getByText(/working day.*hours covered/).waitFor()
  return dialog
}

const periodCases = [
  {
    id: "NEG-UI-P3-001",
    field: "Payroll calendar year",
    problem: "Missing",
    value: "",
    feedback:
      /year from 1900|please fill|must be|valid value|at least|greater than|less than/i,
  },
  {
    id: "NEG-UI-P3-002",
    field: "Payroll calendar year",
    problem: "Year below 1900",
    value: "1899",
    feedback:
      /year from 1900|please fill|must be|valid value|at least|greater than|less than/i,
  },
  {
    id: "NEG-UI-P3-003",
    field: "Payroll calendar year",
    problem: "Year above 9999",
    value: "10000",
    feedback:
      /year from 1900|please fill|must be|valid value|at least|greater than|less than/i,
  },
  {
    id: "NEG-UI-P3-004",
    field: "Payroll calendar year",
    problem: "Fractional year",
    value: "2026.5",
    feedback:
      /year from 1900|please fill|must be|valid value|at least|greater than|less than/i,
  },
  {
    id: "NEG-UI-P3-005",
    field: "Payroll calendar year",
    problem: "Negative year",
    value: "-1",
    feedback:
      /year from 1900|please fill|must be|valid value|at least|greater than|less than/i,
  },
] as const
for (const c of periodCases) {
  test(`[${c.id}] Generate periods - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    await openPayroll(page, "Generate periods")
    const panel = page.getByRole("dialog")
    await rejectInvalid(
      page,
      panel.getByLabel(c.field),
      panel.getByRole("button", { name: "Generate periods", exact: true }),
      c.value,
      c.feedback,
      /\/api\/payroll\/(?:periods|runs)(?:\?|$)/,
    )
  })
}

const draftCases = [
  {
    id: "NEG-UI-P3-006",
    field: "Payroll period year",
    problem: "Missing",
    value: "",
    feedback:
      /year from 1900|please fill|must be|valid value|at least|greater than|less than/i,
  },
  {
    id: "NEG-UI-P3-007",
    field: "Payroll period year",
    problem: "Year below 1900",
    value: "1899",
    feedback:
      /year from 1900|please fill|must be|valid value|at least|greater than|less than/i,
  },
  {
    id: "NEG-UI-P3-008",
    field: "Payroll period year",
    problem: "Year above 9999",
    value: "10000",
    feedback:
      /year from 1900|please fill|must be|valid value|at least|greater than|less than/i,
  },
  {
    id: "NEG-UI-P3-009",
    field: "Payroll period year",
    problem: "Fractional year",
    value: "2026.5",
    feedback:
      /year from 1900|please fill|must be|valid value|at least|greater than|less than/i,
  },
  {
    id: "NEG-UI-P3-010",
    field: "Payroll period year",
    problem: "Negative year",
    value: "-1",
    feedback:
      /year from 1900|please fill|must be|valid value|at least|greater than|less than/i,
  },
] as const
for (const c of draftCases) {
  test(`[${c.id}] Create draft run - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    await openPayroll(page, "Create draft run")
    const panel = page.getByRole("dialog")
    await rejectInvalid(
      page,
      panel.getByLabel(c.field),
      panel.getByRole("button", { name: "Create draft", exact: true }),
      c.value,
      c.feedback,
      /\/api\/payroll\/(?:periods|runs)(?:\?|$)/,
    )
  })
}

const leaveCases = [
  {
    id: "NEG-UI-P3-011",
    field: "Leave start date",
    problem: "Missing start date",
    value: "",
    feedback: /start date|please fill/i,
  },
  {
    id: "NEG-UI-P3-012",
    field: "Leave end date",
    problem: "Missing end date",
    value: "",
    feedback: /end date|please fill/i,
  },
  {
    id: "NEG-UI-P3-013",
    field: "Leave end date",
    problem: "Reversed date range",
    value: "2026-12-07",
    feedback: /before|after|range|on or/i,
  },
  {
    id: "NEG-UI-P3-014",
    field: "Private reason",
    problem: "Missing reason",
    value: "",
    feedback:
      /please fill|lengthen|at least|reason is required|enter a reason/i,
  },
  {
    id: "NEG-UI-P3-015",
    field: "Private reason",
    problem: "Spaces only",
    value: "     ",
    feedback:
      /please fill|lengthen|at least|reason is required|enter a reason/i,
  },
  {
    id: "NEG-UI-P3-016",
    field: "Private reason",
    problem: "Four-character reason",
    value: "four",
    feedback:
      /please fill|lengthen|at least|reason is required|enter a reason/i,
  },
  {
    id: "NEG-UI-P3-017",
    field: "Private reason",
    problem: "Single emoji",
    value: "🙂",
    feedback:
      /please fill|lengthen|at least|reason is required|enter a reason/i,
  },
] as const
for (const c of leaveCases) {
  test(`[${c.id}] Request leave - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    const panel = await openLeave(page)
    await rejectInvalid(
      page,
      panel.getByLabel(c.field),
      panel.getByRole("button", { name: "Submit request" }),
      c.value,
      c.feedback,
      /\/api\/leave\/requests(?:\?|$)/,
    )
  })
}

async function correction(page: Page) {
  await restoreSession(page, "STAFF")
  await page.route("**/api/attendance/adjustments?**", (r) =>
    r.fulfill({
      json: {
        adjustments: [],
        capabilities: { requestCorrection: true },
        total: 0,
        page: 1,
        pageSize: 10,
      },
    }),
  )
  await page.goto("/attendance/adjustments")
  await page
    .getByRole("button", { name: "Request correction", exact: true })
    .click()
  const panel = page.getByRole("dialog")
  await panel
    .getByLabel("Actual clock-in", { exact: true })
    .fill("2026-11-10T09:00")
  await panel
    .getByLabel("Actual clock-out", { exact: true })
    .fill("2026-11-10T10:00")
  await panel.getByLabel("Reason", { exact: true }).fill("Forgot to clock out")
  return panel
}
const correctionCases = [
  {
    id: "NEG-UI-P3-018",
    field: "Actual clock-in",
    problem: "Missing clock-in",
    value: "",
    feedback: /required|please fill|valid date|enter/i,
  },
  {
    id: "NEG-UI-P3-019",
    field: "Actual clock-out",
    problem: "Missing clock-out",
    value: "",
    feedback: /required|please fill|valid date|enter/i,
  },
  {
    id: "NEG-UI-P3-020",
    field: "Actual clock-out",
    problem: "Same instant as start",
    value: "2026-11-10T09:00",
    feedback: /clock-out must be after/i,
  },
  {
    id: "NEG-UI-P3-021",
    field: "Actual clock-out",
    problem: "Before clock-in",
    value: "2026-11-10T08:59",
    feedback: /clock-out must be after/i,
  },
  {
    id: "NEG-UI-P3-022",
    field: "Reason",
    problem: "Missing",
    value: "",
    feedback: /required|please fill|lengthen|at least/i,
  },
  {
    id: "NEG-UI-P3-023",
    field: "Reason",
    problem: "Spaces only",
    value: "     ",
    feedback: /required|please fill|lengthen|at least/i,
  },
  {
    id: "NEG-UI-P3-024",
    field: "Reason",
    problem: "Four characters",
    value: "four",
    feedback: /required|please fill|lengthen|at least/i,
  },
] as const
for (const c of correctionCases) {
  test(`[${c.id}] Attendance correction - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    const panel = await correction(page)
    await rejectInvalid(
      page,
      panel.getByLabel(c.field, { exact: true }),
      panel.getByRole("button", { name: "Submit request" }),
      c.value,
      c.feedback,
      /\/api\/attendance\/adjustments$/,
    )
  })
}
