"use client"

import { useState, type MouseEvent } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { getCurrentAccount, getToken } from "@/features/auth/api/auth-api"
import { landingPathForRole } from "@/features/auth/model/auth-portal"

export function NotFoundHomeLink() {
  const router = useRouter()
  const [checkingSession, setCheckingSession] = useState(false)

  async function goHome(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      !getToken()?.trim()
    )
      return

    event.preventDefault()
    if (checkingSession) return

    setCheckingSession(true)
    try {
      const { user } = await getCurrentAccount()
      router.push(landingPathForRole(user.role))
    } catch {
      // An unavailable account endpoint can be retried by the portal loader.
      router.push(getToken()?.trim() ? "/dashboard" : "/")
    } finally {
      setCheckingSession(false)
    }
  }

  return (
    <Button
      asChild
      variant="brand"
      size="sm"
      className="rounded-lg px-4 text-[11px] font-semibold"
    >
      <a href="/" onClick={goHome} aria-busy={checkingSession}>
        Go home
      </a>
    </Button>
  )
}
