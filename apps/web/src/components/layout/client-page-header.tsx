import type { ReactNode, Ref } from "react"
import { buttonTones } from "@/components/ui/button-variants"
import { cn } from "@/lib/utils"

export const clientPageHeaderActionClass = cn(
  buttonTones.brand,
  "h-[34px] text-xs max-[560px]:h-11",
)

/**
 * Client-portal hero header with an eyebrow line above a large title.
 * For the standard compact header use `PageHeader`.
 */
export function ClientPageHeader({
  eyebrow,
  title,
  description,
  actions,
  children,
  className,
  headingRef,
  layout = "default",
}: {
  eyebrow: ReactNode
  title: ReactNode
  description: ReactNode
  actions?: ReactNode
  children?: ReactNode
  className?: string
  headingRef?: Ref<HTMLHeadingElement>
  layout?: "default" | "hero"
}) {
  const actionContent = actions ?? children

  return (
    <header
      className={cn(
        "flex min-w-0 flex-wrap items-start justify-between gap-4 max-[1025px]:flex-col",
        layout === "hero" && "min-w-0 flex-col justify-start",
        className,
      )}
    >
      <div
        className={cn(
          "min-w-0 max-w-full",
          layout === "default" &&
            "flex-[1_1_18rem] max-[1025px]:w-full max-[1025px]:flex-none",
        )}
      >
        <p
          className={cn(
            "m-0 text-[11px] font-bold tracking-[0.16em] text-[var(--portal-selected-text,#2456b6)] uppercase",
            layout === "hero" && "tracking-normal normal-case",
          )}
        >
          {eyebrow}
        </p>
        <h1
          ref={headingRef}
          tabIndex={headingRef ? -1 : undefined}
          className={cn(
            "mt-1 mb-0 max-w-full text-[clamp(23px,2.2vw,31px)] leading-tight font-bold tracking-[-0.035em] text-[var(--portal-foreground,#101d35)] [overflow-wrap:anywhere]",
            layout === "hero" &&
              "mt-3 text-[clamp(1.75rem,3.25vw,3.5rem)] leading-[1.05] uppercase",
          )}
        >
          {title}
        </h1>
        <p className="mt-1.5 mb-0 max-w-[760px] text-sm leading-relaxed text-[var(--portal-muted-foreground,#587095)] [overflow-wrap:anywhere]">
          {description}
        </p>
      </div>
      {actionContent && (
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 [&>*]:min-w-0 [&>*]:max-w-full [&>a]:whitespace-normal [&>button]:whitespace-normal">
          {actionContent}
        </div>
      )}
    </header>
  )
}
