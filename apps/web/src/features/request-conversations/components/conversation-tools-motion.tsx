"use client"

import type { ReactNode } from "react"
import { Plus } from "lucide-react"
import {
  AnimatePresence,
  motion,
  useIsPresent,
  useReducedMotion,
} from "motion/react"
import { DropdownMenuContent } from "@/components/ui/dropdown-menu"

export function ConversationToolsSheet({
  children,
  className,
}: {
  children: ReactNode
  className: string
}) {
  const reducedMotion = useReducedMotion()
  const isPresent = useIsPresent()
  return (
    <motion.div
      className={className}
      inert={!isPresent}
      initial={
        reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.98 }
      }
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{
        opacity: 0,
        ...(reducedMotion ? {} : { y: 3 }),
        transition: { duration: 0.11, ease: "easeIn" },
      }}
      transition={{ duration: reducedMotion ? 0.1 : 0.16, ease: "easeOut" }}
      style={{ transformOrigin: "19px bottom" }}
    >
      {children}
    </motion.div>
  )
}

export function ConversationToolsIcon({ open }: { open: boolean }) {
  const reducedMotion = useReducedMotion()
  return (
    <motion.span
      className="inline-flex"
      animate={{ rotate: open ? 45 : 0 }}
      transition={{ duration: reducedMotion ? 0 : 0.16, ease: "easeOut" }}
    >
      <Plus size={16} aria-hidden="true" />
    </motion.span>
  )
}

export function ConversationToolsContent({
  open,
  children,
  hasPointer = false,
}: {
  open: boolean
  children: ReactNode
  hasPointer?: boolean
}) {
  const reducedMotion = useReducedMotion()
  return (
    <AnimatePresence>
      {open && (
        <DropdownMenuContent
          forceMount
          asChild
          side="top"
          align="start"
          sideOffset={8}
          className={`w-[280px] rounded-xl border-[color:var(--portal-border,#dce3ee)] bg-[var(--portal-elevated,white)] p-2 text-[color:var(--portal-foreground,#203047)] shadow-[0_12px_30px_rgb(18_36_73_/_16%)] data-[state=closed]:pointer-events-none ${hasPointer ? "overflow-visible" : ""}`}
        >
          <motion.div
            initial={
              reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.98 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{
              opacity: 0,
              ...(reducedMotion ? {} : { y: 3 }),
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
