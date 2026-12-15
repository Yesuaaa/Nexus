import assert from "node:assert/strict"
import { test } from "node:test"
import {
  classifyWork,
  classifyWorkInterval,
  type WorkClassificationInput,
} from "../../../src/features/payroll/payroll-work-classification.js"

const facts: WorkClassificationInput = {
  eligibility: "ELIGIBLE",
  legallyConfirmed: true,
  isWorkingDay: true,
  holidayCoverageConfirmed: true,
  holidays: [],
}
const holiday = (
  id: string,
  classification: WorkClassificationInput["holidays"][number]["classification"],
) => ({ id, classification })

test("classification requires confirmed eligibility, schedule and holiday coverage", () => {
  assert.equal(classifyWork(facts).classification, "ORDINARY")
  assert.equal(
    classifyWork({ ...facts, eligibility: "UNCONFIRMED" }).classification,
    "ELIGIBILITY_REVIEW_REQUIRED",
  )
  assert.equal(
    classifyWork({ ...facts, legallyConfirmed: false }).classification,
    "ELIGIBILITY_REVIEW_REQUIRED",
  )
  assert.equal(
    classifyWork({ ...facts, eligibility: "INELIGIBLE" }).classification,
    "INELIGIBLE",
  )
  assert.equal(
    classifyWork({ ...facts, isWorkingDay: null }).classification,
    "SCHEDULE_CLASSIFICATION_UNAVAILABLE",
  )
  assert.equal(
    classifyWork({ ...facts, holidayCoverageConfirmed: false }).classification,
    "HOLIDAY_COVERAGE_UNCONFIRMED",
  )
})

test("classifies supported holidays and rest days without guessing conflicts", () => {
  assert.equal(
    classifyWork({ ...facts, isWorkingDay: false }).classification,
    "REST_DAY",
  )
  assert.equal(
    classifyWork({ ...facts, holidays: [holiday("1", "REGULAR")] })
      .classification,
    "REGULAR_HOLIDAY",
  )
  assert.equal(
    classifyWork({
      ...facts,
      isWorkingDay: false,
      holidays: [holiday("1", "REGULAR")],
    }).classification,
    "REGULAR_HOLIDAY_REST",
  )
  assert.equal(
    classifyWork({
      ...facts,
      isWorkingDay: false,
      holidays: [holiday("1", "SPECIAL_NON_WORKING")],
    }).classification,
    "SPECIAL_DAY_REST",
  )
  assert.equal(
    classifyWork({ ...facts, holidays: [holiday("1", "SPECIAL_WORKING")] })
      .classification,
    "SPECIAL_WORKING_DAY",
  )
  assert.equal(
    classifyWork({
      ...facts,
      holidays: [holiday("1", "REGULAR"), holiday("2", "REGULAR")],
    }).classification,
    "DOUBLE_REGULAR",
  )
  assert.equal(
    classifyWork({
      ...facts,
      holidays: [holiday("1", "REGULAR"), holiday("2", "SPECIAL_NON_WORKING")],
    }).classification,
    "HOLIDAY_CLASSIFICATION_CONFLICT",
  )
  assert.equal(
    classifyWork({
      ...facts,
      holidays: [holiday("1", "REGULAR"), holiday("1", "REGULAR")],
    }).classification,
    "HOLIDAY_CLASSIFICATION_CONFLICT",
  )
})

test("splits an overnight interval at the holiday's local midnight", async () => {
  const result = await classifyWorkInterval(
    new Date("2026-12-24T15:00:00Z"),
    new Date("2026-12-24T18:00:00Z"),
    "Asia/Manila",
    async (day) => ({
      ...facts,
      holidays: day === "2026-12-25" ? [holiday("1", "REGULAR")] : [],
    }),
  )
  assert.deepEqual(
    result.map((segment) => [
      segment.workDate,
      segment.start.toISOString(),
      segment.end.toISOString(),
      segment.classification,
    ]),
    [
      [
        "2026-12-24",
        "2026-12-24T15:00:00.000Z",
        "2026-12-24T16:00:00.000Z",
        "ORDINARY",
      ],
      [
        "2026-12-25",
        "2026-12-24T16:00:00.000Z",
        "2026-12-24T18:00:00.000Z",
        "REGULAR_HOLIDAY",
      ],
    ],
  )
})
