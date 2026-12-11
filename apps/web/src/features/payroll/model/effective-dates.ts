function dayAfter(value: string) {
  const [year, month, day] = value.split("-").map(Number)
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10)
}

/**
 * Earliest date a new effective-dated version may start. Later versions follow
 * the latest one and never start in the past; a first version may go back to
 * `firstFrom`, because there is no earlier pay to change.
 */
export function earliestEffectiveDate({
  latestStart,
  today,
  firstFrom,
}: {
  latestStart: string | undefined
  today: string
  firstFrom?: string | null
}) {
  if (!latestStart) return firstFrom && firstFrom < today ? firstFrom : today
  const next = dayAfter(latestStart)
  return next > today ? next : today
}
