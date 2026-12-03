"use client"

import type { ComponentProps } from "react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { DropdownMenuContent } from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

export function AnimatedDropdownContent({
  open,
  children,
  className,
  ...props
}: ComponentProps<typeof DropdownMenuContent> & { open: boolean }) {
  const reducedMotion = useReducedMotion()
  return (
    <AnimatePresence>
      {open && (
        <DropdownMenuContent
          {...props}
          forceMount
          asChild
          className={cn(className, "data-[state=closed]:pointer-events-none")}
        >
          <motion.div
            initial={
              reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.98 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{
              opacity: 0,
              ...(reducedMotion ? {} : { y: -3 }),
              transition: { duration: 0.11, ease: "easeIn" },
            }}
            transition={{
              duration: reducedMotion ? 0.1 : 0.16,
              ease: "easeOut",
            }}
            style={{
              transformOrigin:
                "var(--radix-dropdown-menu-content-transform-origin)",
            }}
          >
            {children}
          </motion.div>
        </DropdownMenuContent>
      )}
    </AnimatePresence>
  )
}
