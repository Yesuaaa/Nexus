import { test, type Page } from "@playwright/test"
import { restoreSession } from "../regression-support"
import { configureValidation, rejectInvalid } from "./validation"
configureValidation()
async function department(page: Page, edit: boolean) {
  await restoreSession(page, "ADMIN")
  await page.goto("/departments")
  if (edit) {
    await page.getByRole("button", { name: "Actions for Engineering" }).click()
    await page.getByRole("menuitem", { name: /Edit/ }).click()
  } else
    await page
      .getByRole("button", { name: "Create Department", exact: true })
      .click()
  const panel = page.getByRole("dialog")
  await panel.getByLabel("Department Name").fill("Quality Engineering")
  return panel
}

const createCases = [
  {
    id: "NEG-UI-P6-001",
    field: "Department Name",
    problem: "Empty",
    value: "",
    feedback:
      /enter a department name|between 2 and 80|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P6-002",
    field: "Department Name",
    problem: "Spaces only",
    value: "   ",
    feedback:
      /enter a department name|between 2 and 80|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P6-003",
    field: "Department Name",
    problem: "One character",
    value: "A",
    feedback:
      /enter a department name|between 2 and 80|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P6-004",
    field: "Department Name",
    problem: "81 characters",
    value: "x".repeat(81),
    feedback:
      /enter a department name|between 2 and 80|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P6-005",
    field: "Department Name",
    problem: "Number",
    value: "12",
    feedback:
      /enter a department name|between 2 and 80|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P6-006",
    field: "Department Name",
    problem: "Tag punctuation",
    value: "<example>",
    feedback:
      /enter a department name|between 2 and 80|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P6-007",
    field: "Department Name",
    problem: "Emoji",
    value: "🙂",
    feedback:
      /enter a department name|between 2 and 80|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P6-008",
    field: "Department Code",
    problem: "One character",
    value: "A",
    feedback: /between 2 and 20|letters only/i,
  },
  {
    id: "NEG-UI-P6-009",
    field: "Department Code",
    problem: "21 characters",
    value: "x".repeat(21),
    feedback: /between 2 and 20|letters only/i,
  },
  {
    id: "NEG-UI-P6-010",
    field: "Department Code",
    problem: "Digits",
    value: "12",
    feedback: /between 2 and 20|letters only/i,
  },
  {
    id: "NEG-UI-P6-011",
    field: "Department Code",
    problem: "Symbols",
    value: "A!",
    feedback: /between 2 and 20|letters only/i,
  },
  {
    id: "NEG-UI-P6-012",
    field: "Description",
    problem: "Digits",
    value: "123",
    feedback: /cannot contain numbers or symbols|500 characters/i,
  },
  {
    id: "NEG-UI-P6-013",
    field: "Description",
    problem: "Tag punctuation",
    value: "<example>",
    feedback: /cannot contain numbers or symbols|500 characters/i,
  },
  {
    id: "NEG-UI-P6-014",
    field: "Description",
    problem: "Emoji",
    value: "🙂",
    feedback: /cannot contain numbers or symbols|500 characters/i,
  },
  {
    id: "NEG-UI-P6-015",
    field: "Description",
    problem: "501 characters",
    value: "x".repeat(501),
    feedback: /cannot contain numbers or symbols|500 characters/i,
  },
] as const
for (const c of createCases) {
  test(`[${c.id}] Create department - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    const panel = await department(page, false)
    await rejectInvalid(
      page,
      panel.getByLabel(c.field),
      panel.getByRole("button", { name: "Create Department", exact: true }),
      c.value,
      c.feedback,
      /\/api\/departments(?:\/dept-1)?(?:\?|$)/,
    )
  })
}

const editCases = [
  {
    id: "NEG-UI-P6-016",
    field: "Department Name",
    problem: "Empty",
    value: "",
    feedback:
      /enter a department name|between 2 and 80|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P6-017",
    field: "Department Name",
    problem: "Spaces only",
    value: "   ",
    feedback:
      /enter a department name|between 2 and 80|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P6-018",
    field: "Department Name",
    problem: "One character",
    value: "A",
    feedback:
      /enter a department name|between 2 and 80|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P6-019",
    field: "Department Name",
    problem: "81 characters",
    value: "x".repeat(81),
    feedback:
      /enter a department name|between 2 and 80|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P6-020",
    field: "Department Name",
    problem: "Number",
    value: "12",
    feedback:
      /enter a department name|between 2 and 80|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P6-021",
    field: "Department Name",
    problem: "Tag punctuation",
    value: "<example>",
    feedback:
      /enter a department name|between 2 and 80|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P6-022",
    field: "Department Name",
    problem: "Emoji",
    value: "🙂",
    feedback:
      /enter a department name|between 2 and 80|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P6-023",
    field: "Department Code",
    problem: "One character",
    value: "A",
    feedback: /between 2 and 20|letters only/i,
  },
  {
    id: "NEG-UI-P6-024",
    field: "Department Code",
    problem: "21 characters",
    value: "x".repeat(21),
    feedback: /between 2 and 20|letters only/i,
  },
  {
    id: "NEG-UI-P6-025",
    field: "Department Code",
    problem: "Digits",
    value: "12",
    feedback: /between 2 and 20|letters only/i,
  },
  {
    id: "NEG-UI-P6-026",
    field: "Department Code",
    problem: "Symbols",
    value: "A!",
    feedback: /between 2 and 20|letters only/i,
  },
  {
    id: "NEG-UI-P6-027",
    field: "Description",
    problem: "Digits",
    value: "123",
    feedback: /cannot contain numbers or symbols|500 characters/i,
  },
  {
    id: "NEG-UI-P6-028",
    field: "Description",
    problem: "Tag punctuation",
    value: "<example>",
    feedback: /cannot contain numbers or symbols|500 characters/i,
  },
  {
    id: "NEG-UI-P6-029",
    field: "Description",
    problem: "Emoji",
    value: "🙂",
    feedback: /cannot contain numbers or symbols|500 characters/i,
  },
  {
    id: "NEG-UI-P6-030",
    field: "Description",
    problem: "501 characters",
    value: "x".repeat(501),
    feedback: /cannot contain numbers or symbols|500 characters/i,
  },
] as const
for (const c of editCases) {
  test(`[${c.id}] Edit department - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    const panel = await department(page, true)
    await rejectInvalid(
      page,
      panel.getByLabel(c.field),
      panel.getByRole("button", {
        name: /Save Changes|Update Department/i,
        exact: true,
      }),
      c.value,
      c.feedback,
      /\/api\/departments(?:\/dept-1)?(?:\?|$)/,
    )
  })
}

