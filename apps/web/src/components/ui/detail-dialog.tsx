"use client"

import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { AnimatePresence, MotionConfig, motion } from "motion/react"

import { cn } from "@/lib/utils"

// Exit must finish before useAnimatedPanelClose unmounts the dialog (190ms).
const overlayEnter = { duration: 0.18, ease: "easeOut" } as const
const overlayExit = { duration: 0.15, ease: "easeIn" } as const
const dialogEnter = { duration: 0.19, ease: [0.2, 0.8, 0.2, 1] } as const
const dialogExit = { duration: 0.15, ease: "easeIn" } as const

type DetailDialogContentProps = Omit<
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>,
  "asChild" | "forceMount"
> & {
  open: boolean
  overlayClassName?: string
}

/**
 * Centered detail dialog (profiles, showcases) that fades and scales in with
 * Motion. Render inside a controlled `<Dialog open>`; there is no built-in
 * close button.
 */
export const DetailDialogContent = React.forwardRef<
  HTMLDivElement,
  DetailDialogContentProps
>(({ open, className, overlayClassName, children, ...props }, ref) => (
  <MotionConfig reducedMotion="user">
    <AnimatePresence>
      {open && (
        <DialogPrimitive.Portal forceMount>
          <DialogPrimitive.Overlay asChild forceMount>
            <motion.div
              className={cn(
                "fixed inset-0 z-50 bg-[var(--portal-backdrop,rgb(0_0_0_/_80%))]",
                overlayClassName,
              )}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: overlayEnter }}
              exit={{ opacity: 0, transition: overlayExit }}
            />
          </DialogPrimitive.Overlay>
          <DialogPrimitive.Content asChild forceMount {...props}>
            <motion.div
              ref={ref}
              className={cn(
                "fixed top-[50%] left-[50%] z-50 grid w-full max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 border border-[color:var(--portal-border,currentColor)] bg-[var(--portal-elevated,var(--background))] p-6 shadow-lg outline-none sm:rounded-lg",
                className,
              )}
              initial={{ opacity: 0, scale: 0.985 }}
              animate={{ opacity: 1, scale: 1, transition: dialogEnter }}
              exit={{ opacity: 0, scale: 0.985, transition: dialogExit }}
            >
              {children}
            </motion.div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      )}
    </AnimatePresence>
  </MotionConfig>
))
DetailDialogContent.displayName = "DetailDialogContent"
