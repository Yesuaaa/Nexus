"use client"

/**
 * Side-panel ("window") kit: a full-height panel attached to the right edge
 * that slides in, plus the standard header, scrolling body, pinned footer,
 * buttons, form groups, detail lists, and error state used inside it.
 *
 * Typical use:
 *
 *   const panel = useSidePanel(onClose)
 *   <SidePanel open={panel.open} onOpenChange={panel.onOpenChange}>
 *     <SidePanelHeader title="Edit Thing" description="…" closeLabel="Close" />
 *     <SidePanelBody>…</SidePanelBody>
 *     <SidePanelFooter>
 *       <SidePanelButton variant="secondary" onClick={() => panel.close()}>Cancel</SidePanelButton>
 *       <SidePanelButton type="submit">Save</SidePanelButton>
 *     </SidePanelFooter>
 *   </SidePanel>
 *
 * Mount the panel component only while it should be open; `panel.close()`
 * plays the exit animation, then calls `onClose` (and an optional callback).
 */

import {
  createContext,
  useContext,
  useId,
  type ComponentProps,
  type HTMLAttributes,
  type ReactNode,
} from "react"
import { CloseIcon } from "@/components/layout/icons"
import { focusRing } from "@/components/layout/styles"
import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { EdgeSheetContent } from "@/components/ui/edge-sheet"
import {
  panelAssignButton,
  panelDangerSolidButton,
  panelIconButton,
  panelSecondaryButton,
} from "@/components/ui/panel-styles"
import {
  Sheet,
  SheetClose,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet"
import { useAnimatedPanelClose } from "@/components/ui/use-animated-panel-close"
import { useRestoreFocus } from "@/lib/use-restore-focus"
import { cn } from "@/lib/utils"

/** Open state for a side panel with an animated close. */
export function useSidePanel(onClose: () => void) {
  const { open, handleOpenChange, closeAfterTransition } =
    useAnimatedPanelClose(onClose)
  return {
    open,
    /** Pass to `<SidePanel onOpenChange>`. */
    onOpenChange: handleOpenChange,
    /** Animate out, then call `onClose` and the optional `afterClose`. */
    close: closeAfterTransition,
  }
}

const PanelLayoutContext = createContext<"default" | "responsive">("default")
const PanelReadabilityContext = createContext(false)

export function SidePanel({
  open,
  onOpenChange,
  dismissible = true,
  busy = false,
  onEscapeKeyDown,
  fallbackFocus,
  className,
  overlayClassName,
  layout = "default",
  readable = false,
  children,
}: {
  open: boolean
  onOpenChange?: (open: boolean) => void
  /**
   * Whether a click outside or Escape closes the panel. Use `false` for
   * forms so unsaved input isn't lost by accident.
   */
  dismissible?: boolean
  /** Blocks every close path (e.g. while saving). */
  busy?: boolean
  /**
   * Runs before the default Escape handling; call preventDefault to keep the
   * panel open. Also runs when the panel isn't dismissible (the panel stays
   * open regardless), so inner views such as an inline confirm can close.
   * Skipped while `busy`.
   */
  onEscapeKeyDown?: (event: KeyboardEvent) => void
  /** Element to focus on close if the opener is gone. */
  fallbackFocus?: () => HTMLElement | null
  className?: string
  overlayClassName?: string
  layout?: "default" | "responsive"
  readable?: boolean
  children: ReactNode
}) {
  const restoreFocus = useRestoreFocus(fallbackFocus, open)

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next && busy) return
        onOpenChange?.(next)
      }}
    >
      <EdgeSheetContent
        open={open}
        overlayClassName={cn(
          "bg-[var(--portal-backdrop,rgb(13_28_57_/_18%))]",
          overlayClassName,
        )}
        className={cn("overflow-hidden", className)}
        onEscapeKeyDown={(event) => {
          if (busy) {
            event.preventDefault()
            return
          }
          onEscapeKeyDown?.(event)
          if (!dismissible) event.preventDefault()
        }}
        onInteractOutside={(event) => {
          if (busy || !dismissible) event.preventDefault()
        }}
        onCloseAutoFocus={restoreFocus.onCloseAutoFocus}
      >
        <PanelLayoutContext.Provider value={layout}>
          <PanelReadabilityContext.Provider value={readable}>
            {children}
          </PanelReadabilityContext.Provider>
        </PanelLayoutContext.Provider>
      </EdgeSheetContent>
    </Sheet>
  )
}

