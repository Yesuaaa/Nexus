import { publicActionClass } from "@/features/landing/components/public-button-styles"

const serviceButtonClass =
  "inline-flex min-h-[46px] items-center justify-center gap-4 rounded-sm border px-[19px] py-3 text-xs font-medium transition-colors duration-[250ms] motion-reduce:transition-none"

export const publicServicePrimaryClass = `${serviceButtonClass} ${publicActionClass}`

export const publicServiceSecondaryClass = `${serviceButtonClass} border-(--catalog-ink) bg-transparent text-(color:--catalog-ink) hover:bg-(--catalog-ink) hover:text-(color:--catalog-paper)`

export const publicServiceNoteClass =
  "text-xs leading-[1.85] text-(color:--catalog-muted)"
