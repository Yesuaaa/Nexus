/** Shared appearance for single-line, password, and multiline form fields. */
export const formControlClass =
  "w-full min-w-0 rounded-lg border border-[color:var(--portal-control-border,#d6dfec)] bg-background px-3 py-2 text-sm leading-5 font-normal text-foreground shadow-none outline-none transition-[border-color] duration-150 placeholder:text-[color:var(--portal-muted-foreground,#9aa8bb)] focus:border-[color:var(--portal-ring,#9aaecb)] focus:outline-none focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-[var(--portal-control-disabled,#f5f7fa)] disabled:opacity-60 read-only:bg-[var(--portal-control-disabled,#f5f7fa)] aria-invalid:border-[color:var(--portal-danger-border,#d64557)] aria-invalid:focus:border-[color:var(--portal-danger-border,#d64557)] data-[validation-invalid=true]:border-[color:var(--portal-danger-border,#d64557)] data-[validation-invalid=true]:focus:border-[color:var(--portal-danger-border,#d64557)] motion-reduce:transition-none"

export const formFieldClass =
  "grid min-w-0 gap-[7px] text-xs font-semibold text-foreground"
