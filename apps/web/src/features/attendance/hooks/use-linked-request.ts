"use client"

import { usePathname, useSearchParams } from "next/navigation"
import { useState } from "react"

/** Tracks the request a notification opened, until the reader goes back to the full list. */
export function useLinkedRequest(requestId: string | undefined) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const linkedId =
    requestId && searchParams.get("request") === requestId
      ? requestId
      : undefined
  const [linkedOpen, setLinkedOpen] = useState(true)
  const [openedLink, setOpenedLink] = useState(linkedId)
  // Following the same link again opens its details again.
  if (openedLink !== linkedId) {
    setOpenedLink(linkedId)
    setLinkedOpen(true)
  }
  function clearLink() {
    if (linkedId) window.history.replaceState(null, "", pathname)
  }
  return { linkedId, linkedOpen, setLinkedOpen, clearLink }
}
