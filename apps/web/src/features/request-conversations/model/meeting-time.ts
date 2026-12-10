/** A moment as a `datetime-local` value on the clocks of `timeZone`. */
export function meetingInputValue(value: string | Date, timeZone: string) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(new Date(value))
    .replace(" ", "T")
}

/**
 * Reads a `datetime-local` value on the clocks of `timeZone`. Returns null for
 * a time the clocks skip, and the first one when they repeat an hour.
 */
export function meetingStart(value: string, timeZone: string): Date | null {
  const wall = Date.parse(`${value}Z`)
  if (!Number.isFinite(wall)) return null
  const day = 86_400_000
  // A clock change that day falls between these, so both offsets are tried.
  for (const sample of [wall - day, wall + day]) {
    const offset =
      Date.parse(`${meetingInputValue(new Date(sample), timeZone)}Z`) - sample
    const start = new Date(wall - offset)
    if (meetingInputValue(start, timeZone) === value) return start
  }
  return null
}

/** The same, as the ISO text the API takes; empty when there is no such time. */
export function meetingIso(value: unknown, timeZone: string) {
  return meetingStart(String(value), timeZone)?.toISOString() ?? ""
}
