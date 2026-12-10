import { apiUrl } from "../../../lib/api-url.ts"
import { clearServiceDrafts } from "../../services/model/service-draft.ts"
import { syncServerClock } from "../../../lib/server-clock.ts"
import { clearConversationDrafts } from "../../request-conversations/model/conversation-drafts.ts"
import { clearCachedAppearance } from "../../settings/model/appearance-storage.ts"
import { canSignInToPortal } from "../model/auth-portal.ts"
import type { Account, AuthPortal, RegistrationData } from "../model/types"

type TokenResult = { token: string; refreshToken: string; expiresIn: number }
type AuthResult = TokenResult & { user: Account }

const tokenKey = "nexus.auth.token"
const refreshKey = "nexus.auth.refreshToken"
let refreshFlight: { token: string; promise: Promise<void> } | null = null
let sessionVersion = 0

export class ApiError extends Error {
  readonly status: number
  readonly code?: string

  constructor(message: string, status: number, code?: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export class PortalAccessError extends Error {
  readonly portal: AuthPortal

  constructor(portal: AuthPortal) {
    super("This account cannot use the selected sign-in portal.")
    this.portal = portal
  }
}

export function getToken(): string | null {
  try {
    return sessionStorage.getItem(tokenKey)
  } catch {
    return null
  }
}

function clearAccountData() {
  clearCachedAppearance()
  clearConversationDrafts()
}

export function clearToken() {
  sessionVersion += 1
  try {
    sessionStorage.removeItem(tokenKey)
    sessionStorage.removeItem(refreshKey)
  } catch {
    // A blocked storage API cannot hold a session to clear.
  }
  clearAccountData()
}

function storeTokens(result: TokenResult) {
  if (!validTokenResult(result))
    throw new ApiError(
      "Invalid authentication response. Please try again.",
      502,
    )
  try {
    sessionStorage.setItem(tokenKey, result.token)
    if (result.refreshToken)
      sessionStorage.setItem(refreshKey, result.refreshToken)
    else sessionStorage.removeItem(refreshKey)
  } catch (error) {
    clearToken()
    throw error
  }
}

function validTokenResult(result: unknown): result is TokenResult {
  if (!result || typeof result !== "object") return false
  return (
    "token" in result &&
    typeof result.token === "string" &&
    Boolean(result.token.trim()) &&
    "refreshToken" in result &&
    typeof result.refreshToken === "string" &&
    Boolean(result.refreshToken.trim()) &&
    "expiresIn" in result &&
    typeof result.expiresIn === "number" &&
    Number.isFinite(result.expiresIn) &&
    result.expiresIn > 0
  )
}

function assertAuthResult(result: unknown): asserts result is AuthResult {
  if (
    !validTokenResult(result) ||
    !("user" in result) ||
    !result.user ||
    typeof result.user !== "object" ||
    Array.isArray(result.user)
  )
    throw new ApiError(
      "Invalid authentication response. Please try again.",
      502,
    )
}

async function responseError(response: Response) {
  const payload: unknown = await response.json().catch(() => null)
  const body = payload && typeof payload === "object" ? payload : {}
  const message =
    "error" in body && typeof body.error === "string"
      ? body.error
      : "Something went wrong. Please try again."
  const code =
    "code" in body && typeof body.code === "string" ? body.code : undefined
  return new ApiError(message, response.status, code)
}

async function refreshSession(version: number) {
  const refreshToken = sessionStorage.getItem(refreshKey)
  if (!refreshToken) {
    clearToken()
    throw new ApiError("Your session has expired. Please sign in again.", 401)
  }
  if (refreshFlight?.token === refreshToken) return refreshFlight.promise
  const promise = (async () => {
    const response = await fetch(apiUrl("/api/auth/refresh"), {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    })
    if (sessionVersion !== version)
      throw new ApiError("Session changed. Please try again.", 409)
    if (!response.ok) {
      const error = await responseError(response)
      if (sessionVersion !== version)
        throw new ApiError("Session changed. Please try again.", 409)
      if (
        response.status === 401 &&
        sessionStorage.getItem(refreshKey) === refreshToken
      )
        clearToken()
      throw error
    }
    const result: unknown = await response.json()
    if (sessionVersion !== version)
      throw new ApiError("Session changed. Please try again.", 409)
    if (!validTokenResult(result))
      throw new ApiError("Unable to renew your session. Please try again.", 502)
    // An in-flight refresh must not restore a signed-out or replaced session.
    if (sessionStorage.getItem(refreshKey) !== refreshToken)
      throw new ApiError("Session changed. Please try again.", 409)
    storeTokens(result)
  })()
  refreshFlight = { token: refreshToken, promise }
  try {
    await promise
  } finally {
    if (refreshFlight?.promise === promise) refreshFlight = null
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  retried = false,
  rawResponse = false,
): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json")
  }
  const token = getToken()
  const version = sessionVersion
  const credentialRequest = [
    "/api/auth/login",
    "/api/auth/register",
    "/api/auth/refresh",
  ].includes(path)
  const accountRecoveryRequest =
    path === "/api/auth/forgot-password" || path === "/api/auth/reset-password"
  const managedToken =
    !credentialRequest &&
    !accountRecoveryRequest &&
    !headers.has("Authorization")
  const assertCurrentSession = () => {
    if ((managedToken || credentialRequest) && sessionVersion !== version) {
      throw new ApiError("Session changed. Please try again.", 409)
    }
  }
  if (token && managedToken) {
    headers.set("Authorization", `Bearer ${token}`)
  }

  const response = await fetch(apiUrl(path), {
    ...options,
    cache: "no-store",
    headers,
  })
  syncServerClock(response.headers.get("Date"))
  assertCurrentSession()

  if (!response.ok) {
    const error = await responseError(response)
    assertCurrentSession()
    if (response.status === 401 && managedToken && token) {
      if (!retried && error.code === "ACCESS_TOKEN_EXPIRED") {
        if (getToken() === token) await refreshSession(version)
        if (sessionVersion !== version)
          throw new ApiError("Session changed. Please try again.", 409)
        if (getToken()) return request<T>(path, options, true, rawResponse)
      }
      if (getToken() === token) clearToken()
    }
    throw error
  }

  if (rawResponse) return response as T
  const result = response.status === 204 ? undefined : await response.json()
  assertCurrentSession()
  return result as T
}

export { request as apiRequest }

// Streaming fetch shares the same session checks and access-token renewal.
export function apiStreamRequest(path: string, options: RequestInit = {}) {
  return request<Response>(path, options, false, true)
}

export async function downloadAuthenticatedFile(
  path: string,
  fileName: string,
) {
  const response = await apiStreamRequest(path)
  const url = URL.createObjectURL(await response.blob())
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = fileName
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function signIn(
  email: string,
  password: string,
): Promise<Account> {
  const version = ++sessionVersion
  const result = await request<unknown>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  })
  if (sessionVersion !== version)
    throw new ApiError("Session changed. Please try again.", 409)
  assertAuthResult(result)
  clearAccountData()
  storeTokens(result)
  return result.user
}

