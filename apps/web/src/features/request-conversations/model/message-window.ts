/** How long after sending the API lets a message be edited or unsent. */
export const editWindow = 15 * 60_000
export const unsendWindow = 2 * 60_000

/**
 * Whether a message may differ from the copy loaded at `checkedAt` (server
 * time). Once its editing window has passed, only the permanent removal of an
 * unsent message can still change it.
 */
export function mayHaveChanged(
  message: {
    createdAt: string
    deletedAt: string | null
    purgeAt: string | null
  },
  checkedAt: number,
  now: number,
) {
  if (message.deletedAt)
    return Boolean(message.purgeAt && Date.parse(message.purgeAt) <= now)
  // The extra minute covers edits still being saved when the copy was read.
  return Date.parse(message.createdAt) + editWindow + 60_000 >= checkedAt
}