export function SidePanelHeader({
  title,
  description,
  hideDescription = false,
  eyebrow,
  leading,
  meta,
  titleClassName,
  wrapTitle = false,
  wrapDescription = false,
  closeLabel = "Close panel",
  closeDisabled = false,
  className,
  ...props
}: Omit<HTMLAttributes<HTMLElement>, "title"> & {
  title: ReactNode
  /** Required for accessibility; use `hideDescription` to keep it screen-reader only. */
  description: ReactNode
  hideDescription?: boolean
  /** Small line above the title, e.g. "You're viewing". */
  eyebrow?: ReactNode
  /** Element before the title block, e.g. an avatar. */
  leading?: ReactNode
  /** Elements after the title, e.g. a code pill. */
  meta?: ReactNode
  titleClassName?: string
  wrapTitle?: boolean
  /** Keep a longer description readable instead of truncating it to one line. */
  wrapDescription?: boolean
  closeLabel?: string
  closeDisabled?: boolean
}) {
  const readable = useContext(PanelReadabilityContext)
  return (
    <header
      className={cn(
        "flex flex-none items-start justify-between gap-4 border-b border-[color:var(--portal-border,#eceef1)] px-6 pt-6 pb-5 max-[560px]:px-5",
        className,
      )}
      {...props}
    >
      <div className="flex min-w-0 items-center gap-3">
        {leading}
        <div className="min-w-0">
          {eyebrow && (
            <p className="m-0 text-xs font-medium text-[color:var(--portal-muted-foreground,#738096)] [overflow-wrap:anywhere]">
              {eyebrow}
            </p>
          )}
          <div
            className={cn(
              "flex min-w-0 flex-wrap items-center gap-2",
              eyebrow && "mt-1",
            )}
          >
            <SheetTitle
              className={cn(
                "m-0 min-w-0 text-[20px] leading-tight font-[650] tracking-[-0.03em]",
                wrapTitle || readable ? "[overflow-wrap:anywhere]" : "truncate",
                titleClassName,
              )}
            >
              {title}
            </SheetTitle>
            {meta}
          </div>
          <SheetDescription
            className={cn(
              hideDescription
                ? "sr-only"
                : "mt-1 mb-0 text-xs text-[color:var(--portal-muted-foreground,#738096)]",
              !hideDescription &&
                (wrapDescription || readable
                  ? "whitespace-normal break-words leading-5"
                  : "truncate"),
            )}
          >
            {description}
          </SheetDescription>
        </div>
      </div>
      <SidePanelClose label={closeLabel} disabled={closeDisabled} />
    </header>
  )
}

export function SidePanelClose({
  label,
  disabled,
}: {
  label: string
  disabled?: boolean
}) {
  return (
    <SheetClose asChild>
      <button
        type="button"
        className={cn(panelIconButton, "border-0 bg-transparent")}
        aria-label={label}
        disabled={disabled}
      >
        <CloseIcon width="16" height="16" />
      </button>
    </SheetClose>
  )
}

/** Scrolling content area between the header and footer. Accepts a `ref`. */
export function SidePanelBody({
  className,
  density = "default",
  ...props
}: ComponentProps<"div"> & { density?: "default" | "compact" }) {
  const responsive = useContext(PanelLayoutContext) === "responsive"
  return (
    <div
      className={cn(
        "grid min-h-0 flex-1 content-start gap-5 overflow-y-auto overscroll-contain px-6 py-5 max-[560px]:px-5",
        responsive && "@container min-w-0 grid-cols-[minmax(0,1fr)]",
        density === "compact" &&
          "gap-4 text-xs [&_:is(input,textarea,button)]:text-xs",
        className,
      )}
      {...props}
    />
  )
}

