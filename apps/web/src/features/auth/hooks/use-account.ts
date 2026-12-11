import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ApiError,
  clearToken,
  getCurrentAccount,
  getToken,
} from "../api/auth-api"
import { watchVisibleRefresh } from "@/lib/visible-refresh"
import { loginPathForRole } from "../model/auth-portal"
import {
  loginPathForRoute,
  saveLoginPath,
  saveReturnPath,
} from "../model/return-path"
import type { Account } from "../model/types"
export function useAccount() {
  const router = useRouter()
  const [account, setAccount] = useState<Account | null>(null)
  const [hasLoadError, setHasLoadError] = useState(false)
  useEffect(() => {
    let active = true,
      inFlight = false,
      loaded = false,
      revoked = false
    let owner: Account | null = null
    const revoke = () => {
      if (!active || revoked) return
      revoked = true
      clearToken()
      setAccount(null)
      const { pathname, search } = window.location
      saveReturnPath(`${pathname}${search}`, owner?.id ?? null)
      router.replace(
        owner ? loginPathForRole(owner.role) : loginPathForRoute(pathname),
      )
    }
    const refresh = async () => {
      if (!active || revoked || inFlight) return
      if (!getToken()) {
        revoke()
        return
      }
      inFlight = true
      try {
        const { user } = await getCurrentAccount()
        if (active && !revoked) {
          owner = user
          saveLoginPath(loginPathForRole(user.role))
          // Polling must still observe every account/permission change, without
          // replacing the context value when the server payload is unchanged.
          setAccount((previous) =>
            JSON.stringify(previous) === JSON.stringify(user) ? previous : user,
          )
          setHasLoadError(false)
          if (!loaded) {
            loaded = true
          }
        }
      } catch (reason) {
        if (!active) return
        if (
          (reason instanceof ApiError && reason.status === 401) ||
          !getToken()
        ) {
          revoke()
        } else if (!loaded) {
          setHasLoadError(true)
        }
      } finally {
        inFlight = false
      }
    }
    void refresh()
    const stop = watchVisibleRefresh(() => void refresh())
    const accountUpdated = () => void refresh()
    window.addEventListener("nexus:account-updated", accountUpdated)
    return () => {
      active = false
      stop()
      window.removeEventListener("nexus:account-updated", accountUpdated)
    }
  }, [router])
  return { account, hasLoadError }
}
