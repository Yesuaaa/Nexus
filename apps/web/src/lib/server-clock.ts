let offset = 0

/** Notes how far the device clock is from the server, from a `Date` header. */
export function syncServerClock(date: string | null) {
  const serverTime = Date.parse(date ?? "")
  if (Number.isFinite(serverTime)) offset = serverTime - Date.now()
}

/** Current server time, for limits the API enforces. Device time until known. */
export function serverNow() {
  return Date.now() + offset
}
