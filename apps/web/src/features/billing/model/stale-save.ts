/**
 * Field values for a form whose save was refused as out of date: what the
 * person typed stays, and every field they left alone takes the latest value.
 */
export function keepTyped<T extends object>(typed: T, opened: T, latest: T): T {
  const next = { ...typed }
  for (const field of Object.keys(typed) as (keyof T)[])
    if (JSON.stringify(typed[field]) === JSON.stringify(opened[field]))
      next[field] = latest[field]
  return next
}

export const staleSaveMessage = (record: string) =>
  `Someone else changed this ${record}. What you typed is still here, and the other fields now show the latest details. Review them, then save again.`
