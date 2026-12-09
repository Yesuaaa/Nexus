import type { ComponentProps } from "react"
import { cn } from "@/lib/utils"

/** Background/text colour pairs for status pills and badges. */
export const pillTones = {
  /** Default navy tint, e.g. tags and neutral labels. */
  brand:
    "bg-[var(--portal-selected,#dbeafe)] text-[color:var(--portal-selected-text,#24437e)]",
  /** In review, informational states. */
  info: "bg-[var(--portal-selected,#e8eef9)] text-[color:var(--portal-selected-text,#244993)]",
  /** Active, completed, approved. */
  success:
    "bg-[var(--portal-success-surface,#dcf5e5)] text-[color:var(--portal-success,#19703a)]",
  /** Pending, on leave, on hold, in progress. */
  warning:
    "bg-[var(--portal-warning-surface,#fff3df)] text-[color:var(--portal-warning,#805316)]",
  /** Inactive, cancelled, rejected. */
  danger:
    "bg-[var(--portal-danger-hover,#fde4ea)] text-[color:var(--portal-danger,#b4234d)]",
  /** Archived, closed, planned, not started. */
  neutral:
    "bg-[var(--portal-neutral-surface,#eef0f3)] text-[color:var(--portal-secondary-text,#596579)]",
} as const

export type PillTone = keyof typeof pillTones

/** Tone colours for elements that aren't a Pill (e.g. rounded badges). */
export function pillToneClass(tone: PillTone): string {
  return pillTones[tone]
}

export function Pill({
  tone = "brand",
  className,
  ...props
}: ComponentProps<"span"> & { tone?: PillTone }) {
  return (
    <span
      className={cn(
        "inline-block w-fit max-w-full truncate rounded px-1.5 py-0.5 text-[10px] font-medium",
        pillTones[tone],
        className,
      )}
      {...props}
    />
  )
}
