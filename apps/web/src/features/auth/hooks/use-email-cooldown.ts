import { useCallback, useEffect, useState } from "react"
import { cooldownSeconds } from "../model/pending-registration"

/** Counts down to when the API will send this person another email. */
export function useEmailCooldown() {
  const [sentAt, setSentAt] = useState<number | null>(null)
  const [seconds, setSeconds] = useState(0)

  useEffect(() => {
    if (sentAt === null) return
    const timer = setInterval(() => {
      const left = cooldownSeconds(sentAt)
      setSeconds(left)
      if (left === 0) clearInterval(timer)
    }, 1000)
    return () => clearInterval(timer)
  }, [sentAt])

  /** Starts from now, or from when an earlier email was sent; returns that time. */
  const start = useCallback((sent = Date.now()) => {
    setSentAt(sent)
    setSeconds(cooldownSeconds(sent))
    return sent
  }, [])

  return { seconds, start }
}

/** A button label with the seconds left, e.g. "Send a new code (42s)". */
export function cooldownLabel(label: string, seconds: number) {
  return seconds > 0 ? `${label} (${seconds}s)` : label
}
