"use client"

import { useState, useSyncExternalStore, type ReactNode } from "react"
import { ConverynPageLoader } from "@/features/auth/components/auth-loader"

let introCompleted = false

function subscribe() {
  return () => {}
}

function loaderPhase() {
  const [navigation] = performance.getEntriesByType("navigation")
  const shouldShow =
    !introCompleted &&
    navigation instanceof PerformanceNavigationTiming &&
    navigation.type === "navigate" &&
    new URL(navigation.name).pathname === "/"
  return shouldShow ? "playing" : "hidden"
}

export function LandingLoader({ children }: { children: ReactNode }) {
  const [exited, setExited] = useState(false)
  const phase = useSyncExternalStore<"pending" | "playing" | "hidden">(
    subscribe,
    loaderPhase,
    () => "pending",
  )
  const showLoader = phase !== "hidden" && !exited

  return (
    <>
      <div className="contents" inert={phase === "playing" && !exited}>
        {children}
      </div>
      {showLoader && (
        <div className="contents [@media(scripting:none)]:hidden [html[data-skip-landing-intro]_&]:hidden">
          <ConverynPageLoader
            onExited={() => {
              introCompleted = true
              setExited(true)
            }}
          />
        </div>
      )}
    </>
  )
}
