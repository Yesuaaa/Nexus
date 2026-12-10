import {
  chooseToolBooking,
  mockWorkflow,
  workflowFixture,
} from "./workflow-fixture"
import { test, type Page } from "@playwright/test"
import { restoreSession } from "../regression-support"
import { configureValidation, rejectInvalid } from "./validation"
configureValidation()
async function serviceEditor(page: Page, editing: boolean) {
  await restoreSession(page, "ADMIN")
  await page.goto("/services")
  if (editing) {
    await page
      .getByRole("button", {
        name: "More actions for Test Service",
        exact: true,
      })
      .click()
    await page.getByRole("menuitem", { name: "Edit", exact: true }).click()
  } else
    await page
      .getByRole("button", { name: "Create Service", exact: true })
      .click()
  const panel = page.getByRole("dialog")
  await panel.getByLabel("Service Name").fill("Consulting")
  await panel
    .getByLabel("Description", { exact: false })
    .first()
    .fill("Valid description")
  if (!editing) {
    await panel
      .getByRole("button", { name: "Select responsible departments" })
      .click()
    await page.getByRole("menuitemcheckbox", { name: "Engineering" }).click()
    await page.keyboard.press("Escape")
  }
  return panel
}

const createCases = [
  {
    id: "NEG-UI-P4-001",
    field: "Service Name",
    problem: "Empty",
    value: "",
    feedback: /at least 2 characters|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P4-002",
    field: "Service Name",
    problem: "Spaces only",
    value: "   ",
    feedback: /at least 2 characters|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P4-003",
    field: "Service Name",
    problem: "One character",
    value: "A",
    feedback: /at least 2 characters|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P4-004",
    field: "Service Name",
    problem: "Numbers",
    value: "123",
    feedback: /at least 2 characters|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P4-005",
    field: "Service Name",
    problem: "Markup punctuation",
    value: "<example>",
    feedback: /at least 2 characters|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P4-006",
    field: "Service Name",
    problem: "Emoji",
    value: "ðŸ™‚ðŸ™‚",
    feedback: /at least 2 characters|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P4-007",
    field: "Description",
    problem: "Empty",
    value: "",
    feedback: /enter a brief service description|please fill/i,
  },
  {
    id: "NEG-UI-P4-008",
    field: "Description",
    problem: "Spaces only",
    value: "   ",
    feedback: /enter a brief service description|please fill/i,
  },
  {
    id: "NEG-UI-P4-009",
    field: "Description",
    problem: "One character",
    value: "A",
    feedback: /enter a brief service description|please fill/i,
  },
] as const
for (const c of createCases) {
  test(`[${c.id}] Create service - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    const panel = await serviceEditor(page, false)
    const field = panel.getByLabel(c.field, { exact: false }).first()
    await rejectInvalid(
      page,
      field,
      panel.getByRole("button", { name: "Continue", exact: true }),
      c.value,
      c.feedback,
      /\/api\/services(?:\/service-1)?(?:\?|$)/,
    )
    await field.waitFor({ state: "visible" })
  })
}

const editCases = [
  {
    id: "NEG-UI-P4-010",
    field: "Service Name",
    problem: "Empty",
    value: "",
    feedback: /at least 2 characters|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P4-011",
    field: "Service Name",
    problem: "Spaces only",
    value: "   ",
    feedback: /at least 2 characters|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P4-012",
    field: "Service Name",
    problem: "One character",
    value: "A",
    feedback: /at least 2 characters|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P4-013",
    field: "Service Name",
    problem: "Numbers",
    value: "123",
    feedback: /at least 2 characters|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P4-014",
    field: "Service Name",
    problem: "Markup punctuation",
    value: "<example>",
    feedback: /at least 2 characters|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P4-015",
    field: "Service Name",
    problem: "Emoji",
    value: "ðŸ™‚ðŸ™‚",
    feedback: /at least 2 characters|letters and spaces only|please fill/i,
  },
  {
    id: "NEG-UI-P4-016",
    field: "Description",
    problem: "Empty",
    value: "",
    feedback: /enter a brief service description|please fill/i,
  },
  {
    id: "NEG-UI-P4-017",
    field: "Description",
    problem: "Spaces only",
    value: "   ",
    feedback: /enter a brief service description|please fill/i,
  },
  {
    id: "NEG-UI-P4-018",
    field: "Description",
    problem: "One character",
    value: "A",
    feedback: /enter a brief service description|please fill/i,
  },
] as const
for (const c of editCases) {
  test(`[${c.id}] Edit service - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    const panel = await serviceEditor(page, true)
    const field = panel.getByLabel(c.field, { exact: false }).first()
    await rejectInvalid(
      page,
      field,
      panel.getByRole("button", { name: "Next", exact: true }),
      c.value,
      c.feedback,
      /\/api\/services(?:\/service-1)?(?:\?|$)/,
    )
    await field.waitFor({ state: "visible" })
  })
}