/** Footer pinned to the bottom of the panel. Right-aligned by default. */
export function SidePanelFooter({
  className,
  ...props
}: HTMLAttributes<HTMLElement>) {
  const responsive = useContext(PanelLayoutContext) === "responsive"
  return (
    <footer
      className={cn(
        "flex flex-none items-center justify-end gap-2 border-t border-[color:var(--portal-border,#eceef1)] px-6 py-4 empty:hidden max-[560px]:px-5",
        responsive && "flex-wrap",
        className,
      )}
      {...props}
    />
  )
}

const buttonStyles = {
  primary: panelAssignButton,
  secondary: panelSecondaryButton,
  danger: panelDangerSolidButton,
} as const

/** Standard panel button: primary (navy), secondary (outline), or danger (red). */
export function SidePanelButton({
  variant = "primary",
  className,
  type = "button",
  ...props
}: Omit<ComponentProps<typeof Button>, "variant"> & {
  variant?: keyof typeof buttonStyles
}) {
  return (
    <Button
      type={type}
      variant={variant === "secondary" ? "outline" : "default"}
      className={cn(buttonStyles[variant], className)}
      {...props}
    />
  )
}

/**
 * Titled group of form fields in a two-column grid. Uses fieldset/legend
 * rather than headings, so the panel keeps a single heading.
 */
export function SidePanelFieldset({
  title,
  description,
  className,
  children,
}: {
  title: string
  description?: string
  className?: string
  children: ReactNode
}) {
  const responsive = useContext(PanelLayoutContext) === "responsive"
  return (
    <fieldset
      className={cn(
        "m-0 grid min-w-0 gap-x-4 gap-y-1 border-0 border-t border-[color:var(--portal-border,#eceef1)] p-0 pt-5 first-of-type:border-t-0 first-of-type:pt-0",
        responsive
          ? "gap-y-3 @sm:grid-cols-[repeat(2,minmax(0,1fr))] [&>legend]:@sm:col-span-2 [&>.sm\\:col-span-2]:col-[1/-1]"
          : "sm:grid-cols-2",
        className,
      )}
    >
      <legend className="float-left mb-3 w-full p-0 sm:col-span-2">
        <span className="block text-[13px] font-[650] tracking-[-0.01em] text-foreground">
          {title}
        </span>
        {description && (
          <span className="mt-0.5 block text-[11px] font-normal text-[color:var(--portal-muted-foreground,#738096)]">
            {description}
          </span>
        )}
      </legend>
      {children}
    </fieldset>
  )
}

/** Titled read-only section, e.g. "Employment information". */
export function SidePanelSection({
  title,
  action,
  className,
  children,
}: {
  title: string
  /** Optional control aligned with the title. */
  action?: ReactNode
  className?: string
  children: ReactNode
}) {
  const id = useId()
  const readable = useContext(PanelReadabilityContext)
  return (
    <section aria-labelledby={id} className={cn("grid gap-3", className)}>
      <div className="flex min-w-0 items-center justify-between gap-3">
        <h3
          id={id}
          className={cn(
            "m-0 min-w-0 break-words font-[650] tracking-[-0.01em]",
            readable ? "text-sm" : "text-[13px]",
          )}
        >
          {title}
        </h3>
        {action}
      </div>
      {children}
    </section>
  )
}

type DetailLayout = "inline" | "stacked" | "rows" | "summary"

const DetailLayoutContext = createContext<DetailLayout>("inline")

/**
 * Label/value list. Pair with DetailItem.
 * - `inline` (default): bordered box, label left and value right.
 * - `stacked`: two-column grid (one column on narrow screens), label above
 *   value, for longer values such as references and names.
 * - `summary`: prominent values that wrap into one column on phones.
 * - `rows`: full-width 14px label/value rows with dividers, for page content.
 */
