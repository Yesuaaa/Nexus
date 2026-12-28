import { expect, test, type Page } from "@playwright/test"
import { restoreSession, accountFor } from "../regression-support"
import { configureValidation, rejectInvalid } from "./validation"
configureValidation()
async function profile(page: Page) {
  await restoreSession(page, "ADMIN")
  await page.route("**/api/auth/profile", (r) =>
    r.fulfill({
      json: {
        user: accountFor("ADMIN", { fullName: "" }),
        employee: null,
        specialist: null,
      },
    }),
  )
  await page.goto("/profile")
}

const contactCases = [
  {
    id: "NEG-UI-P8-001",
    field: "Full name",
    problem: "Missing",
    value: "",
    feedback: /please fill|at least 2|no more than 100|letters, spaces/i,
  },
  {
    id: "NEG-UI-P8-002",
    field: "Full name",
    problem: "Spaces only",
    value: "   ",
    feedback: /please fill|at least 2|no more than 100|letters, spaces/i,
  },
  {
    id: "NEG-UI-P8-003",
    field: "Full name",
    problem: "One character",
    value: "A",
    feedback: /please fill|at least 2|no more than 100|letters, spaces/i,
  },
  {
    id: "NEG-UI-P8-004",
    field: "Full name",
    problem: "Digits",
    value: "123",
    feedback: /please fill|at least 2|no more than 100|letters, spaces/i,
  },
  {
    id: "NEG-UI-P8-005",
    field: "Full name",
    problem: "Tag punctuation",
    value: "<example>",
    feedback: /please fill|at least 2|no more than 100|letters, spaces/i,
  },
  {
    id: "NEG-UI-P8-006",
    field: "Full name",
    problem: "Emoji",
    value: "🙂",
    feedback: /please fill|at least 2|no more than 100|letters, spaces/i,
  },
  {
    id: "NEG-UI-P8-007",
    field: "Full name",
    problem: "101 characters",
    value: "x".repeat(101),
    feedback: /please fill|at least 2|no more than 100|letters, spaces/i,
  },
  {
    id: "NEG-UI-P8-008",
    field: "Contact number",
    problem: "Ten digits",
    value: "0912345678",
    feedback: /11 digits|requested format|valid phone/i,
  },
  {
    id: "NEG-UI-P8-009",
    field: "Contact number",
    problem: "Twelve digits",
    value: "091234567890",
    feedback: /11 digits|requested format|valid phone/i,
  },
  {
    id: "NEG-UI-P8-010",
    field: "Contact number",
    problem: "Unsupported prefix",
    value: "07123456789",
    feedback: /11 digits|requested format|valid phone/i,
  },
  {
    id: "NEG-UI-P8-011",
    field: "Contact number",
    problem: "Letters",
    value: "abcdefghijk",
    feedback: /11 digits|requested format|valid phone/i,
  },
  {
    id: "NEG-UI-P8-012",
    field: "Contact number",
    problem: "Punctuation",
    value: "09 12345678",
    feedback: /11 digits|requested format|valid phone/i,
  },
  {
    id: "NEG-UI-P8-013",
    field: "Contact number",
    problem: "Emoji",
    value: "09🙂1234567",
    feedback: /11 digits|requested format|valid phone/i,
  },
] as const
for (const c of contactCases) {
  test(`[${c.id}] Personal details - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    await profile(page)
    await page
      .getByRole("button", { name: "Edit contact information", exact: true })
      .click()
    const panel = page.getByRole("dialog")
    await panel.getByLabel("Full name", { exact: true }).fill("Taylor Client")
    await rejectInvalid(
      page,
      panel.getByLabel(c.field, { exact: true }),
      panel.getByRole("button", { name: "Save contact information" }),
      c.value,
      c.feedback,
      /\/api\/auth\/profile$/,
    )
  })
}

async function showcase(page: Page) {
  await restoreSession(page, "SUPERADMIN")
  await page.route("**/api/project-showcase**", (r) =>
    r.fulfill({ json: { projects: [] } }),
  )
  await page.goto("/project-showcase")
  await page
    .getByRole("button", { name: "Add project", exact: true })
    .first()
    .click()
  const editor = page.getByRole("dialog", { name: "Add showcase project" })
  for (const [name, value] of [
    ["Project title", "Studio Rebrand"],
    ["Page address", "studio-rebrand"],
    ["Client", "Demo Studio"],
    ["Year", "2026"],
    ["Description", "A visual identity."],
  ])
    await editor.getByLabel(name).fill(value)
  await editor.getByRole("combobox", { name: "Service", exact: true }).click()
  await page.getByRole("option", { name: "Test Service", exact: true }).click()
  return editor
}
const showcaseCases = [
  {
    id: "NEG-UI-P8-014",
    field: "Project title",
    problem: "Missing required value",
    value: "",
    feedback: /please fill|is required/i,
  },
  {
    id: "NEG-UI-P8-015",
    field: "Page address",
    problem: "Missing required value",
    value: "",
    feedback: /please fill|is required/i,
  },
  {
    id: "NEG-UI-P8-016",
    field: "Client",
    problem: "Missing required value",
    value: "",
    feedback: /please fill|is required/i,
  },
  {
    id: "NEG-UI-P8-017",
    field: "Description",
    problem: "Missing required value",
    value: "",
    feedback: /please fill|is required/i,
  },
  {
    id: "NEG-UI-P8-018",
    field: "Page address",
    problem: "Invalid slug MixedCase",
    value: "MixedCase",
    feedback: /match the requested format|slug|lowercase/i,
  },
  {
    id: "NEG-UI-P8-019",
    field: "Page address",
    problem: "Invalid slug has spaces",
    value: "has spaces",
    feedback: /match the requested format|slug|lowercase/i,
  },
  {
    id: "NEG-UI-P8-020",
    field: "Page address",
    problem: "Invalid slug <tag>",
    value: "<tag>",
    feedback: /match the requested format|slug|lowercase/i,
  },
  {
    id: "NEG-UI-P8-021",
    field: "Page address",
    problem: "Invalid slug 🙂",
    value: "🙂",
    feedback: /match the requested format|slug|lowercase/i,
  },
  {
    id: "NEG-UI-P8-022",
    field: "Year",
    problem: "Out of range or fractional year 1899",
    value: "1899",
    feedback: /value must|valid value|at least|less than|greater than/i,
  },
  {
    id: "NEG-UI-P8-023",
    field: "Year",
    problem: "Out of range or fractional year 10000",
    value: "10000",
    feedback: /value must|valid value|at least|less than|greater than/i,
  },
  {
    id: "NEG-UI-P8-024",
    field: "Year",
    problem: "Out of range or fractional year 2026.5",
    value: "2026.5",
    feedback: /value must|valid value|at least|less than|greater than/i,
  },
] as const
for (const c of showcaseCases) {
  test(`[${c.id}] Add showcase project - ${c.field}: ${c.problem}`, async ({
    page,
  }) => {
    const panel = await showcase(page)
    await rejectInvalid(
      page,
      panel.getByLabel(c.field),
      panel.getByRole("button", { name: "Save project" }),
      c.value,
      c.feedback,
      /\/api\/project-showcase$/,
    )
  })
}

test("[NEG-UI-P8-025] Profile images - profile picture with text file", async ({
  page,
}) => {
  await profile(page)
  await page
    .getByRole("button", { name: "Change profile picture", exact: true })
    .click()
  const panel = page.getByRole("dialog", { name: "Profile photo & banner" })
  const writes: string[] = []
  await page.route("**/api/auth/profile/images", (r) => {
    writes.push(r.request().method())
    return r.fulfill({ status: 422, json: { error: "Unexpected QA write" } })
  })
  await panel
    .getByLabel("Choose profile picture", { exact: true })
    .setInputFiles({
      name: "qa.txt",
      mimeType: "text/plain",
      buffer: Buffer.alloc(4),
    })
  await expect(
    panel.getByText("Choose a JPEG, PNG, or WebP image up to 2 MB."),
  ).toBeVisible()
  await expect(
    panel.getByRole("button", { name: "Save changes", exact: true }),
  ).toBeDisabled()
  expect(writes).toEqual([])
})

test("[NEG-UI-P8-026] Profile images - profile picture with empty image", async ({
  page,
}) => {
  await profile(page)
  await page
    .getByRole("button", { name: "Change profile picture", exact: true })
    .click()
  const panel = page.getByRole("dialog", { name: "Profile photo & banner" })
  const writes: string[] = []
  await page.route("**/api/auth/profile/images", (r) => {
    writes.push(r.request().method())
    return r.fulfill({ status: 422, json: { error: "Unexpected QA write" } })
  })
  await panel
    .getByLabel("Choose profile picture", { exact: true })
    .setInputFiles({
      name: "qa.png",
      mimeType: "image/png",
      buffer: Buffer.alloc(0),
    })
  await expect(
    panel.getByText("Choose a JPEG, PNG, or WebP image up to 2 MB."),
  ).toBeVisible()
  await expect(
    panel.getByRole("button", { name: "Save changes", exact: true }),
  ).toBeDisabled()
  expect(writes).toEqual([])
})

test("[NEG-UI-P8-027] Profile images - profile picture with oversized image", async ({
  page,
}) => {
  await profile(page)
  await page
    .getByRole("button", { name: "Change profile picture", exact: true })
    .click()
  const panel = page.getByRole("dialog", { name: "Profile photo & banner" })
  const writes: string[] = []
  await page.route("**/api/auth/profile/images", (r) => {
    writes.push(r.request().method())
    return r.fulfill({ status: 422, json: { error: "Unexpected QA write" } })
  })
  await panel
    .getByLabel("Choose profile picture", { exact: true })
    .setInputFiles({
      name: "qa.png",
      mimeType: "image/png",
      buffer: Buffer.alloc(2 * 1024 * 1024 + 1),
    })
  await expect(
    panel.getByText("Choose a JPEG, PNG, or WebP image up to 2 MB."),
  ).toBeVisible()
  await expect(
    panel.getByRole("button", { name: "Save changes", exact: true }),
  ).toBeDisabled()
  expect(writes).toEqual([])
})

test("[NEG-UI-P8-028] Profile images - cover banner with text file", async ({
  page,
}) => {
  await profile(page)
  await page
    .getByRole("button", { name: "Change profile picture", exact: true })
    .click()
  const panel = page.getByRole("dialog", { name: "Profile photo & banner" })
  const writes: string[] = []
  await page.route("**/api/auth/profile/images", (r) => {
    writes.push(r.request().method())
    return r.fulfill({ status: 422, json: { error: "Unexpected QA write" } })
  })
  await panel.getByLabel("Choose cover banner", { exact: true }).setInputFiles({
    name: "qa.txt",
    mimeType: "text/plain",
    buffer: Buffer.alloc(4),
  })
  await expect(
    panel.getByText("Choose a JPEG, PNG, or WebP image up to 2 MB."),
  ).toBeVisible()
  await expect(
    panel.getByRole("button", { name: "Save changes", exact: true }),
  ).toBeDisabled()
  expect(writes).toEqual([])
})

test("[NEG-UI-P8-029] Profile images - cover banner with empty image", async ({
  page,
}) => {
  await profile(page)
  await page
    .getByRole("button", { name: "Change profile picture", exact: true })
    .click()
  const panel = page.getByRole("dialog", { name: "Profile photo & banner" })
  const writes: string[] = []
  await page.route("**/api/auth/profile/images", (r) => {
    writes.push(r.request().method())
    return r.fulfill({ status: 422, json: { error: "Unexpected QA write" } })
  })
  await panel.getByLabel("Choose cover banner", { exact: true }).setInputFiles({
    name: "qa.png",
    mimeType: "image/png",
    buffer: Buffer.alloc(0),
  })
  await expect(
    panel.getByText("Choose a JPEG, PNG, or WebP image up to 2 MB."),
  ).toBeVisible()
  await expect(
    panel.getByRole("button", { name: "Save changes", exact: true }),
  ).toBeDisabled()
  expect(writes).toEqual([])
})

test("[NEG-UI-P8-030] Profile images - cover banner with oversized image", async ({
  page,
}) => {
  await profile(page)
  await page
    .getByRole("button", { name: "Change profile picture", exact: true })
    .click()
  const panel = page.getByRole("dialog", { name: "Profile photo & banner" })
  const writes: string[] = []
  await page.route("**/api/auth/profile/images", (r) => {
    writes.push(r.request().method())
    return r.fulfill({ status: 422, json: { error: "Unexpected QA write" } })
  })
  await panel.getByLabel("Choose cover banner", { exact: true }).setInputFiles({
    name: "qa.png",
    mimeType: "image/png",
    buffer: Buffer.alloc(2 * 1024 * 1024 + 1),
  })
  await expect(
    panel.getByText("Choose a JPEG, PNG, or WebP image up to 2 MB."),
  ).toBeVisible()
  await expect(
    panel.getByRole("button", { name: "Save changes", exact: true }),
  ).toBeDisabled()
  expect(writes).toEqual([])
})
