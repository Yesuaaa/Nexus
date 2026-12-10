/**
 * Matches a search that has reached the URL against the searches typed so far
 * (oldest first). The search box must keep what the visitor is typing, and only
 * follow the URL when something else changed it, such as the Back button.
 */
export function settleSearch(typed: readonly string[], query: string) {
  const index = typed.indexOf(query)
  return index < 0
    ? { fromTyping: false, pending: [] }
    : { fromTyping: true, pending: typed.slice(index + 1) }
}

/** The last page of a listing; 1 when it is empty. */
export function lastPage(total: number, pageSize: number) {
  return Math.max(1, Math.ceil(total / pageSize))
}
