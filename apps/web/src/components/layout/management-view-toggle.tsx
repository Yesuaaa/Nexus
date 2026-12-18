"use client"

import { useId, useState } from "react"
import { motion, useReducedMotion } from "motion/react"
import type { LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { focusRing } from "./styles"

type ManagementView<T extends string | boolean> = {
  value: T
  label: string
  icon?: LucideIcon
}

export function ManagementViewToggle<T extends string | boolean>({
  active,
  views,
  ariaLabel,
  disabled = false,
  surface = "default",
  className,
  compact = false,
  iconOnly = false,
  onChange,
}: {
  active: T | null
  views: readonly ManagementView<T>[]
  ariaLabel: string
  disabled?: boolean
  surface?: "default" | "card"
  className?: string
  compact?: boolean
  iconOnly?: boolean
  onChange: (value: T) => void
}) {
  const indicatorId = useId()
  const [interacted, setInteracted] = useState(false)
  const reducedMotion = useReducedMotion()
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        "inline-flex max-w-full flex-none flex-wrap rounded-lg border border-[color:var(--portal-border,#e1e4ea)] p-0.5",
        surface === "card"
          ? "bg-card"
          : "bg-[var(--portal-neutral-surface,#f3f5f8)]",
        className,
      )}
    >
      {views.map(({ value, label, icon: Icon }) => {
        const selected = active === value
        return (
          <button
            key={label}
            type="button"
            aria-pressed={selected}
            aria-label={iconOnly && Icon ? label : undefined}
            disabled={disabled}
            onClick={() => {
              if (!selected) setInteracted(true)
              onChange(value)
            }}
            className={cn(
              "relative inline-flex min-h-[30px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md border-0 px-3 text-xs font-semibold whitespace-nowrap max-[560px]:px-2 transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none",
              compact && "px-1 max-[767px]:px-3",
              iconOnly && Icon && "size-9 flex-none px-0 max-[560px]:px-0",
              selected
                ? "text-[color:var(--portal-selected-text,var(--foreground))]"
                : "bg-transparent text-[color:var(--portal-muted-foreground,#647087)] hover:text-foreground",
              focusRing,
            )}
          >
            {selected && (
              <motion.span
                layoutId={indicatorId}
                className="pointer-events-none absolute inset-0"
                transition={
                  reducedMotion
                    ? { duration: 0 }
                    : iconOnly
                      ? { duration: 0.2, ease: "easeOut" }
                      : { type: "spring", stiffness: 500, damping: 38 }
                }
              >
                <span
                  key={String(value)}
                  className={cn(
                    "absolute inset-0 rounded-md bg-[var(--portal-selected,var(--background))] shadow-[0_1px_2px_rgb(20_45_97_/_12%)]",
                    interacted &&
                      !iconOnly &&
                      !reducedMotion &&
                      "management-toggle-stretch",
                  )}
                />
              </motion.span>
            )}
            {Icon && (
              <Icon
                className="relative"
                size={iconOnly ? 16 : 14}
                aria-hidden="true"
              />
            )}
            {!(iconOnly && Icon) && (
              <span
                className={cn(
                  "relative",
                  compact && "sr-only max-[767px]:not-sr-only",
                )}
              >
                {label}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
