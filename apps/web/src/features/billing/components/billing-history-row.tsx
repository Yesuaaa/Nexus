import type { ReactNode } from "react"
import { ChevronRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Pill, type PillTone } from "@/components/ui/pill"

export const billingHistoryListClass =
  "@container divide-y divide-[color:var(--portal-border,#eceef1)] rounded-xl border border-[color:var(--portal-border,#e2e8f0)]"
export const billingHistoryRowClass =
  "grid grid-cols-2 items-center gap-x-4 gap-y-2 px-4 py-3 text-xs text-foreground @min-[640px]:grid-cols-[minmax(0,2fr)_minmax(8rem,1fr)_minmax(9rem,1fr)_9.5rem]"

export function BillingHistoryRow({
  title,
  subtitle,
  amount,
  status,
  actionLabel,
  onOpen,
  fullRowAction = false,
}: {
  title: string
  subtitle: string
  amount: ReactNode
  status: { label: string; tone: PillTone }
  actionLabel: string
  onOpen: () => void
  fullRowAction?: boolean
}) {
  return (
    <li
      className={`${billingHistoryRowClass}${fullRowAction ? " relative" : ""}`}
    >
      <div className="col-span-2 min-w-0 @min-[640px]:col-span-1">
        <p className="break-words font-semibold">{title}</p>
        <p className="mt-1 break-words text-[11px] text-[color:var(--portal-secondary-text,#52627a)]">
          {subtitle}
        </p>
      </div>
      <div className="min-w-0 break-words text-sm font-semibold tabular-nums @min-[640px]:text-center">
        {amount}
      </div>
      <Pill
        tone={status.tone}
        className="justify-self-start @min-[640px]:justify-self-center"
      >
        {status.label}
      </Pill>
      <Button
        type="button"
        variant="rowAction"
        size={null}
        aria-label={actionLabel}
        className={`col-span-2 justify-self-end @min-[640px]:col-span-1${fullRowAction ? " static after:absolute after:inset-0 after:content-['']" : ""}`}
        onClick={onOpen}
      >
        <ChevronRight size={16} aria-hidden="true" />
      </Button>
    </li>
  )
}
