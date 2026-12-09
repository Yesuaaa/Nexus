import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import { serviceCardSurface } from "./service-card-styles"

export function ServicePackageCard({
  title,
  titleId,
  description,
  leading,
  badges,
  variant,
  selected = false,
  featured = false,
  className,
  children,
}: {
  title?: string
  titleId?: string
  description: string
  leading?: ReactNode
  badges?: ReactNode
  variant: "selection" | "compact" | "comparison"
  selected?: boolean
  featured?: boolean
  className?: string
  children?: ReactNode
}) {
  const compact = variant === "compact"
  const comparison = variant === "comparison"
  return (
    <article
      aria-labelledby={titleId}
      className={cn(
        compact
          ? "rounded-lg border border-[color:var(--portal-border,#e8ebef)] p-3.5"
          : comparison
            ? "flex min-w-0 flex-col p-5"
            : "flex min-w-0 flex-col border-2 bg-[linear-gradient(145deg,transparent_40%,rgb(20_54_129_/_42%))] p-5",
        !compact && !comparison && serviceCardSurface,
        !compact &&
          !comparison &&
          featured &&
          "bg-[linear-gradient(145deg,#416dbb_0%,#294c96_55%,#172f68_100%)] shadow-[0_12px_30px_rgb(26_58_128_/_28%)]",
        comparison &&
          (featured
            ? "bg-[var(--portal-brand,#294c96)] text-white"
            : "bg-[var(--portal-elevated,#d8e5f8)] text-[color:var(--portal-foreground,#101d35)]"),
        comparison &&
          selected &&
          !featured &&
          "ring-2 ring-[#294c96] ring-inset",
        !compact &&
          !comparison &&
          (selected
            ? "border-white ring-2 ring-[#294c96] ring-offset-2"
            : featured
              ? "border-[#a8c9ff]"
              : "border-transparent"),
        className,
      )}
    >
      <div className="flex items-start gap-3">
        {leading}
        <div className="min-w-0 flex-1">
          <div
            className={cn(
              "flex min-w-0 flex-wrap items-center gap-2",
              (compact || comparison) && "justify-between",
            )}
          >
            {title && (
              <h3
                id={titleId}
                className={cn(
                  "m-0 min-w-0 [overflow-wrap:anywhere]",
                  compact
                    ? "text-xs font-[650]"
                    : comparison
                      ? cn(
                          "text-lg font-bold",
                          featured
                            ? "text-white"
                            : "text-[color:var(--portal-foreground,#101d35)]",
                        )
                      : "text-lg font-bold text-white",
                )}
              >
                {title}
              </h3>
            )}
            {badges}
          </div>
          {!comparison && (
            <p
              className={cn(
                "mb-0",
                compact
                  ? "mt-1.5 text-xs leading-relaxed break-words text-[color:var(--portal-muted-foreground,#526686)]"
                  : "mt-1 text-sm leading-6 text-white/90",
              )}
            >
              {description}
            </p>
          )}
        </div>
      </div>
      {children}
    </article>
  )
}
