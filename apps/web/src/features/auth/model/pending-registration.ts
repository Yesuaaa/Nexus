/**
 * The sign-up this tab is waiting to verify. Switching to a mail app can reload
 * the tab, and the API sends no second code for a minute, so the code already
 * in the inbox has to stay usable. Never holds the password.
 */
export type PendingRegistration = {
  challengeId: string
  firstName: string
  lastName: string
  contactNumber?: string
  email: string
  sentAt: number
}

const storageKey = "nexus.auth.pending-registration"
/** How long the API accepts an emailed code. */
const codeLifetime = 15 * 60_000
/**
 * The API waits a minute between emails. The extra seconds cover a reset email
 * it is still preparing when it answers.
 */
export const emailCooldown = 65_000

export function readPendingRegistration(
  storage: Pick<Storage, "getItem">,
  now = Date.now(),
): PendingRegistration | null {
  try {
    const value: unknown = JSON.parse(storage.getItem(storageKey) ?? "null")
    if (typeof value !== "object" || value === null) return null
    const saved = value as Record<keyof PendingRegistration, unknown>
    const { challengeId, firstName, lastName, contactNumber, email, sentAt } =
      saved
    if (
      typeof challengeId !== "string" ||
      typeof firstName !== "string" ||
      typeof lastName !== "string" ||
      (contactNumber !== undefined && typeof contactNumber !== "string") ||
      typeof email !== "string" ||
      typeof sentAt !== "number" ||
      now - sentAt >= codeLifetime
    )
      return null
    return {
      challengeId,
      firstName,
      lastName,
      ...(contactNumber !== undefined && { contactNumber }),
      email,
      sentAt,
    }
  } catch {
    return null
  }
}

export function writePendingRegistration(
  storage: Pick<Storage, "setItem">,
  pending: PendingRegistration,
) {
  try {
    storage.setItem(storageKey, JSON.stringify(pending))
  } catch {
    // The code step still works while this page stays open.
  }
}

export function clearPendingRegistration(storage: Pick<Storage, "removeItem">) {
  try {
    storage.removeItem(storageKey)
  } catch {
    // Nothing was stored.
  }
}

/** Emails compare as the API stores them: trimmed and in lower case. */
export function sameEmail(left: string, right: string) {
  return left.trim().toLowerCase() === right.trim().toLowerCase()
}

/** Whole seconds until another email may be requested. */
export function cooldownSeconds(sentAt: number, now = Date.now()) {
  return Math.max(0, Math.ceil((sentAt + emailCooldown - now) / 1000))
}