export function DetailList({
  layout = "inline",
  className,
  ...props
}: HTMLAttributes<HTMLDListElement> & { layout?: DetailLayout }) {
  return (
    <DetailLayoutContext.Provider value={layout}>
      <dl
        className={cn(
          layout === "stacked"
            ? "m-0 grid grid-cols-2 gap-x-5 max-[450px]:grid-cols-1"
            : layout === "summary"
              ? "m-0 grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/40 p-4 max-[450px]:grid-cols-1"
              : "m-0 grid divide-y divide-[color:var(--portal-border,#eceef1)]",
          layout === "inline" &&
            "rounded-lg border border-[color:var(--portal-border,#e8ebef)] px-3.5",
          className,
        )}
        {...props}
      />
    </DetailLayoutContext.Provider>
  )
}

export function DetailItem({
  label,
  emphasis = false,
  className,
  children,
}: {
  label: string
  emphasis?: boolean
  className?: string
  children?: ReactNode
}) {
  const layout = useContext(DetailLayoutContext)
  const readable = useContext(PanelReadabilityContext)
  const empty = children === null || children === undefined || children === ""
  const value = empty ? (
    <span className="font-normal text-[color:var(--portal-muted-foreground,#94a3b8)]">
      Not provided
    </span>
  ) : (
    children
  )
  if (layout === "summary") {
    return (
      <div className={cn("min-w-0", className)}>
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd
          className={cn(
            "mt-1 ml-0 font-medium tabular-nums [overflow-wrap:anywhere]",
            emphasis && "text-lg font-semibold",
          )}
        >
          {value}
        </dd>
      </div>
    )
  }
  if (layout === "stacked") {
    return (
      <div
        className={cn(
          "min-w-0 border-b border-[color:var(--portal-border,#eceef1)] py-3",
          className,
        )}
      >
        <dt className="text-[11px] text-[color:var(--portal-secondary-text,#52627a)]">
          {label}
        </dt>
        <dd className="mt-1.5 ml-0 text-xs font-medium [overflow-wrap:anywhere]">
          {value}
        </dd>
      </div>
    )
  }
  return (
    <div
      className={cn(
        "flex min-w-0 items-baseline justify-between gap-4 py-2.5",
        className,
      )}
    >
      <dt
        className={cn(
          layout === "rows"
            ? "min-w-0 text-sm [overflow-wrap:anywhere]"
            : readable
              ? "min-w-0 max-w-[50%] break-words text-xs font-medium text-muted-foreground"
              : "flex-none text-[11px] font-medium text-[color:var(--portal-muted-foreground,#738096)]",
          emphasis && "font-bold text-foreground",
        )}
      >
        {label}
      </dt>
      <dd
        className={cn(
          "m-0 min-w-0 text-right font-medium break-words text-foreground",
          layout === "rows" || readable ? "text-sm" : "text-xs",
          emphasis && "font-bold",
        )}
      >
        {value}
      </dd>
    </div>
  )
}

/** Load-error state with a retry action. */
export function SidePanelError({
  message,
  onRetry,
}: {
  message: string
  onRetry: () => void
}) {
  return (
    <div
      role="alert"
      className="grid min-h-40 place-content-center gap-3 text-center text-xs text-[color:var(--portal-muted-foreground,#7183a2)]"
    >
      <p className="m-0">{message}</p>
      <button
        type="button"
        className={cn(
          "cursor-pointer justify-self-center rounded border-0 bg-transparent p-1 font-semibold text-[color:var(--portal-selected-text,#244993)] underline-offset-4 hover:underline",
          focusRing,
        )}
        onClick={onRetry}
      >
        Try again
      </button>
    </div>
  )
}

/**
 * Inline error banner (e.g. a failed save) shown at the top of a body.
 * Kept for existing callers; new code can use `Alert` directly.
 */
export function SidePanelAlert({ children }: { children: ReactNode }) {
  return <Alert>{children}</Alert>
}
