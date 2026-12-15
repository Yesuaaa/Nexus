import {
  canAccessRoute,
  findRoutePolicy,
} from "../../workspaces/model/route-policy.ts"
import type { Account } from "./types"

// Kept for this tab only, like the session itself. It holds a page address,
// never a token.
const returnPathKey = "nexus.auth.returnPath"
// Which sign-in page this tab last used. Both portals share some pages.
const loginPathKey = "nexus.auth.loginPath"
const localOrigin = "https://portal.invalid"

const anyClient: Account = {
  id: "",
  email: "",
  fullName: null,
  contactNumber: null,
  role: "USER",
  isActive: true,
  permissions: [],
  createdAt: "",
}

/** Where to sign in for a page when nobody's role is known yet. */
export function loginPathForRoute(
  pathname: string,
): "/login" | "/internal/login" {
  if (findRoutePolicy(pathname) && !canAccessRoute(anyClient, pathname))
    return "/internal/login"
  try {
    return sessionStorage.getItem(loginPathKey) === "/internal/login"
      ? "/internal/login"
      : "/login"
  } catch {
    return "/login"
  }
}

/** Remembers the sign-in page of the account that is using this tab. */
export function saveLoginPath(path: "/login" | "/internal/login") {
  try {
    sessionStorage.setItem(loginPathKey, path)
  } catch {
    // Without storage, the page itself decides.
  }
}

/**
 * The saved page if this account may open it, otherwise null. Only a path
 * inside this app that the route policy allows is accepted, so a tampered
 * value can't send anyone to another site.
 */
export function allowedReturnPath(
  account: Account,
  path: unknown,
): string | null {
  if (typeof path !== "string" || !/^\/(?![/\\])/.test(path)) return null
  let url: URL
  try {
    url = new URL(path, localOrigin)
  } catch {
    return null
  }
  return url.origin === localOrigin && canAccessRoute(account, url.pathname)
    ? `${url.pathname}${url.search}`
    : null
}

/** Remembers the page a signed-out person asked for. */
export function saveReturnPath(path: string, accountId: string | null) {
  try {
    sessionStorage.setItem(returnPathKey, JSON.stringify({ path, accountId }))
  } catch {
    // Without storage, sign-in simply opens the usual start page.
  }
}

/**
 * Reads and forgets the saved page. When the page belonged to a known
 * account, only that account returns to it: the next person to sign in on a
 * shared tab starts at their own start page.
 */
export function takeReturnPath(account: Account): string | null {
  try {
    const saved: unknown = JSON.parse(
      sessionStorage.getItem(returnPathKey) ?? "null",
    )
    sessionStorage.removeItem(returnPathKey)
    if (typeof saved !== "object" || saved === null || !("path" in saved))
      return null
    const owner = "accountId" in saved ? saved.accountId : null
    return owner === null || owner === account.id
      ? allowedReturnPath(account, saved.path)
      : null
  } catch {
    return null
  }
}
