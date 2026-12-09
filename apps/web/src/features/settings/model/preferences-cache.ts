import type { Appearance, Preferences } from "../api/settings-api"

export type CachedPreferences = {
  preferences: Preferences
  appearance: Appearance
}

const dateFormats: readonly Preferences["dateFormat"][] = [
  "MM/DD/YYYY",
  "DD/MM/YYYY",
  "YYYY-MM-DD",
]
const timeFormats: readonly Preferences["timeFormat"][] = ["12h", "24h"]

export function preferencesCacheKey(accountId: string) {
  return "nexus.settings.preferences." + accountId
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isDateFormat(value: unknown): value is Preferences["dateFormat"] {
  return dateFormats.some((format) => format === value)
}

function isTimeFormat(value: unknown): value is Preferences["timeFormat"] {
  return timeFormats.some((format) => format === value)
}

function isTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || !value) return false
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value })
    return true
  } catch {
    return false
  }
}

/** Validates an untrusted cache entry; anything unexpected yields `null`. */
export function parseCachedPreferences(
  raw: string | null,
): CachedPreferences | null {
  if (!raw) return null
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isRecord(value) || !isRecord(value.preferences)) return null
  const { appearance, preferences } = value
  const { timeZone, dateFormat, timeFormat, workflowNotifications } =
    preferences
  if (
    (appearance !== "light" && appearance !== "dark") ||
    !isTimeZone(timeZone) ||
    !isDateFormat(dateFormat) ||
    !isTimeFormat(timeFormat) ||
    typeof workflowNotifications !== "boolean"
  )
    return null
  return {
    appearance,
    preferences: { timeZone, dateFormat, timeFormat, workflowNotifications },
  }
}

/** Last-known preferences for this tab, so the portal can render at once. */
export function readCachedPreferences(
  storage: Pick<Storage, "getItem"> | null,
  accountId: string,
): CachedPreferences | null {
  try {
    return parseCachedPreferences(
      storage?.getItem(preferencesCacheKey(accountId)) ?? null,
    )
  } catch {
    return null
  }
}

export function writeCachedPreferences(
  storage: Pick<Storage, "setItem"> | null,
  accountId: string,
  { appearance, preferences }: CachedPreferences,
) {
  try {
    storage?.setItem(
      preferencesCacheKey(accountId),
      JSON.stringify({
        appearance,
        preferences: {
          timeZone: preferences.timeZone,
          dateFormat: preferences.dateFormat,
          timeFormat: preferences.timeFormat,
          workflowNotifications: preferences.workflowNotifications,
        },
      }),
    )
  } catch {
    // The cache only avoids a theme flash; the server stays authoritative.
  }
}
