import assert from "node:assert/strict"
import test from "node:test"
import {
  validateDepartmentDraft,
  validateMemberPosition,
  validateTeamDraft,
} from "../src/features/departments/model/department-validation.ts"
import { validateEmployeeDraft } from "../src/features/employees/model/validation.ts"

const employeeDraft = {
  employeeId: "EXP-1042",
  fullName: "Maria Santos",
  email: "maria@example.com",
  contactNumber: "09123456789",
  position: "Designer",
  employmentType: "FULL_TIME",
  startDate: "2026-10-26",
  departmentId: "department-1",
  teamId: "team-1",
  password: "",
  passwordConfirmation: "",
}

test("validateDepartmentDraft accepts valid letters and basic description punctuation", () => {
  assert.deepEqual(
    validateDepartmentDraft({
      name: "Information Technology",
      code: "IT",
      description: "Technical infrastructure, software, and systems.",
    }),
    {},
  )
  assert.deepEqual(
    validateDepartmentDraft({
      name: "  Human Resources  ",
      code: "  hr  ",
      description: "",
    }),
    {},
  )
})

test("validateDepartmentDraft rejects numbers and symbols in name, code, and description", () => {
  const errors = validateDepartmentDraft({
    name: "Engineering 101!",
    code: "ENG-01",
    description: "Handles Tier 2 & Tier 3 support #1",
  })
  assert.match(errors.name ?? "", /letters and spaces only/i)
  assert.match(errors.code ?? "", /letters only/i)
  assert.match(errors.description ?? "", /cannot contain numbers or symbols/i)

  const symbolOnlyDesc = validateDepartmentDraft({
    name: "Operations",
    code: "OPS",
    description: "...",
  })
  assert.match(
    symbolOnlyDesc.description ?? "",
    /cannot contain numbers or symbols/i,
  )
})

test("validateDepartmentDraft enforces required and length boundaries", () => {
  assert.equal(
    validateDepartmentDraft({ name: "   ", code: "", description: "" }).name,
    "Please enter a department name",
  )
  assert.match(
    validateDepartmentDraft({ name: "A", code: "B", description: "" }).name ??
      "",
    /between 2 and 80 characters/i,
  )
  assert.match(
    validateDepartmentDraft({ name: "AB", code: "C", description: "" }).code ??
      "",
    /between 2 and 20 characters/i,
  )
  assert.match(
    validateDepartmentDraft({
      name: "Operations",
      code: "OPS",
      description: "a".repeat(501),
    }).description ?? "",
    /500 characters or fewer/i,
  )
})

test("an unchanged legacy description does not block editing a department or team", () => {
  // Stored before the letters-only rule; the edit forms re-send it on rename.
  assert.deepEqual(
    validateDepartmentDraft(
      { name: "Growth", code: "GRW", description: " Handles Q3 campaigns " },
      "Handles Q3 campaigns",
    ),
    {},
  )
  assert.deepEqual(
    validateTeamDraft(
      { name: "Campaign Squad", description: "Handles Q3 campaigns" },
      "  Handles Q3 campaigns",
    ),
    {},
  )

  // A changed description still follows the rule.
  assert.match(
    validateDepartmentDraft(
      { name: "Growth", code: "GRW", description: "Handles Q4 campaigns" },
      "Handles Q3 campaigns",
    ).description ?? "",
    /cannot contain numbers or symbols/i,
  )
  assert.match(
    validateTeamDraft(
      { name: "Campaign Squad", description: "Handles Q4 campaigns" },
      "Handles Q3 campaigns",
    ).description ?? "",
    /cannot contain numbers or symbols/i,
  )
  // Creating, or editing a team with no stored description, checks the text.
  assert.ok(
    validateTeamDraft({ name: "Squad", description: "Handles Q3 campaigns" })
      .description,
  )
  assert.ok(
    validateTeamDraft(
      { name: "Squad", description: "Handles Q3 campaigns" },
      null,
    ).description,
  )
})

test("an unchanged older name or code does not block editing a department or team", () => {
  const stored = { name: "R&D", code: "HR-01" }
  assert.deepEqual(
    validateDepartmentDraft(
      { name: " R&D ", code: "hr-01", description: "New note" },
      null,
      stored,
    ),
    {},
  )
  assert.deepEqual(
    validateTeamDraft({ name: "Team 1", description: "" }, null, "Team 1"),
    {},
  )

  // A changed value still follows the rule, and a name stays required.
  const changed = validateDepartmentDraft(
    { name: "R&D 2", code: "HR-02", description: "" },
    null,
    stored,
  )
  assert.match(changed.name ?? "", /letters and spaces only/i)
  assert.match(changed.code ?? "", /letters only/i)
  assert.ok(
    validateDepartmentDraft({ name: "", code: "", description: "" }, null, {
      name: "",
      code: null,
    }).name,
  )
  assert.ok(
    validateTeamDraft({ name: "Team 2", description: "" }, null, "Team 1").name,
  )
})

test("validateMemberPosition follows the employee job-title rule", () => {
  assert.equal(validateMemberPosition(""), undefined)
  assert.equal(validateMemberPosition("   "), undefined)
  // Positions saved in Employee Management, which the member drawer resends.
  for (const position of [
    "Senior Analyst",
    "Engineer 2",
    "QA/Lead",
    "UI/UX Designer",
    "C++ Developer",
    "R&D Lead",
    "Sr. Software Engineer (Backend)",
    "Engineer II – Platform",
    "Engineer — Platform",
    "Engineer: Platform",
    "QA_Lead",
    "Engineer Ⅱ",
    "O’Brien's Assistant",
  ]) {
    assert.equal(validateMemberPosition(position), undefined, position)
    assert.equal(
      validateEmployeeDraft({ ...employeeDraft, position }).position,
      undefined,
      position,
    )
  }

  for (const position of ["123", "--", "Ⅱ Ⅲ", "Engineer 2!", "Dev@Ops"]) {
    assert.equal(
      validateMemberPosition(position),
      "Position must include a letter and use only letters, numbers, spaces, and standard punctuation",
      position,
    )
    assert.ok(
      validateEmployeeDraft({ ...employeeDraft, position }).position,
      position,
    )
  }
  assert.match(validateMemberPosition("A") ?? "", /between 2 and 100/i)
  assert.match(
    validateMemberPosition("Department Head") ?? "",
    /Only the assigned Department Head/i,
  )
})

test("validateTeamDraft validates new descriptions and accepts an unchanged legacy description", () => {
  const name = "Platform Engineering"
  assert.deepEqual(
    validateTeamDraft({
      name,
      description: "Builds core platform services, APIs, and tooling.",
    }),
    {},
  )

  const description = "Builds core platform services, APIs, and 24/7 tooling."
  assert.match(
    validateTeamDraft({ name, description }).description ?? "",
    /cannot contain numbers or symbols/i,
  )
  assert.deepEqual(validateTeamDraft({ name, description }, description), {})

  const errors = validateTeamDraft({
    name: "Team #1",
    description: "x".repeat(501),
  })
  assert.match(errors.name ?? "", /letters and spaces only/i)
  assert.match(errors.description ?? "", /500 characters or fewer/i)

  assert.equal(
    validateTeamDraft({ name: "   ", description: "" }).name,
    "Please enter a team name",
  )
})