const benefitCases = [
  {
    id: "NEG-UI-P4-019",
    field: "Benefit Title",
    problem: "Missing",
    value: "",
    feedback: /enter a (title|description) for key benefit|please fill/i,
  },
  {
    id: "NEG-UI-P4-020",
    field: "Benefit Title",
    problem: "Spaces only",
    value: "   ",
    feedback: /enter a (title|description) for key benefit|please fill/i,
  },
  {
    id: "NEG-UI-P4-021",
    field: "Benefit Title",
    problem: "Single character",
    value: "A",
    feedback: /enter a (title|description) for key benefit|please fill/i,
  },
  {
    id: "NEG-UI-P4-022",
    field: "Benefit Description",
    problem: "Missing",
    value: "",
    feedback: /enter a (title|description) for key benefit|please fill/i,
  },
  {
    id: "NEG-UI-P4-023",
    field: "Benefit Description",
    problem: "Spaces only",
    value: "   ",
    feedback: /enter a (title|description) for key benefit|please fill/i,
  },
  {
    id: "NEG-UI-P4-024",
    field: "Benefit Description",
    problem: "Single character",
    value: "A",
    feedback: /enter a (title|description) for key benefit|please fill/i,
  },
] as const
for (const c of benefitCases) {
  test(`[${c.id}] Service benefit editor - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    const panel = await serviceEditor(page, false)
    const next = panel.getByRole("button", { name: "Continue", exact: true })
    await next.click()
    await panel
      .getByRole("button", { name: "Add Benefit", exact: true })
      .click()
    await panel.getByLabel("Benefit Title").first().fill("Consultation")
    await panel
      .getByLabel("Benefit Description")
      .first()
      .fill("Introductory call")
    await rejectInvalid(
      page,
      panel.getByLabel(c.field).first(),
      next,
      c.value,
      c.feedback,
      /\/api\/services$/,
    )
  })
}

const requirementsCases = [
  {
    id: "NEG-UI-P4-025",
    field: "Project goals",
    problem: "Empty",
    value: "",
    feedback: /required|enter|describe|provide|at least/i,
  },
  {
    id: "NEG-UI-P4-026",
    field: "Project goals",
    problem: "Spaces only",
    value: "   ",
    feedback: /required|enter|describe|provide|at least/i,
  },
  {
    id: "NEG-UI-P4-027",
    field: "Project requirements",
    problem: "Empty",
    value: "",
    feedback: /required|enter|describe|provide|at least/i,
  },
  {
    id: "NEG-UI-P4-028",
    field: "Project requirements",
    problem: "Spaces only",
    value: "   ",
    feedback: /required|enter|describe|provide|at least/i,
  },
  {
    id: "NEG-UI-P4-029",
    field: "Expected timeline",
    problem: "Empty",
    value: "",
    feedback: /required|enter|describe|provide|at least/i,
  },
  {
    id: "NEG-UI-P4-030",
    field: "Expected timeline",
    problem: "Spaces only",
    value: "   ",
    feedback: /required|enter|describe|provide|at least/i,
  },
] as const
for (const c of requirementsCases) {
  test(`[${c.id}] Client booking requirements - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    await restoreSession(page, "USER")
    await page.goto("/services")
    await page.getByRole("button", { name: "Explore Test Service" }).click()
    await page.getByRole("button", { name: "Continue to requirements" }).click()
    for (const field of [
      "Project goals",
      "Project requirements",
      "Expected timeline",
    ])
      await page
        .getByRole("textbox", { name: field, exact: true })
        .fill("Provide a design plan within six weeks.")
    await rejectInvalid(
      page,
      page.getByRole("textbox", { name: c.field, exact: true }),
      page.getByRole("button", { name: "Submit service request for review" }),
      c.value,
      c.feedback,
      /\/api\/client\/service-requests$/,
    )
  })
}

