"use client"

import { useEffect, useEffectEvent } from "react"

const eventName = "nexus:data-changed"

/**
 * Tells every mounted list and resource that server data changed outside the
 * page's own forms (e.g. a change confirmed in Atlas), so they reload.
 */
export function announceDataChange() {
  window.dispatchEvent(new Event(eventName))
}

/** Runs `callback` on each announced data change; returns the cleanup. */
export function onDataChange(callback: () => void) {
  window.addEventListener(eventName, callback)
  return () => window.removeEventListener(eventName, callback)
}

/** Hook form of `onDataChange`; the latest `refresh` always runs. */
export function useDataChangeRefresh(refresh: () => void, enabled = true) {
  const latest = useEffectEvent(refresh)
  useEffect(() => {
    if (!enabled) return
    return onDataChange(() => latest())
  }, [enabled])
}
