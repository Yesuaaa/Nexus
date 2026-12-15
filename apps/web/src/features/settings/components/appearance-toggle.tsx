"use client"

import { Moon, Sun } from "lucide-react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { iconButtonClass } from "@/components/layout/styles"
import { HoverTooltip } from "@/components/ui/hover-tooltip"
import { sileo } from "@/lib/toast"
import { usePreferences } from "../providers/preferences-provider"

export function AppearanceToggle() {
  const { appearance, initialized, savingAppearance, updateAppearance } =
    usePreferences()
  const nextAppearance = appearance === "dark" ? "light" : "dark"
  const label = `Switch to ${nextAppearance} mode`
  const Icon = appearance === "dark" ? Sun : Moon
  const reducedMotion = useReducedMotion()

  return (
    <button
      type="button"
      className={`${iconButtonClass} relative text-[color:var(--portal-foreground,#1b1b1b)] disabled:cursor-not-allowed disabled:opacity-60`}
      aria-label={label}
      aria-busy={savingAppearance}
      disabled={!initialized || savingAppearance}
      onClick={() => {
        void updateAppearance(nextAppearance).catch(() => {
          sileo.error({ title: "Couldn't save appearance" })
        })
      }}
    >
      <span aria-hidden="true" className="relative block size-[18px]">
        {reducedMotion ? (
          <Icon size={18} strokeWidth={1.75} />
        ) : (
          <AnimatePresence initial={false}>
            <motion.span
              key={appearance}
              className="absolute inset-0"
              initial={{ opacity: 0, rotate: -90, scale: 0.5 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              exit={{ opacity: 0, rotate: 90, scale: 0.5 }}
              transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            >
              <Icon size={18} strokeWidth={1.75} />
            </motion.span>
          </AnimatePresence>
        )}
      </span>
      <HoverTooltip side="bottom" interactive>
        {label}
      </HoverTooltip>
    </button>
  )
}