async function openEmployee(page: Page) {
  await restoreSession(page, "ADMIN")
  await page.goto("/employees")
  await page
    .getByRole("button", { name: "Create Employee", exact: true })
    .click()
  const panel = page.getByRole("dialog")
  for (const [id, value] of Object.entries({
    "employee-id": "0042",
    "employee-full-name": "Jordan Reyes",
    "employee-email": "jordan@example.com",
    "employee-contact-number": "09123456789",
    "employee-position": "Designer",
    "employee-start-date": "2030-01-15",
    "employee-password": "ValidPassword1!",
    "employee-password-confirmation": "ValidPassword1!",
  }))
    await panel.locator("#" + id).fill(value)
  for (const [name, value] of [
    ["Employment type", "Full Time"],
    ["Department", "Engineering"],
    ["Team", "No Team"],
  ]) {
    await panel.getByRole("combobox", { name, exact: true }).click()
    await page.getByRole("option", { name: value, exact: true }).click()
  }
  return panel
}
const employeeCases = [
  {
    id: "NEG-UI-P6-031",
    field: "employee-full-name",
    problem: "Missing value",
    value: "",
    feedback:
      /required|please fill|at least|digits|characters|letter|valid email|enter a valid|do not match|must match|please (enter|select)|only/i,
  },
  {
    id: "NEG-UI-P6-032",
    field: "employee-email",
    problem: "Missing value",
    value: "",
    feedback:
      /required|please fill|at least|digits|characters|letter|valid email|enter a valid|do not match|must match|please (enter|select)|only/i,
  },
  {
    id: "NEG-UI-P6-033",
    field: "employee-position",
    problem: "Missing value",
    value: "",
    feedback:
      /required|please fill|at least|digits|characters|letter|valid email|enter a valid|do not match|must match|please (enter|select)|only/i,
  },
  {
    id: "NEG-UI-P6-034",
    field: "employee-start-date",
    problem: "Missing value",
    value: "",
    feedback:
      /required|please fill|at least|digits|characters|letter|valid email|enter a valid|do not match|must match|please (enter|select)|only/i,
  },
  {
    id: "NEG-UI-P6-035",
    field: "employee-password",
    problem: "Missing value",
    value: "",
    feedback:
      /required|please fill|at least|digits|characters|letter|valid email|enter a valid|do not match|must match|please (enter|select)|only/i,
  },
  {
    id: "NEG-UI-P6-036",
    field: "employee-password-confirmation",
    problem: "Missing value",
    value: "",
    feedback:
      /required|please fill|at least|digits|characters|letter|valid email|enter a valid|do not match|must match|please (enter|select)|only/i,
  },
  {
    id: "NEG-UI-P6-037",
    field: "employee-full-name",
    problem: "Symbols",
    value: "<name>",
    feedback:
      /required|please fill|at least|digits|characters|letter|valid email|enter a valid|do not match|must match|please (enter|select)|only/i,
  },
  {
    id: "NEG-UI-P6-038",
    field: "employee-full-name",
    problem: "Emoji",
    value: "🙂",
    feedback:
      /required|please fill|at least|digits|characters|letter|valid email|enter a valid|do not match|must match|please (enter|select)|only/i,
  },
  {
    id: "NEG-UI-P6-039",
    field: "employee-email",
    problem: "Malformed email",
    value: "bad@",
    feedback:
      /required|please fill|at least|digits|characters|letter|valid email|enter a valid|do not match|must match|please (enter|select)|only/i,
  },
  {
    id: "NEG-UI-P6-040",
    field: "employee-position",
    problem: "Symbols only",
    value: "!!!",
    feedback:
      /required|please fill|at least|digits|characters|letter|valid email|enter a valid|do not match|must match|please (enter|select)|only/i,
  },
  {
    id: "NEG-UI-P6-041",
    field: "employee-contact-number",
    problem: "Wrong prefix",
    value: "07123456789",
    feedback:
      /required|please fill|at least|digits|characters|letter|valid email|enter a valid|do not match|must match|please (enter|select)|only/i,
  },
  {
    id: "NEG-UI-P6-042",
    field: "employee-contact-number",
    problem: "Letters",
    value: "09abc456789",
    feedback:
      /required|please fill|at least|digits|characters|letter|valid email|enter a valid|do not match|must match|please (enter|select)|only/i,
  },
  {
    id: "NEG-UI-P6-043",
    field: "employee-password-confirmation",
    problem: "Mismatched password",
    value: "WrongPassword123!",
    feedback:
      /required|please fill|at least|digits|characters|letter|valid email|enter a valid|do not match|must match|please (enter|select)|only/i,
  },
] as const
for (const c of employeeCases) {
  test(`[${c.id}] Employee directory creation - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    const panel = await openEmployee(page)
    await rejectInvalid(
      page,
      panel.locator("#" + c.field),
      panel.getByRole("button", { name: "Add Employee", exact: true }),
      c.value,
      c.feedback,
      /\/api\/employees$/,
    )
  })
}

const clientCases = [
  {
    id: "NEG-UI-P6-044",
    field: "Full Name",
    problem: "Spaces only",
    value: "   ",
    feedback:
      /required|please fill|at least|digits|characters|letter|valid email|enter a valid|do not match|must match|please (enter|select)|only/i,
  },
  {
    id: "NEG-UI-P6-045",
    field: "Email Address",
    problem: "Spaces only",
    value: "   ",
    feedback:
      /required|please fill|at least|digits|characters|letter|valid email|enter a valid|do not match|must match|please (enter|select)|only/i,
  },
  {
    id: "NEG-UI-P6-046",
    field: "Initial Password",
    problem: "Spaces only",
    value: "   ",
    feedback:
      /required|please fill|at least|digits|characters|letter|valid email|enter a valid|do not match|must match|please (enter|select)|only/i,
  },
  {
    id: "NEG-UI-P6-047",
    field: "Full Name",
    problem: "Single character",
    value: "X",
    feedback:
      /required|please fill|at least|digits|characters|letter|valid email|enter a valid|do not match|must match|please (enter|select)|only/i,
  },
  {
    id: "NEG-UI-P6-048",
    field: "Email Address",
    problem: "Malformed address",
    value: "bad@",
    feedback:
      /required|please fill|at least|digits|characters|letter|valid email|enter a valid|do not match|must match|please (enter|select)|only/i,
  },
  {
    id: "NEG-UI-P6-049",
    field: "Contact Number",
    problem: "Ten digits",
    value: "0912345678",
    feedback:
      /required|please fill|at least|digits|characters|letter|valid email|enter a valid|do not match|must match|please (enter|select)|only/i,
  },
  {
    id: "NEG-UI-P6-050",
    field: "Contact Number",
    problem: "Letter in phone",
    value: "0912345678x",
    feedback:
      /required|please fill|at least|digits|characters|letter|valid email|enter a valid|do not match|must match|please (enter|select)|only/i,
  },
  {
    id: "NEG-UI-P6-051",
    field: "Initial Password",
    problem: "Short password",
    value: "Test1!",
    feedback:
      /required|please fill|at least|digits|characters|letter|valid email|enter a valid|do not match|must match|please (enter|select)|only/i,
  },
] as const
for (const c of clientCases) {
  test(`[${c.id}] Client directory creation - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    await restoreSession(page, "ADMIN")
    await page.goto("/clients")
    await page
      .getByRole("button", { name: "Create Client", exact: true })
      .first()
      .click()
    const panel = page.getByRole("dialog")
    for (const [name, value] of [
      ["Full Name", "Taylor Client"],
      ["Email Address", "client@example.com"],
      ["Contact Number", "09123456789"],
      ["Initial Password", "Clientpass123!"],
    ])
      await panel.getByLabel(name).fill(value)
    await rejectInvalid(
      page,
      panel.getByLabel(c.field),
      panel.getByRole("button", { name: "Create Client", exact: true }),
      c.value,
      c.feedback,
      /\/api\/clients$/,
    )
  })
}
