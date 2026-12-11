import assert from "node:assert/strict"
import { test } from "node:test"
import { getAuthCopy } from "../src/features/auth/content/auth-copy.ts"
import { validateAuth } from "../src/features/auth/model/schema.ts"
import { changedFields } from "../src/lib/form-changes.ts"
import {
  employeeIdPrefix,
  toEmployeeDraft,
  validateEmployeeDraft,
  visibleEmployeeError,
} from "../src/features/employees/model/validation.ts"

const validDraft = {
  employeeId: "EXP-1042",
  fullName: "María Santos",
  email: "maria@example.com.ph",
  contactNumber: "09123456789",
  position: "Product Designer",
  employmentType: "FULL_TIME",
  startDate: "2026-10-26",
  departmentId: "department-1",
  teamId: "team-1",
  password: "ValidPassword1!",
  passwordConfirmation: "ValidPassword1!",
}

test("employee validation accepts the same identity fields as account creation", () => {
  assert.deepEqual(validateEmployeeDraft(validDraft), {})
  assert.deepEqual(
    validateEmployeeDraft({ ...validDraft, email: "maria@example.org" }),
    {},
  )
  assert.deepEqual(
    validateEmployeeDraft({
      ...validDraft,
      email: "",
      contactNumber: "",
      position: "",
      startDate: "",
      departmentId: "",
      teamId: "",
    }),
    {
      email: "Email is required.",
      contactNumber: "Contact number is required.",
      position: "Position is required.",
      startDate: "Start date is required.",
      departmentId: "Select a department.",
      teamId: "Select a team or No team.",
    },
  )
})

test("employee validation returns field-specific identity and employment errors", () => {
  const errors = validateEmployeeDraft({
    ...validDraft,
    employeeId: "bad id",
    fullName: "Jane123",
    email: "jane doe@example.com",
    contactNumber: "07123456789",
    position: "x".repeat(101),
    startDate: "2026-02-30",
  })

  assert.deepEqual(Object.keys(errors).sort(), [
    "contactNumber",
    "email",
    "employeeId",
    "fullName",
    "position",
    "startDate",
  ])
})

test("employee account passwords follow account creation rules", () => {
  assert.deepEqual(
    validateEmployeeDraft({
      ...validDraft,
      password: "short",
      passwordConfirmation: "different",
    }),
    {
      password: "Use at least 12 characters.",
      passwordConfirmation: "Passwords do not match.",
    },
  )
  assert.deepEqual(
    validateEmployeeDraft(
      { ...validDraft, password: "", passwordConfirmation: "" },
      false,
    ),
    {},
  )
})

test("employee full names follow the registration name rule", () => {
  const copy = getAuthCopy("en")
  const registration = {
    contactNumber: "09123456789",
    email: "maria@example.com",
    password: "ValidPassword1!",
    confirmPassword: "ValidPassword1!",
  }
  const accepts = (fullName) => {
    const [firstName, ...familyName] = fullName.split(" ")
    const lastName = familyName.join(" ") || "Doe"
    const errors = validateAuth(
      "register",
      { ...registration, firstName, lastName },
      copy,
    )
    return [
      !errors.firstName && !errors.lastName,
      !validateEmployeeDraft({ ...validDraft, fullName }).fullName,
    ]
  }
  for (const fullName of [
    "María O’Neil-Santos Jr.",
    "Anne-Marie D'Souza",
    "Zoë Ng",
    "José dela Cruz",
    // Accents typed as combining marks, and scripts with combining vowel signs.
    "Jose\u0301 Rizal",
    "Nguye\u0302\u0303n Va\u0306n An",
    "Nguyễn Thị Minh Khai",
    "प्रिया शर्मा",
    "สมศักดิ์ ใจดี",
  ])
    assert.deepEqual(accepts(fullName), [true, true], fullName)
  for (const fullName of [
    "Jane123",
    "Jane_Doe",
    "Jane (HR)",
    "-Jane",
    "Jane@Doe",
    "\u0301Jane",
  ])
    assert.deepEqual(accepts(fullName), [false, false], fullName)
  assert.equal(
    validateEmployeeDraft({ ...validDraft, fullName: "Jane123" }).fullName,
    "Letters, spaces, hyphens, apostrophes and periods only.",
  )
})

