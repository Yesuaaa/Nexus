import { ApiError } from "./auth-api"
import type { AuthCopy } from "../content/auth-copy"
import type { AuthMode } from "../model/types"

export function requestErrorMessage(
  error: unknown,
  mode: AuthMode,
  copy: AuthCopy,
): string {
  if (error instanceof ApiError) {
    if (mode === "login" && error.status === 401) return copy.badCredentials
    if (mode === "register" && error.status === 409) return copy.emailRegistered
    if (error.status === 429)
      return mode === "register"
        ? copy.emailActionRateLimited
        : copy.rateLimited
    if (error.code === "REGISTRATION_UNAVAILABLE")
      return copy.registrationUnavailable
    if (error.status >= 500) return copy.serverError
    return copy.unknownError
  }
  if (error instanceof TypeError) return copy.networkError
  return copy.unknownError
}
