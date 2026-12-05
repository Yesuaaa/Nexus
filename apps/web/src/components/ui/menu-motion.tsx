"use client"

import { forwardRef } from "react"
import {
  motion,
  useIsPresent,
  useReducedMotion,
  type HTMLMotionProps,
} from "motion/react"
import { cn } from "@/lib/utils"

/** Shared popup motion used by notifications, selects and action menus. */
export const MenuMotion = forwardRef<HTMLDivElement, HTMLMotionProps<"div">>(
  function MenuMotion({ children, className, inert, ...props }, ref) {
    const reducedMotion = useReducedMotion()
    const present = useIsPresent()
    return (
      <motion.div
        ref={ref}
        initial={
          reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.98 }
        }
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{
          opacity: 0,
          ...(reducedMotion ? {} : { y: -3 }),
          transition: { duration: 0.11, ease: "easeIn" },
        }}
        transition={{ duration: reducedMotion ? 0.1 : 0.16, ease: "easeOut" }}
        {...props}
        inert={inert || !present}
        className={cn(className, !present && "pointer-events-none")}
      >
        {children}
      </motion.div>
    )
  },
)
