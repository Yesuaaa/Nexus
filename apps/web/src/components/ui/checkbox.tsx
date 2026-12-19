import type { ComponentPropsWithoutRef } from "react"
import { CheckIcon } from "@/components/ui/check-icon"
import { cn } from "@/lib/utils"

type CheckboxProps = Omit<ComponentPropsWithoutRef<"input">, "type"> & {
  className?: string
}

/** Styled native checkbox that keeps the input semantics and keyboard behavior. */
export function Checkbox({ className, ...props }: CheckboxProps) {
  return (
    <span
      data-shake-target
      className={cn("relative inline-flex size-4 flex-none", className)}
    >
      <input
        {...props}
        type="checkbox"
        className="peer absolute inset-0 z-10 m-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
      />
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0 rounded-[4px] border border-[color:var(--portal-control-border,#a8b4c5)] bg-[var(--portal-control-surface,var(--background))] transition-colors",
          "peer-checked:border-[color:var(--portal-brand,#294a9b)] peer-checked:bg-[var(--portal-brand,#294a9b)]",
          "peer-aria-invalid:border-[color:var(--portal-danger-border,#b42318)]",
          "peer-focus-visible:ring-2 peer-focus-visible:ring-[color:var(--portal-ring,#294a9b)] peer-focus-visible:ring-offset-2",
          "peer-disabled:border-[color:var(--portal-control-disabled-border,#cbd3de)] peer-disabled:bg-[var(--portal-control-disabled,#eef1f5)] peer-disabled:opacity-70",
        )}
      />
      <CheckIcon
        className={cn(
          "pointer-events-none absolute inset-0 z-[1] m-auto size-[11px] text-white opacity-0 peer-checked:opacity-100",
          "[stroke-dasharray:1] [stroke-dashoffset:1] peer-checked:[stroke-dashoffset:0]",
          "motion-safe:transition-[stroke-dashoffset,opacity] motion-safe:duration-(--table-feedback-time)",
        )}
      />
    </span>
  )
}
