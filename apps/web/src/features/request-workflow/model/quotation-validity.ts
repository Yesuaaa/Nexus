const DAY_MS = 86_400_000

/** Same period the API gives a fixed-price quotation. */
export const QUOTATION_VALID_DAYS = 14

/**
 * The starting "Valid until" for a new quotation. A revision keeps the date
 * already agreed while the client still has at least a day to answer.
 */
export function defaultValidUntil(
  previous: string | undefined,
  now: number,
): Date {
  const kept = previous ? new Date(previous).getTime() : NaN
  return new Date(
    kept >= now + DAY_MS ? kept : now + QUOTATION_VALID_DAYS * DAY_MS,
  )
}
