"use client"

import {
  useCallback,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react"
import { easeInOut, motion, useMotionValue, useTransform } from "motion/react"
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
  const pageRef = useRef<HTMLDivElement>(null)
  const progress = useMotionValue(0)
  const scale = useTransform(progress, [0, 1], [0.985, 1], {
    ease: [easeInOut],
  })
  const opacity = useTransform(progress, [0, 1], [0.94, 1], {
    ease: [easeInOut],
  })
  const phase = useSyncExternalStore<"pending" | "playing" | "hidden">(
    subscribe,
    loaderPhase,
    () => "pending",
  )
  const showLoader = phase !== "hidden" && !exited
  const playing = phase === "playing" && !exited
  const finishIntro = useCallback(() => {
    introCompleted = true
    setExited(true)
  }, [])

  return (
    <>
      <motion.div
        ref={pageRef}
        data-landing-intro={showLoader ? "" : undefined}
        className="origin-top motion-reduce:!transform-none motion-reduce:!opacity-100"
        style={playing ? { scale, opacity } : undefined}
        inert={playing}
      >
        {children}
      </motion.div>
      {showLoader && (
        <div className="contents [@media(scripting:none)]:hidden [html[data-skip-landing-intro]_&]:hidden">
          <ConverynPageLoader
            pageRef={pageRef}
            progress={progress}
            playing={playing}
            onExited={finishIntro}
          />
        </div>
      )}
    </>
  )
}
