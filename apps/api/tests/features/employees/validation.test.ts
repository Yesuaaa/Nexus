import assert from "node:assert/strict"
import { test } from "node:test"
import { validateEmployeeInput } from "../../../src/features/employees/employees.schema.js"

test("employee input requires every form field and normalizes submitted values", () => {
  const result = validateEmployeeInput(
    {
      employeeId: " EXP-000042 ",
      fullName: "  Ada Lovelace  ",
      email: " ADA@EXAMPLE.COM ",
      contactNumber: " 09123456789 ",
      position: "  Engineer  ",
      employmentType: "FULL_TIME",
      startDate: "2026-01-15T00:00:00.000Z",
      departmentId: " department-1 ",
      teamId: null,
      status: "ACTIVE",
    },
    false,
  )

  assert.deepEqual(result, {
    value: {
      employeeId: "EXP-000042",
      fullName: "Ada Lovelace",
      email: "ada@example.com",
      contactNumber: "09123456789",
      position: "Engineer",
      employmentType: "FULL_TIME",
      startDate: new Date("2026-01-15T00:00:00.000Z"),
      departmentId: "department-1",
      teamId: null,
      status: "ACTIVE",
    },
  })
})

test("employee updates preserve omitted fields and allow an explicit No team choice", () => {
  assert.deepEqual(validateEmployeeInput({ teamId: null }, true), {
    value: { teamId: null },
  })
  assert.deepEqual(validateEmployeeInput({ email: null }, true), {
    error: "Email is required",
  })
})

test("employee input rejects an invalid employment type and malformed email", () => {
  assert.deepEqual(validateEmployeeInput({ employmentType: "TEMP" }, true), {
    error: "Invalid employment type",
  })
  assert.deepEqual(validateEmployeeInput({ email: "bad-email" }, true), {
    error: "Provide a valid email address",
  })
})

test("employee identity fields match registration and account creation rules", () => {
  const accepted = validateEmployeeInput(
    {
      employeeId: "EXP-1",
      fullName: "María Santos",
      email: "maria@example.com.ph",
      contactNumber: "08123456789",
      position: "Designer",
      employmentType: "FULL_TIME",
      startDate: "2026-01-15T00:00:00.000Z",
      departmentId: "department-1",
      teamId: null,
    },
    false,
  )
  assert.equal("value" in accepted, true)

  // Employee emails follow the shared registration rule: any dotted domain.
  for (const email of [
    "jane@example.org",
    "Jane.Doe+hr@sub.example.io",
    "jane@company.co.uk",
  ])
    assert.deepEqual(validateEmployeeInput({ email }, true), {
      value: { email: email.toLowerCase() },
    })

  for (const input of [
    { fullName: "Jane123" },
    { email: "jane@localhost" },
    { email: "jane doe@example.com" },
    { contactNumber: "+63 912 345 6789" },
    { contactNumber: "07123456789" },
  ]) {
    assert.equal(
      "error" in validateEmployeeInput(input, true),
      true,
      `Expected ${JSON.stringify(input)} to be rejected`,
    )
  }
})

test("employee names and positions accept real names and job titles", () => {
  for (const fullName of [
    "María O’Neil-Santos Jr.",
    "Anne-Marie D'Souza",
    "Zoë Ng",
    "José Rizal",
    "Nguyễn Thị Minh Khai",
    "प्रिया शर्मा",
    "สมศักดิ์ ใจดี",
  ])
    assert.deepEqual(validateEmployeeInput({ fullName }, true), {
      value: { fullName },
    })
  // Accents typed as combining marks are stored in the precomposed form.
  for (const [typed, stored] of [
    ["  Jose\u0301 Rizal ", "José Rizal"],
    ["Nguye\u0302\u0303n Va\u0306n An", "Nguyễn Văn An"],
    ["Zoe\u0308 Ng", "Zoë Ng"],
  ])
    assert.deepEqual(validateEmployeeInput({ fullName: typed }, true), {
      value: { fullName: stored },
    })
  for (const fullName of [
    "Jane_Doe",
    "Jane (HR)",
    "-Jane",
    "Jane@Doe",
    "Jane123",
    "\u0301Jane",
  ])
    assert.deepEqual(validateEmployeeInput({ fullName }, true), {
      error:
        "Full name must be 2 to 100 characters using letters, spaces, hyphens, apostrophes, or periods",
    })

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
    "Engineer ٢",
    "Lead #2",
    "O’Brien's Assistant",
    ".NET Developer",
    "Développeuse",
  ])
    assert.deepEqual(validateEmployeeInput({ position }, true), {
      value: { position },
    })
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
    assert.deepEqual(validateEmployeeInput({ position }, true), {
      error:
        "Position must include a letter and use only letters, numbers, spaces, and . , : ' & / ( ) + # _ - – —",
    })
  assert.deepEqual(validateEmployeeInput({ position: "A" }, true), {
    error: "Position must be at least 2 characters",
  })
  assert.deepEqual(validateEmployeeInput({ position: "A".repeat(101) }, true), {
    error: "Position must be 100 characters or fewer",
  })
})

test("employee IDs accept the 40-character boundary and only supported characters", () => {
  const accepted = validateEmployeeInput(
    {
      employeeId: `EXP-${"b".repeat(36)}`,
      fullName: "Valid Person",
      email: "valid@example.com",
      contactNumber: "09123456789",
      position: "Designer",
      employmentType: "FULL_TIME",
      startDate: "2026-01-15T00:00:00.000Z",
      departmentId: "department-1",
      teamId: null,
    },
    false,
  )
  assert.equal("value" in accepted, true)

  for (const employeeId of [
    "A",
    "A".repeat(41),
    "bad id",
    "bad.id",
    "bad/id",
  ]) {
    assert.equal(
      "error" in
        validateEmployeeInput({ employeeId, fullName: "Valid Person" }, false),
      true,
      `Expected ${employeeId} to be rejected`,
    )
  }
})
