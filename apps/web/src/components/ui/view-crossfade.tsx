"use client"

import type { ReactNode } from "react"
import { motion, useIsPresent } from "motion/react"
import { cn } from "@/lib/utils"

export function ViewCrossfadePanel({
  as = "div",
  view,
  className,
  children,
}: {
  as?: "div" | "ul"
  view: string
  className?: string
  children: ReactNode
}) {
  const present = useIsPresent()
  const Panel = as === "ul" ? motion.ul : motion.div

  return (
    <Panel
      className={cn("col-start-1 row-start-1 min-w-0 self-start", className)}
      data-view={view}
      inert={!present}
      aria-hidden={!present || undefined}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{
        opacity: { duration: 0.24, ease: "linear" },
        y: { duration: 0.24, ease: "easeOut" },
      }}
    >
      {children}
    </Panel>
  )
}
