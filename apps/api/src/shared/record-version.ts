import { HttpError } from "./http-error.js"

/** Response code for a save made from an out-of-date copy of a record. */
export const STALE_RECORD_CODE = "STALE_RECORD"

/**
 * The optional `expectedUpdatedAt` of a save: the `updatedAt` of the copy the
 * person edited. Absent means the caller does not check for other changes.
 */
export function parseExpectedUpdatedAt(body: unknown): Date | undefined {
  const value =
    body && typeof body === "object"
      ? (body as Record<string, unknown>).expectedUpdatedAt
      : undefined
  if (value === undefined) return undefined
  const date = typeof value === "string" ? new Date(value) : null
  if (!date || Number.isNaN(date.getTime()))
    throw new HttpError(400, "Provide a valid record version")
  return date
}

/** Call with the locked record, so the version can't move before the save. */
export function assertRecordUnchanged(updatedAt: Date, expected?: Date) {
  if (expected && updatedAt.getTime() !== expected.getTime())
    throw new HttpError(
      409,
      "Someone else changed this record while you were editing it. Review the latest details and save again.",
      undefined,
      { code: STALE_RECORD_CODE },
    )
}
