"use client"

import { Copy } from "lucide-react"
import { Button } from "@/components/ui/button"
import { sileo } from "@/lib/toast"
import { cn } from "@/lib/utils"

export function BookingReference({
  serviceName,
  reference,
  label = "Booking reference",
  className,
}: {
  serviceName: string
  reference: string
  label?: string
  className?: string
}) {
  return (
    <div
      className={cn(
        "relative -mx-4 border-b border-[#e1e6ee] px-4 pb-3 pr-[72px]",
        className,
      )}
    >
      <dl aria-label={label} className="m-0">
        <dt className="text-sm font-semibold text-[#182235]">{serviceName}</dt>
        <dd className="m-0 min-w-0 break-all text-[10px] text-[#52627a]">
          {reference}
        </dd>
      </dl>
      <Button
        type="button"
        variant="ghost"
        className="absolute right-4 bottom-1 h-8 gap-1 px-1 text-[10px] text-[#203f8c]"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(reference)
            sileo.success({ title: "Reference copied" })
          } catch {
            sileo.error({ title: "Couldn't copy reference" })
          }
        }}
      >
        <Copy size={12} aria-hidden="true" />
        Copy
      </Button>
    </div>
  )
}
