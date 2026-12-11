import { attendanceWorkDate } from "../attendance/attendance.validation.js"

export type WorkHoliday = {
  id: string
  name?: string
  revisionId?: string
  source?: string
  scope?: string
  locationCode?: string
  classification:
    | "REGULAR"
    | "SPECIAL_NON_WORKING"
    | "SPECIAL_WORKING"
    | "DOUBLE_REGULAR"
    | "OTHER"
}

export type WorkClassificationInput = {
  eligibility: "ELIGIBLE" | "INELIGIBLE" | "UNCONFIRMED"
  legallyConfirmed: boolean
  isWorkingDay: boolean | null
  holidayCoverageConfirmed: boolean
  holidayCoverageId?: string | null
  holidayCoverageSource?: string | null
  holidays: WorkHoliday[]
}

/** Resolve only supplied, confirmed facts. No compensation or multiplier is computed. */
export function classifyWork(input: WorkClassificationInput) {
  const restDay = input.isWorkingDay === null ? null : !input.isWorkingDay
  const base = {
    restDay,
    eligibility: input.eligibility,
    holidays: input.holidays,
    holidayCoverageId: input.holidayCoverageId ?? null,
    holidayCoverageSource: input.holidayCoverageSource ?? null,
  }
  if (!input.legallyConfirmed || input.eligibility === "UNCONFIRMED")
    return { ...base, classification: "ELIGIBILITY_REVIEW_REQUIRED" as const }
  if (input.eligibility === "INELIGIBLE")
    return { ...base, classification: "INELIGIBLE" as const }
  if (restDay === null)
    return {
      ...base,
      classification: "SCHEDULE_CLASSIFICATION_UNAVAILABLE" as const,
    }
  if (!input.holidayCoverageConfirmed)
    return { ...base, classification: "HOLIDAY_COVERAGE_UNCONFIRMED" as const }
  const kinds = input.holidays.map((holiday) => holiday.classification)
  let classification: string
  if (kinds.length === 0) classification = restDay ? "REST_DAY" : "ORDINARY"
  else if (kinds.length === 1 && kinds[0] === "SPECIAL_WORKING")
    classification = "SPECIAL_WORKING_DAY"
  else if (kinds.length === 1 && kinds[0] === "SPECIAL_NON_WORKING")
    classification = restDay ? "SPECIAL_DAY_REST" : "SPECIAL_DAY"
  else if (kinds.length === 1 && kinds[0] === "REGULAR")
    classification = restDay ? "REGULAR_HOLIDAY_REST" : "REGULAR_HOLIDAY"
  else if (
    (kinds.length === 1 && kinds[0] === "DOUBLE_REGULAR") ||
    (kinds.length === 2 &&
      kinds.every((kind) => kind === "REGULAR") &&
      new Set(input.holidays.map((holiday) => holiday.id)).size === 2)
  )
    classification = restDay ? "DOUBLE_REGULAR_REST" : "DOUBLE_REGULAR"
  else classification = "HOLIDAY_CLASSIFICATION_CONFLICT"
  return { ...base, classification }
}

/** Split a real interval at local date boundaries, including time zones with DST. */
export async function classifyWorkInterval(
  start: Date,
  end: Date,
  timeZone: string,
  factsForDate: (date: string) => Promise<WorkClassificationInput>,
) {
  if (
    !Number.isFinite(start.getTime()) ||
    !Number.isFinite(end.getTime()) ||
    start >= end
  )
    throw new RangeError(
      "The work interval must have a valid start before its end",
    )
  const segments = []
  let cursor = start.getTime()
  const limit = end.getTime()
  while (cursor < limit) {
    const workDate = attendanceWorkDate(new Date(cursor), timeZone)
    let boundary = limit
    if (attendanceWorkDate(new Date(limit - 1), timeZone) !== workDate) {
      let low = cursor + 1
      let high = limit
      while (low < high) {
        const middle = Math.floor((low + high) / 2)
        if (attendanceWorkDate(new Date(middle), timeZone) === workDate)
          low = middle + 1
        else high = middle
      }
      boundary = low
    }
    segments.push({
      start: new Date(cursor),
      end: new Date(boundary),
      workDate,
      ...classifyWork(await factsForDate(workDate)),
    })
    cursor = boundary
  }
  return segments
}
