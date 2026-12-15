"use client"

import { Button } from "@/components/ui/button"
import { FullPageError } from "@/components/ui/full-page-error"
import { motion, useIsPresent, useReducedMotion } from "motion/react"
import { ConverynLogoReveal } from "./converyn-logo-reveal"

export function PortalAccountLoading() {
  const reduced = useReducedMotion()
  const present = useIsPresent()

  return (
    <motion.div
      role={present ? "status" : undefined}
      aria-label={present ? "Loading" : undefined}
      aria-hidden={!present}
      className="portal-account-state pointer-events-none fixed inset-0 z-[100] grid place-items-center bg-[var(--portal-canvas)]"
      initial={false}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduced ? 0 : 0.16, ease: "easeOut" }}
    >
      <ConverynLogoReveal variant="x" />
    </motion.div>
  )
}

export function PortalAccountError() {
  return (
    <FullPageError
      role="alert"
      code={503}
      title="We couldn’t load your account"
      action={
        <Button
          type="button"
          variant="brand"
          size="sm"
          className="rounded-lg px-4 text-[11px] font-semibold"
          onClick={() => window.location.reload()}
        >
          Refresh page
        </Button>
      }
    />
  )
}
