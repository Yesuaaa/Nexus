"use client"

import type { ReactNode } from "react"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Pill } from "@/components/ui/pill"
import type { Workflow } from "../model/workflow"
import { cn } from "@/lib/utils"

export function WorkflowDraftFrame({
  title,
  booking,
  status,
  internal = false,
  description,
  onClose,
  closeDisabled = false,
  meetingLayout = false,
  expanded = false,
  hideScrollbar = false,
  children,
}: {
  title: string
  booking?: Pick<Workflow["request"], "id" | "serviceName" | "referenceNumber">
  status?: string
  internal?: boolean
  description?: string
  onClose: () => void
  closeDisabled?: boolean
  meetingLayout?: boolean
  expanded?: boolean
  hideScrollbar?: boolean
  children: ReactNode
}) {
  return (
    <section
      aria-label={title}
      className={cn(
        "mx-5 mb-2 max-h-[min(45dvh,400px)] overflow-y-auto overscroll-contain rounded-xl border border-[color:var(--portal-border,#d8e1ef)] bg-[var(--portal-elevated,white)] px-4 py-3 text-foreground shadow-[0_2px_8px_rgb(18_36_73_/_4%)] max-[767px]:mx-3",
        meetingLayout &&
          "mx-0 max-h-[min(80dvh,600px)] px-4 pt-4 shadow-[0_16px_40px_rgb(18_36_73_/_20%),0_4px_12px_rgb(18_36_73_/_10%)] max-[767px]:mx-0",
        expanded && "max-h-[min(85dvh,800px)]",
        hideScrollbar && "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
      )}
    >
      <header
        className={cn(
          "mb-3 flex items-start justify-between gap-3",
          meetingLayout &&
            "-mx-4 mb-3 border-b border-[color:var(--portal-border,#e8ebef)] px-4 pb-3",
        )}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2
              className={cn(
                "m-0 text-sm font-semibold text-[color:var(--portal-foreground,#182235)]",
                meetingLayout &&
                  "text-sm text-[color:var(--portal-foreground,#203047)]",
              )}
            >
              {title}
            </h2>
            {internal ? (
              <span className="rounded-full bg-[var(--portal-warning-surface,#fff3e0)] px-2.5 py-1 text-[9px] font-semibold tracking-wide text-[color:var(--portal-warning,#9a4f00)]">
                INTERNAL · STAFF ONLY
              </span>
            ) : (
              status &&
              (meetingLayout ? (
                <Pill tone="warning">{status}</Pill>
              ) : (
                <span className="text-[10px] text-[color:var(--portal-muted-foreground,#8791a2)]">
                  {status}
                </span>
              ))
            )}
          </div>
          {booking && (
            <p className="mt-1 mb-0 text-[10px] font-medium text-[color:var(--portal-selected-text,#294a9b)]">
              {booking.serviceName} · {booking.referenceNumber || booking.id}
            </p>
          )}
          {description && (
            <p
              className={cn(
                "mt-1 mb-0 text-[11px] leading-5 text-[color:var(--portal-secondary-text,#52627a)]",
                meetingLayout && "text-xs leading-[18px]",
              )}
            >
              {description}
            </p>
          )}
        </div>
        <Button
          type="button"
          variant="outline"
          aria-label={`Close ${title.toLowerCase()} draft`}
          className="size-8 shrink-0 border-0 bg-transparent p-0 text-[color:var(--portal-secondary-text,#52627a)] hover:bg-[var(--portal-hover,#f1f4fa)]"
          onClick={onClose}
          disabled={closeDisabled}
        >
          <X size={16} aria-hidden="true" />
        </Button>
      </header>
      {children}
    </section>
  )
}
