import assert from "node:assert/strict"
import test from "node:test"
import {
  validateDepartmentDraft,
  validateMemberPosition,
  validateTeamDraft,
} from "../src/features/departments/model/department-validation.ts"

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

test("validateMemberPosition rejects numbers, symbols, short values, and reserved head titles", () => {
  assert.equal(validateMemberPosition(""), undefined)
  assert.equal(validateMemberPosition("   "), undefined)
  assert.equal(validateMemberPosition("Senior Analyst"), undefined)

  assert.match(
    validateMemberPosition("Engineer 2") ?? "",
    /letters and spaces only/i,
  )
  assert.match(
    validateMemberPosition("QA/Lead") ?? "",
    /letters and spaces only/i,
  )
  assert.match(validateMemberPosition("A") ?? "", /between 2 and 100/i)
  assert.match(
    validateMemberPosition("Department Head") ?? "",
    /Only the assigned Department Head/i,
  )
})

test("validateTeamDraft rejects numbers and symbols in team name and description", () => {
  assert.deepEqual(
    validateTeamDraft({
      name: "Platform Engineering",
      description: "Builds core platform services, APIs, and tooling.",
    }),
    {},
  )

  const errors = validateTeamDraft({
    name: "Team #1",
    description: "Maintains v2 & v3 services",
  })
  assert.match(errors.name ?? "", /letters and spaces only/i)
  assert.match(errors.description ?? "", /cannot contain numbers or symbols/i)

  assert.equal(
    validateTeamDraft({ name: "   ", description: "" }).name,
    "Please enter a team name",
  )
})
