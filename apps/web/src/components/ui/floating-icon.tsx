"use client"

import type { ComponentPropsWithoutRef } from "react"
import { motion, useReducedMotion } from "motion/react"

const floats = {
  /** Service cards: a lively 6px bob. */
  service: {
    distance: 6,
    duration: 1.6,
    ease: [0.37, 0, 0.63, 1] as const,
  },
  /** Request and project rows: a calm 2px bob. */
  request: { distance: 2, duration: 2.8, ease: "easeInOut" as const },
}

/**
 * An icon badge that gently bobs up and down forever. Animates `transform`
 * so the browser can run it off the main thread; still for reduced motion.
 */
export function FloatingIcon({
  variant,
  ...props
}: Omit<
  ComponentPropsWithoutRef<typeof motion.span>,
  "animate" | "transition"
> & {
  variant: keyof typeof floats
}) {
  const reduceMotion = useReducedMotion()
  const { distance, duration, ease } = floats[variant]
  return (
    <motion.span
      {...props}
      animate={
        reduceMotion
          ? undefined
          : {
              transform: ["translateY(0px)", `translateY(-${distance}px)`],
            }
      }
      transition={{
        duration,
        ease,
        repeat: Infinity,
        repeatType: "reverse",
      }}
    />
  )
}
