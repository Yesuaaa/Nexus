"use client"

import { Button } from "./button"

const controlClass =
  "group min-h-11 shrink-0 cursor-pointer rounded-none bg-transparent px-0 text-sm font-medium hover:bg-transparent focus-visible:text-(color:--landing-action) enabled:hover:text-(color:--landing-action)"

const labelClass =
  "relative after:absolute after:inset-x-0 after:-bottom-1 after:h-px after:origin-left after:scale-x-0 after:bg-current after:transition-transform after:duration-200 group-focus-visible:after:scale-x-100 group-hover:after:scale-x-100 motion-reduce:after:transition-none"

export function PublicPagination({
  label,
  status,
  page,
  pageCount,
  loop = false,
  onPageChange,
}: {
  label: string
  status: string
  page: number
  pageCount: number
  loop?: boolean
  onPageChange: (page: number, direction: "previous" | "next") => void
}) {
  if (pageCount <= 1) return null

  return (
    <nav aria-label={label} className="mt-4 flex items-center gap-5 sm:mt-5">
      <div aria-hidden="true" className="flex flex-1 gap-0.5">
        {Array.from({ length: pageCount }, (_, index) => (
          <span
            key={index}
            className={`h-px flex-1 ${index + 1 === page ? "bg-(--landing-action)" : "bg-(--landing-line)"}`}
          />
        ))}
      </div>
      <p className="sr-only" role="status">
        {status}
      </p>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={controlClass}
        disabled={!loop && page === 1}
        onClick={() =>
          onPageChange(page === 1 ? pageCount : page - 1, "previous")
        }
      >
        <span className={labelClass}>Previous</span>
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={controlClass}
        disabled={!loop && page === pageCount}
        onClick={() => onPageChange(page === pageCount ? 1 : page + 1, "next")}
      >
        <span className={labelClass}>Next</span>
      </Button>
    </nav>
  )
}
