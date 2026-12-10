import assert from "node:assert/strict"

export async function readAllNotificationPages<Notice>(
  fetchPage: (query: string) => Promise<Response>,
) {
  const notifications: Notice[] = []
  const cursors = new Set<string>()
  let unreadCount: number
  let cursor: string | null = null

  do {
    const response = await fetchPage(
      cursor ? `?cursor=${encodeURIComponent(cursor)}` : "",
    )
    assert.equal(response.status, 200)
    const page = (await response.json()) as {
      notifications: Notice[]
      unreadCount: number
      nextCursor: string | null
    }
    notifications.push(...page.notifications)
    unreadCount = page.unreadCount
    cursor = page.nextCursor
    if (cursor) {
      assert.ok(!cursors.has(cursor), "Notification cursor must advance")
      cursors.add(cursor)
    }
  } while (cursor)

  return { notifications, unreadCount }
}
