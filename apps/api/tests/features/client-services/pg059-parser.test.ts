import assert from "node:assert/strict"
import { test } from "node:test"
import { parseClientRequestFilters } from "../../../src/features/client-services/client-services.schema.js"
import { validateServiceRequestInput } from "../../../src/features/service-requests/service-requests.schema.js"

test("PG-059-T002 history query parsing", async (t) => {
  await t.test("V002 A003 defaults", () => {
    assert.deepEqual(parseClientRequestFilters({}), {
      page: 1,
      status: "",
      search: "",
      sortOrder: "desc",
    })
  })
  for (const value of ["1", "100000"]) {
    await t.test(`V003 A004 valid page ${value}`, () => {
      assert.equal(
        parseClientRequestFilters({ page: value })?.page,
        Number(value),
      )
    })
  }
  for (const [index, value] of [
    "0",
    "100001",
    "1.5",
    "1e2",
    " 1 ",
    ["1"],
  ].entries()) {
    await t.test(`V004 A005 invalid page ${index + 1}`, () => {
      assert.equal(parseClientRequestFilters({ page: value }), null)
    })
  }
  for (const [name, search, expected] of [
    ["at-boundary", "x".repeat(100), "x".repeat(100)],
    ["above-boundary", "x".repeat(101), undefined],
    ["padded", ` ${"x".repeat(100)} `, "x".repeat(100)],
  ] as const) {
    await t.test(`V005 A006 search ${name}`, () => {
      const filters = parseClientRequestFilters({ search })
      if (expected === undefined) assert.equal(filters, null)
      else assert.equal(filters?.search, expected)
    })
  }
  const statuses = [
    "SUBMITTED",
    "UNDER_REVIEW",
    "AWAITING_CLIENT_INFO",
    "READY_FOR_QUOTATION",
    "ACTIVATED",
    "CONCLUDED",
    "CLOSED",
    "CANCELLED",
  ]
  for (const status of [...statuses, "INVALID", ["SUBMITTED"]]) {
    await t.test(`V006 A007 ${JSON.stringify(status)}`, () => {
      const result = parseClientRequestFilters({ status })
      if (typeof status === "string" && statuses.includes(status))
        assert.equal(result?.status, status)
      else assert.equal(result, null)
    })
  }
  for (const sortOrder of ["asc", "desc", "invalid", ["asc"]]) {
    await t.test(`V007 A008 ${JSON.stringify(sortOrder)}`, () => {
      const result = parseClientRequestFilters({ sortOrder })
      if (sortOrder === "asc" || sortOrder === "desc")
        assert.equal(result?.sortOrder, sortOrder)
      else assert.equal(result, null)
    })
  }
})

test("PG-059-T015 linked submission parser boundaries", async (t) => {
  const body = {
    serviceId: "s1",
    packageId: null,
    packageTier: null,
    preferredSpecialistId: null,
    submissionKey: "8b2839b5-197e-4f28-8a3b-94944c03861b",
    goals: "Synthetic goal",
    requirements: "Synthetic requirements",
    expectedTimeline: "Two days",
    additionalDetails: "",
  }
  await t.test("V043 trims normalized body", () => {
    const parsed = validateServiceRequestInput({
      ...body,
      goals: "  Synthetic goal ",
    })
    assert.deepEqual(parsed.value, body)
  })
  for (const length of [80, 81]) {
    await t.test(`V044 service ID length ${length}`, () => {
      const serviceId = "x".repeat(length)
      const parsed = validateServiceRequestInput({ ...body, serviceId })
      if (length === 80) assert.equal(parsed.value?.serviceId, serviceId)
      else assert.equal(parsed.error, "Select a service")
    })
  }
  for (const field of ["packageId", "preferredSpecialistId"] as const) {
    for (const [label, value] of [
      ["null", null],
      ["omitted", undefined],
      ["nonstring", 42],
    ] as const) {
      await t.test(`V045 ${field} ${label}`, () => {
        const input: Record<string, unknown> = { ...body, [field]: value }
        if (value === undefined) delete input[field]
        const parsed = validateServiceRequestInput(input)
        if (value === null || value === undefined)
          assert.equal(parsed.value?.[field], null)
        else assert.equal(parsed.value, undefined)
      })
    }
  }
  for (const [key, valid] of [
    [body.submissionKey, true],
    ["8b2839b5-197e-1f28-8a3b-94944c03861b", true],
    ["invalid", false],
  ] as const) {
    await t.test(`V046 UUID lane ${key.slice(0, 17)}`, () =>
      assert.equal(
        Boolean(
          validateServiceRequestInput({ ...body, submissionKey: key }).value,
        ),
        valid,
      ),
    )
  }
  for (const [field, limit] of [
    ["goals", 2000],
    ["requirements", 5000],
    ["expectedTimeline", 300],
    ["additionalDetails", 5000],
  ] as const) {
    for (const length of [limit, limit + 1]) {
      await t.test(`V047 ${field} length ${length}`, () => {
        const parsed = validateServiceRequestInput({
          ...body,
          [field]: "x".repeat(length),
        })
        if (length === limit) assert.equal(parsed.value?.[field]?.length, limit)
        else
          assert.equal(
            parsed.error,
            `Invalid ${field}. Use ${limit} characters or fewer.`,
          )
      })
    }
  }
  await t.test("V048 terms extras do not enter validated DTO", () => {
    assert.deepEqual(
      validateServiceRequestInput({
        ...body,
        termsVersion: "synthetic",
        termsAcceptedAt: "2026-11-01T00:00:00Z",
      }).value,
      body,
    )
  })
})
