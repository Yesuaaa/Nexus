"use client"

import { forwardRef } from "react"
import {
  motion,
  useIsPresent,
  useReducedMotion,
  type HTMLMotionProps,
} from "motion/react"
import { cn } from "@/lib/utils"
import { TABLE_FEEDBACK_MS } from "./table-motion"

/** Shared popup motion used by notifications, selects and action menus. */
export const MenuMotion = forwardRef<HTMLDivElement, HTMLMotionProps<"div">>(
  function MenuMotion({ children, className, inert, ...props }, ref) {
    const reducedMotion = useReducedMotion()
    const present = useIsPresent()
    return (
      <motion.div
        ref={ref}
        initial={reducedMotion ? false : { opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{
          opacity: 0,
          ...(reducedMotion ? {} : { scale: 0.97 }),
          transition: {
            duration: reducedMotion ? 0 : TABLE_FEEDBACK_MS / 1000,
            ease: "easeIn",
          },
        }}
        transition={{
          duration: reducedMotion ? 0 : TABLE_FEEDBACK_MS / 1000,
          ease: "easeOut",
        }}
        {...props}
        inert={inert || !present}
        className={cn(className, !present && "pointer-events-none")}
      >
        {children}
      </motion.div>
    )
  },
)
