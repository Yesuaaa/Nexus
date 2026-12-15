export const TABLE_FEEDBACK_MS = 150
export const TABLE_LAYOUT_MS = 200
export const TABLE_EXPAND_MS = 220
export const TABLE_EASE_OUT = [0.2, 0, 0, 1] as const

/** List view keys keep the page number last, after the query and filters. */
export function isTablePageChange(previous: string, next: string): boolean {
  try {
    const before: unknown = JSON.parse(previous)
    const after: unknown = JSON.parse(next)
    if (!Array.isArray(before) || !Array.isArray(after)) return false
    const beforePage: unknown = before.at(-1)
    const afterPage: unknown = after.at(-1)
    return (
      typeof beforePage === "number" &&
      typeof afterPage === "number" &&
      beforePage !== afterPage &&
      JSON.stringify(before.slice(0, -1)) === JSON.stringify(after.slice(0, -1))
    )
  } catch {
    return false
  }
}

export type TableRecordChange = {
  id: string
  kind: "insert" | "update" | "remove"
}
