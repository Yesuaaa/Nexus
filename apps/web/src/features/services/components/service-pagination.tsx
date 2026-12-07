"use client"

import { ChevronLeft, ChevronRight } from "lucide-react"
import { focusRing } from "@/components/layout/styles"
import { cn } from "@/lib/utils"

export function ServicePagination({
  from,
  to,
  total,
  page,
  pageCount,
  onPageChange,
}: {
  from: number
  to: number
  total: number
  page: number
  pageCount: number
  onPageChange: (page: number) => void
}) {
  const arrowClass = cn(
    "grid size-9 cursor-pointer place-items-center rounded-lg border border-[var(--portal-border,#dce3ee)] bg-transparent text-[var(--portal-selected-text,#294c96)] hover:bg-[var(--portal-hover,#eef3ff)] disabled:cursor-not-allowed disabled:opacity-35!",
    focusRing,
  )
  const pages = Array.from(
    { length: Math.min(pageCount, 5) },
    (_, index) => Math.max(1, Math.min(page - 2, pageCount - 4)) + index,
  )
  return (
    <footer className="mt-5 flex min-h-[62px] items-center justify-between gap-4 rounded-xl border border-[var(--portal-border,#dce3ee)] bg-transparent px-4 py-2 text-xs text-[var(--portal-muted-foreground,#60789e)] max-[560px]:flex-col max-[560px]:justify-center">
      <span
        role="status"
        aria-live="polite"
        className="text-[var(--portal-muted-foreground,#60789e)]"
      >
        Showing {from}&ndash;{to} of {total} services
      </span>
      <nav className="flex items-center gap-1.5" aria-label="Service pages">
        <button
          type="button"
          className={arrowClass}
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="Previous page"
        >
          <ChevronLeft size={17} aria-hidden="true" />
        </button>
        {pages.map((number) => (
          <button
            key={number}
            type="button"
            className={cn(
              "size-9 cursor-pointer rounded-lg border-0 text-xs font-bold",
              number === page
                ? "bg-[var(--portal-brand,#294c96)] text-white"
                : "bg-transparent text-[var(--portal-selected-text,#294c96)] hover:bg-[var(--portal-hover,#eef3ff)]",
              focusRing,
            )}
            onClick={() => onPageChange(number)}
            aria-label={`Page ${number}`}
            aria-current={number === page ? "page" : undefined}
          >
            {number}
          </button>
        ))}
        <button
          type="button"
          className={arrowClass}
          disabled={page >= pageCount}
          onClick={() => onPageChange(page + 1)}
          aria-label="Next page"
        >
          <ChevronRight size={17} aria-hidden="true" />
        </button>
      </nav>
    </footer>
  )
}
