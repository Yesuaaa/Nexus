import type { Prisma } from "../../generated/prisma/client.js"
import { getPrisma } from "../../lib/db.js"
import { AuthError } from "./auth.service.js"

export type SettingsPreferences = {
  timeZone: string
  dateFormat: "MM/DD/YYYY" | "DD/MM/YYYY" | "YYYY-MM-DD"
  timeFormat: "12h" | "24h"
  workflowNotifications: boolean
}
export const defaultPreferences: SettingsPreferences = {
  timeZone: "Asia/Manila",
  dateFormat: "MM/DD/YYYY",
  timeFormat: "12h",
  workflowNotifications: true,
}
type Appearance = "light" | "dark"

export function readPreferences(
  value: Prisma.JsonValue,
): SettingsPreferences & { appearance: Appearance } {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return { ...defaultPreferences, appearance: "light" }
  const { appearance: storedAppearance, ...preferences } = value
  delete preferences.profileAbout
  const appearance = storedAppearance === "dark" ? "dark" : "light"
  try {
    return {
      ...validatePreferences({ ...defaultPreferences, ...preferences }),
      appearance,
    }
  } catch {
    return { ...defaultPreferences, appearance }
  }
}
export function validatePreferences(value: unknown): SettingsPreferences {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new AuthError(400, "Provide valid preferences")
  const record = value as Record<string, unknown>
  if (
    Object.keys(record).some(
      (key) => !Object.hasOwn(defaultPreferences, key),
    ) ||
    typeof record.timeZone !== "string" ||
    record.timeZone.length > 100 ||
    typeof record.dateFormat !== "string" ||
    !["MM/DD/YYYY", "DD/MM/YYYY", "YYYY-MM-DD"].includes(record.dateFormat) ||
    typeof record.timeFormat !== "string" ||
    !["12h", "24h"].includes(record.timeFormat) ||
    typeof record.workflowNotifications !== "boolean"
  )
    throw new AuthError(400, "Provide valid preferences")
  try {
    new Intl.DateTimeFormat("en", { timeZone: record.timeZone })
  } catch {
    throw new AuthError(400, "Choose a valid time zone")
  }
  return record as SettingsPreferences
}
export async function updateSettings(userId: string, value: unknown) {
  let patch: SettingsPreferences | { appearance: Appearance }
  if (
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === 1 &&
    Object.hasOwn(value, "appearance")
  ) {
    const { appearance } = value as { appearance: unknown }
    if (appearance !== "light" && appearance !== "dark")
      throw new AuthError(400, "Choose light or dark appearance")
    patch = { appearance }
  } else {
    patch = validatePreferences(value)
  }

  // Merge independent settings writes in a single row update.
  const [row] = await getPrisma()!.$queryRaw<{ settings: Prisma.JsonValue }[]>`
    UPDATE "User"
    SET "settings" = (
      CASE WHEN jsonb_typeof("settings") = 'object' THEN "settings" ELSE '{}'::jsonb END
    ) || ${JSON.stringify(patch)}::jsonb,
    "updatedAt" = CURRENT_TIMESTAMP
    WHERE "id" = ${userId}
    RETURNING "settings"
  `
  if (!row) throw new AuthError(404, "Account not found")
  return readPreferences(row.settings)
}

export function deviceName(agent: string | null) {
  if (!agent) return "Unknown device"
  const system = /Android/i.test(agent)
    ? "Android"
    : /iPhone|iPad/i.test(agent)
      ? "iOS"
      : /Windows/i.test(agent)
        ? "Windows"
        : /Macintosh/i.test(agent)
          ? "Mac"
          : /Linux/i.test(agent)
            ? "Linux"
            : "Device"
  const browser = /Edg\//.test(agent)
    ? "Edge"
    : /Firefox\//.test(agent)
      ? "Firefox"
      : /Chrome\//.test(agent)
        ? "Chrome"
        : /Safari\//.test(agent)
          ? "Safari"
          : "Browser"
  return system + " · " + browser
}
export async function getSettings(userId: string, sessionId: string) {
  const prisma = getPrisma()!
  const [user, sessions] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { settings: true },
    }),
    prisma.session.findMany({
      where: { userId, expiresAt: { gt: new Date() } },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      select: {
        id: true,
        userAgent: true,
        approximateLocation: true,
        createdAt: true,
        lastActiveAt: true,
      },
    }),
  ])
  return {
    preferences: readPreferences(user.settings),
    sessions: sessions.map(
      ({ userAgent, approximateLocation, ...session }) => ({
        ...session,
        device: deviceName(userAgent),
        location: approximateLocation,
        current: session.id === sessionId,
      }),
    ),
  }
}