test("employee positions accept realistic job titles", () => {
  for (const position of [
    "UI/UX Designer",
    "C++ Developer",
    "R&D Lead",
    "Sr. Software Engineer (Backend)",
    "Head of Sales, APAC",
    "Engineer II - Platform",
    "Engineer II – Platform",
    "Engineer — Platform",
    "Engineer: Platform",
    "QA_Lead",
    "Engineer Ⅱ",
    "Lead #2",
    "O’Brien's Assistant",
    ".NET Developer",
    "Développeuse",
  ])
    assert.equal(
      validateEmployeeDraft({ ...validDraft, position }).position,
      undefined,
      position,
    )
  for (const position of [
    "123",
    "--",
    "Ⅱ Ⅲ",
    "__",
    "– —",
    "Dev@Ops",
    "Lead; Ops",
    "Lead\tOps",
    "Lead!",
  ])
    assert.equal(
      validateEmployeeDraft({ ...validDraft, position }).position,
      "Enter a job title using letters, numbers, and standard punctuation.",
      position,
    )
  assert.equal(
    validateEmployeeDraft({ ...validDraft, position: "A" }).position,
    "Position must be at least 2 characters.",
  )
  assert.equal(
    validateEmployeeDraft({ ...validDraft, position: "A".repeat(101) })
      .position,
    "Position must be 100 characters or fewer.",
  )
})

test("an older EMP- ID is neither changed nor renumbered by other edits", () => {
  const stored = {
    employeeId: "EMP-000012",
    fullName: "Jordan Reyes",
    email: "jordan@example.com",
    contactNumber: "09123456789",
    position: "Designer",
    employmentType: "FULL_TIME",
    startDate: "2026-01-15T00:00:00.000Z",
    departmentId: "department-1",
    teamId: null,
  }
  assert.equal(employeeIdPrefix(stored), "EMP-")
  assert.equal(employeeIdPrefix({ employeeId: "EXP-0042" }), "EXP-")
  assert.equal(employeeIdPrefix(null), "EXP-")

  const opened = toEmployeeDraft(stored)
  assert.equal(opened.startDate, "2026-01-15")
  assert.equal(opened.teamId, "none")
  // The save sends only what changed, so the ID stays out of it.
  assert.deepEqual(
    changedFields({ ...opened, contactNumber: "09987654321" }, opened),
    ["contactNumber"],
  )
})

test("employee emails follow the API rule on the part before the @", () => {
  const email = `${"a".repeat(70)}@example.com`
  assert.equal(validateEmployeeDraft({ ...validDraft, email }).email, undefined)
})

test("employee errors become visible after input, blur, or submit", () => {
  const errors = validateEmployeeDraft({
    ...validDraft,
    employeeId: "",
    email: "invalid",
  })
  assert.equal(visibleEmployeeError("employeeId", null, errors), undefined)
  assert.equal(visibleEmployeeError("email", "email", errors), errors.email)
  assert.equal(
    visibleEmployeeError("employeeId", "employeeId", errors),
    errors.employeeId,
  )
  assert.equal(
    visibleEmployeeError("employeeId", "employeeId", errors),
    errors.employeeId,
  )
})

test("new employee start date must be today or later", () => {
  const today = "2026-12-06"
  assert.equal(
    validateEmployeeDraft(
      { ...validDraft, startDate: "2026-12-05" },
      true,
      today,
    ).startDate,
    "Start date must be today or later.",
  )
  assert.equal(
    validateEmployeeDraft({ ...validDraft, startDate: today }, true, today)
      .startDate,
    undefined,
  )
  assert.equal(
    validateEmployeeDraft(
      { ...validDraft, startDate: "2026-12-07" },
      true,
      today,
    ).startDate,
    undefined,
  )
  assert.equal(
    validateEmployeeDraft({ ...validDraft, startDate: "2026-12-05" }, false)
      .startDate,
    undefined,
  )
})