export async function signInToPortal(
  email: string,
  password: string,
  portal: AuthPortal,
): Promise<Account> {
  const account = await signIn(email, password)
  if (canSignInToPortal(account.role, portal)) return account

  // The shared API authenticates credentials before the client knows the role.
  // Revoke a session created through the wrong portal.
  await signOut()
  throw new PortalAccessError(portal)
}

export async function register(
  data: RegistrationData & { challengeId?: string; verificationCode?: string },
): Promise<Account | { challengeId: string }> {
  const version = ++sessionVersion
  const response = await request<Response>(
    "/api/auth/register",
    { method: "POST", body: JSON.stringify(data) },
    false,
    true,
  )
  const result: unknown = await response.json()
  if (sessionVersion !== version)
    throw new ApiError("Session changed. Please try again.", 409)
  if (response.status === 202) {
    if (
      result &&
      typeof result === "object" &&
      "challengeId" in result &&
      typeof result.challengeId === "string" &&
      result.challengeId
    )
      return { challengeId: result.challengeId }
    throw new ApiError(
      "Invalid authentication response. Please try again.",
      502,
    )
  }
  assertAuthResult(result)
  clearAccountData()
  storeTokens(result)
  return result.user
}

export function requestPasswordReset(email: string): Promise<void> {
  return request("/api/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  })
}

export function resetPassword(
  token: string,
  newPassword: string,
): Promise<void> {
  return request("/api/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ token, newPassword }),
  })
}

export function getCurrentAccount(): Promise<{ user: Account }> {
  return request("/api/auth/me")
}

/**
 * Always removes this tab's tokens, even when the API can't be reached.
 * Returns false when the server session may still be active.
 */
export async function signOut(): Promise<boolean> {
  let ended = true
  if (getToken()) {
    try {
      await request<void>("/api/auth/logout", {
        method: "POST",
        signal: AbortSignal.timeout(10_000),
      })
    } catch (error) {
      // Another request may see the ended session first and clear the tokens.
      ended = (error instanceof ApiError && error.status === 401) || !getToken()
    }
  }
  clearToken()
  try {
    clearServiceDrafts(sessionStorage)
  } catch {
    // A blocked storage API cannot hold a draft to clear.
  }
  return ended
}
