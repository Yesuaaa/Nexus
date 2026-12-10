/** Formats a saved timestamp as its calendar date in Manila. */
export function formatPayrollTimestampDate(
  value: string | null | undefined,
): string {
  if (!value) return "—"
  return new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium",
    timeZone: "Asia/Manila",
  }).format(new Date(value))
}

/** Formats a date-only payroll value without shifting it across time zones. */
export function formatPayrollDate(value: string | null | undefined): string {
  if (!value) return "—"
  const [year, month, day] = value.slice(0, 10).split("-").map(Number)
  return new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)))
}
