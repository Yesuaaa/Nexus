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
  onChange,
}: {
  active: T | null
  views: readonly ManagementView<T>[]
  ariaLabel: string
  disabled?: boolean
  surface?: "default" | "card"
  className?: string
  compact?: boolean
  onChange: (value: T) => void
}) {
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
            disabled={disabled}
            onClick={() => onChange(value)}
            className={cn(
              "inline-flex min-h-[30px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md border-0 px-3 text-xs font-semibold whitespace-nowrap max-[560px]:px-2 transition-[background-color,color,box-shadow] duration-150 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none",
              compact && "px-1 max-[767px]:px-3",
              selected
                ? "bg-[var(--portal-selected,var(--background))] text-[color:var(--portal-selected-text,var(--foreground))] shadow-[0_1px_2px_rgb(20_45_97_/_12%)]"
                : "bg-transparent text-[color:var(--portal-muted-foreground,#647087)] hover:text-foreground",
              focusRing,
            )}
          >
            {Icon && <Icon size={14} aria-hidden="true" />}
            <span className={cn(compact && "sr-only max-[767px]:not-sr-only")}>
              {label}
            </span>
          </button>
        )
      })}
    </div>
  )
}
