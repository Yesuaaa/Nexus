import type { Appearance } from "../api/settings-api.ts"

export const PORTAL_APPEARANCE_KEY = "nexus.portal.appearance"
const AUTH_TOKEN_KEY = "nexus.auth.token"

export function readCachedAppearance(): Appearance | null {
  try {
    const token = sessionStorage.getItem(AUTH_TOKEN_KEY)
    if (!token || !token.trim()) return null
    const value = sessionStorage.getItem(PORTAL_APPEARANCE_KEY)
    return value === "dark" || value === "light" ? value : null
  } catch {
    return null
  }
}

export function writeCachedAppearance(appearance: Appearance): void {
  try {
    const token = sessionStorage.getItem(AUTH_TOKEN_KEY)
    if (!token || !token.trim()) return
    sessionStorage.setItem(PORTAL_APPEARANCE_KEY, appearance)
  } catch {
    // Blocked storage degrades gracefully to in-memory state.
  }
}

export function clearCachedAppearance(): void {
  try {
    sessionStorage.removeItem(PORTAL_APPEARANCE_KEY)
  } catch {
    // Blocked storage holds no cached value to clear.
  }
}
