"use client"

import { Copy } from "lucide-react"
import { Button } from "@/components/ui/button"
import { sileo } from "@/lib/toast"
import { cn } from "@/lib/utils"

export function BookingReference({
  serviceName,
  reference,
  label = "Booking reference",
  inline = false,
  className,
}: {
  serviceName: string
  reference: string
  label?: string
  inline?: boolean
  className?: string
}) {
  return (
    <div
      className={cn(
        inline
          ? "flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted-foreground"
          : "relative -mx-4 flex min-w-0 flex-wrap items-start gap-x-2 gap-y-1 border-b border-[color:var(--portal-border,#e1e6ee)] px-4 pb-3",
        className,
      )}
    >
      <dl
        aria-label={label}
        className={cn(
          "m-0 min-w-0",
          inline ? "flex flex-wrap gap-x-2" : "flex-[1_1_180px]",
        )}
      >
        <dt
          className={
            inline
              ? undefined
              : "text-sm font-semibold text-[color:var(--portal-foreground,#182235)] [overflow-wrap:anywhere]"
          }
        >
          {serviceName}
        </dt>
        <dd
          className={cn(
            "m-0 min-w-0 break-all",
            !inline &&
              "text-[10px] text-[color:var(--portal-secondary-text,#52627a)]",
          )}
        >
          {reference}
        </dd>
      </dl>
      <Button
        type="button"
        variant={inline ? "link" : "ghost"}
        size={inline ? null : undefined}
        className={
          inline
            ? undefined
            : "ml-auto h-8 shrink-0 gap-1 px-1 text-[10px] text-[color:var(--portal-selected-text,#203f8c)]"
        }
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(reference)
            sileo.success({ title: "Reference copied" })
          } catch {
            sileo.error({ title: "Couldn't copy reference" })
          }
        }}
      >
        {!inline && <Copy size={12} aria-hidden="true" />}
        Copy
      </Button>
    </div>
  )
}
