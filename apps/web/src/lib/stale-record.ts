import { ApiError } from "@/features/auth/api/auth-api"

/** Shown after the form loaded the latest values and kept the person's edits. */
export const staleRecordMessage =
  "Someone else changed this record while you were editing it. Your changes are still here and the other fields now show the latest details. Review them and save again."

/** The API refused a save made from an out-of-date copy of the record. */
export function isStaleRecordError(reason: unknown): boolean {
  return reason instanceof ApiError && reason.code === "STALE_RECORD"
}
