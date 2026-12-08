import { Check } from "lucide-react"
import { cn } from "@/lib/utils"

export function ServicePackageFeatures({
  features,
  onDark = false,
  variant = "compact",
}: {
  features: string[]
  onDark?: boolean
  variant?: "compact" | "selection" | "comparison"
}) {
  if (features.length === 0) return null

  return (
    <ul
      className={cn(
        variant === "selection" || variant === "comparison"
          ? "mt-4 mb-0 grid list-none gap-2 p-0"
          : "mt-2 mb-0 grid gap-1 pl-4 text-[11px] text-[color:var(--portal-muted-foreground,#526686)]",
      )}
    >
      {features.map((feature, index) => (
        <li
          key={`${feature}-${index}`}
          className={cn(
            variant === "selection" &&
              "flex items-start gap-2 text-sm leading-6 text-white/90",
            variant === "comparison" &&
              cn(
                "flex items-start gap-2 text-xs leading-5",
                onDark
                  ? "text-white"
                  : "text-[color:var(--portal-selected-text,#243c69)]",
              ),
          )}
        >
          {variant === "selection" && (
            <Check
              size={17}
              className="mt-1 shrink-0 text-white"
              aria-hidden="true"
            />
          )}
          {variant === "comparison" && (
            <Check
              size={15}
              className={cn(
                "mt-0.5 shrink-0",
                onDark
                  ? "text-white"
                  : "text-[color:var(--portal-selected-text,#294c96)]",
              )}
              aria-hidden="true"
            />
          )}
          <span className="[overflow-wrap:anywhere]">{feature}</span>
        </li>
      ))}
    </ul>
  )
}
