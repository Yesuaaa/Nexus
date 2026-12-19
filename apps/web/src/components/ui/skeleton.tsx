import type { HTMLAttributes } from "react"
import { cn } from "@/lib/utils"

export function Skeleton({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      data-skeleton=""
      className={cn(
        "animate-pulse rounded bg-[var(--portal-loading,#e8eef2)] motion-reduce:animate-none",
        className,
      )}
      {...props}
    />
  )
}
