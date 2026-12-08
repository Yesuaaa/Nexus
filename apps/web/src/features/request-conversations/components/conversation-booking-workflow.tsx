"use client"

import { memo, useEffect, useRef } from "react"
import {
  useRequestWorkflow,
  type WorkflowControls,
} from "@/features/request-workflow/hooks/use-request-workflow"

// Keep one controller per booking so timeline actions never use the sidebar's booking.
export const ConversationBookingWorkflow = memo(
  function ConversationBookingWorkflow({
    bookingId,
    refreshKey,
    live,
    onChange,
  }: {
    bookingId: string
    refreshKey: string | number
    live: boolean
    onChange: (bookingId: string, controls: WorkflowControls) => void
  }) {
    const controls = useRequestWorkflow(bookingId, { live })
    const refresh = controls.refresh
    const lastRefreshKey = useRef(refreshKey)
    useEffect(() => {
      onChange(bookingId, controls)
    }, [bookingId, controls, onChange])
    useEffect(() => {
      if (lastRefreshKey.current === refreshKey) return
      lastRefreshKey.current = refreshKey
      const controller = new AbortController()
      void refresh(controller.signal)
      return () => controller.abort()
    }, [refreshKey, refresh])
    return null
  },
)
