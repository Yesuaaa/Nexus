import { Check } from "lucide-react"
import { cn } from "@/lib/utils"

export type DialogStep = {
  label: string
}

export function DialogStepProgress({
  steps,
  currentStep,
  label,
  layout = "stacked",
}: {
  steps: readonly DialogStep[]
  currentStep: number
  label: string
  layout?: "stacked" | "inline"
}) {
  const activeStep = Math.min(Math.max(currentStep, 0), steps.length - 1)
  const inline = layout === "inline"

  return (
    <nav
      className="shrink-0 border-b border-[color:var(--portal-border,#eceef1)] px-5 pt-5 pb-4"
      aria-label={label}
    >
      <ol
        className={cn("m-0 list-none gap-2 p-0", inline ? "flex" : "grid")}
        style={
          inline
            ? undefined
            : { gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }
        }
      >
        {steps.map((step, index) => {
          const complete = index < activeStep
          const current = index === activeStep
          return (
            <li
              key={step.label}
              aria-current={current ? "step" : undefined}
              className={cn(
                "relative flex min-w-0 items-center gap-1.5",
                inline ? "grow last:grow-0" : "flex-col text-center",
              )}
            >
              {!inline && index > 0 && (
                <span
                  className={cn(
                    "absolute top-[14px] right-1/2 h-px w-full -translate-y-1/2",
                    index <= activeStep
                      ? "bg-[var(--portal-brand,#203f8c)]"
                      : "bg-[var(--portal-skeleton,#dce3ed)]",
                  )}
                  aria-hidden="true"
                />
              )}
              <span
                aria-hidden="true"
                className={cn(
                  "relative z-10 grid size-7 shrink-0 place-items-center rounded-full border text-[11px] font-bold transition-colors motion-reduce:transition-none",
                  complete
                    ? "border-[color:var(--portal-brand,#203f8c)] bg-[var(--portal-brand,#203f8c)] text-white"
                    : current
                      ? "border-[color:var(--portal-brand,#203f8c)] bg-[var(--portal-elevated,white)] text-[color:var(--portal-selected-text,#203f8c)] ring-2 ring-[color:var(--portal-ring,#dce6fb)]"
                      : "border-[color:var(--portal-border,#d4dce8)] bg-[var(--portal-elevated,white)] text-[color:var(--portal-muted-foreground,#8290a5)]",
                )}
              >
                {complete ? (
                  <Check size={14} strokeWidth={2.5} aria-hidden="true" />
                ) : (
                  index + 1
                )}
              </span>
              <span
                className={cn(
                  "truncate text-[10px] font-semibold sm:text-[11px]",
                  complete || current
                    ? "text-[color:var(--portal-selected-text,#203f8c)]"
                    : "text-[color:var(--portal-muted-foreground,#8290a5)]",
                )}
              >
                {step.label}
              </span>
              {inline && index < steps.length - 1 && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "h-px min-w-2 flex-1",
                    complete
                      ? "bg-[var(--portal-brand,#203f8c)]"
                      : "bg-[var(--portal-skeleton,#dce3ed)]",
                  )}
                />
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
