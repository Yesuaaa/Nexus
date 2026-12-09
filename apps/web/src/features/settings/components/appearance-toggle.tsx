"use client"

import { Moon, Sun } from "lucide-react"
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
      <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
      <HoverTooltip side="bottom" interactive>
        {label}
      </HoverTooltip>
    </button>
  )
}