async function workflowTool(
  page: Page,
  tool: "Request information" | "Create quotation",
) {
  const model = workflowFixture()
  model.state =
    tool === "Request information" ? "CONSULTATION" : "QUOTATION_PENDING"
  model.permissions.manage = true
  model.permissions.isClient = false
  model.quotations = []
  model.events = []
  await mockWorkflow(page, model, true)
  await page.goto("/messages?request=request-1")
  await page.getByRole("button", { name: "Open request actions" }).click()
  await page.getByRole("menuitem", { name: tool, exact: true }).click()
  await chooseToolBooking(page)
  return page.getByRole("region", {
    name: tool === "Create quotation" ? "Prepare quotation" : tool,
    exact: true,
  })
}
const informationCases = [
  {
    id: "NEG-UI-P4-031",
    field: "Requirement title",
    problem: "Empty",
    value: "",
    feedback: /complete this field|please fill|required|enter (a|the)/i,
  },
  {
    id: "NEG-UI-P4-032",
    field: "Requirement title",
    problem: "Spaces only",
    value: "   ",
    feedback: /complete this field|please fill|required|enter (a|the)/i,
  },
  {
    id: "NEG-UI-P4-033",
    field: "Request detail information (required)",
    problem: "Empty",
    value: "",
    feedback: /complete this field|please fill|required|enter (a|the)/i,
  },
  {
    id: "NEG-UI-P4-034",
    field: "Request detail information (required)",
    problem: "Spaces only",
    value: "   ",
    feedback: /complete this field|please fill|required|enter (a|the)/i,
  },
] as const
for (const c of informationCases) {
  test(`[${c.id}] Request information - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    const panel = await workflowTool(page, "Request information")
    await panel.getByLabel("Requirement title").fill("Project brief")
    await panel
      .getByLabel("Request detail information (required)")
      .fill("Please provide the project brief.")
    await rejectInvalid(
      page,
      panel.getByLabel(c.field),
      panel.getByRole("button", { name: "Send request" }),
      c.value,
      c.feedback,
      /\/api\/request-workflows\/request-1\/actions$/,
    )
  })
}

const quotationCases = [
  {
    id: "NEG-UI-P4-035",
    field: "Deliverables (one per line)",
    problem: "Missing deliverables",
    value: "",
    feedback: /complete this field|please fill|required/i,
  },
  {
    id: "NEG-UI-P4-036",
    field: "Deliverables (one per line)",
    problem: "Spaces only",
    value: "   ",
    feedback: /complete this field|please fill|required/i,
  },
  {
    id: "NEG-UI-P4-037",
    field: "Item 1",
    problem: "Missing item description",
    value: "",
    feedback: /complete this field|please fill|required/i,
  },
  {
    id: "NEG-UI-P4-038",
    field: "Quantity",
    problem: "Zero quantity",
    value: "0",
    feedback: /quantity|value of 1|positive|at least|greater than/i,
  },
  {
    id: "NEG-UI-P4-039",
    field: "Quantity",
    problem: "Negative quantity",
    value: "-1",
    feedback: /quantity|value of 1|positive|at least|greater than/i,
  },
] as const
for (const c of quotationCases) {
  test(`[${c.id}] Prepare quotation - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    const panel = await workflowTool(page, "Create quotation")
    const next = panel.getByRole("button", { name: "Next", exact: true })
    if (c.field !== "Deliverables (one per line)") {
      await panel
        .getByLabel("Deliverables (one per line)")
        .fill("Production deployment")
      await next.click()
      await panel.getByLabel("Item 1", { exact: true }).fill("Consultation")
      await panel.getByLabel("Unit price", { exact: true }).fill("120")
    }
    await rejectInvalid(
      page,
      panel.getByLabel(c.field, { exact: true }),
      next,
      c.value,
      c.feedback,
      /\/api\/request-workflows\/request-1\/actions$/,
    )
  })
}
