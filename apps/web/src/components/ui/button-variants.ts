import { cva } from "class-variance-authority"
import { rowActionButton } from "./row-action-styles"
import { pillTones } from "./pill"

/**
 * Colour sets for the portal's buttons. Exported for class constants that
 * compose their own shape (e.g. panel-styles); prefer `buttonVariants` or
 * `<Button variant>` everywhere else.
 */
export const buttonTones = {
  /** EXP navy primary action. */
  brand:
    "bg-[var(--portal-brand,#203f8c)] text-white hover:bg-[var(--portal-brand-hover,#172f70)] disabled:hover:bg-[var(--portal-brand,#203f8c)]",
  /** Bordered secondary action in navy text. */
  brandOutline:
    "border border-[color:var(--portal-border,#d7e0ee)] bg-background text-[color:var(--portal-selected-text,#24437e)] hover:bg-[var(--portal-hover,#f1f5fc)] disabled:hover:bg-background",
  /** Destructive action. */
  danger:
    "bg-[var(--portal-danger-action,#bc3649)] text-white hover:bg-[var(--portal-danger-action-hover,#a42f40)] disabled:hover:bg-[var(--portal-danger-action,#bc3649)]",
} as const
export const conversationRowTones = {
  selected: "bg-[var(--portal-brand,#203f8c)] text-white",
  idle: "text-[color:var(--portal-foreground,#182235)] hover:bg-[var(--portal-hover,#e9eef5)] hover:text-[color:var(--portal-selected-text,#203a78)]",
} as const
// Hover uses plain `hover:` (not `hover:enabled:`) so it also works on links;
// the `disabled:hover:` reset keeps disabled raw <button>s from darkening.

const outlineButton =
  "border border-input bg-background hover:bg-accent hover:text-accent-foreground"

// Shared by interactive buttons and server-rendered navigation links.
export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium transition-[color,background-color,border-color,scale] duration-[180ms] ease-[cubic-bezier(0.2,1.1,0.4,1)] active:scale-[0.98] active:duration-[90ms] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        outline: outlineButton,
        filterClear:
          "min-h-[34px] gap-1.5 rounded-lg border-0 bg-transparent px-2 text-xs font-semibold text-[color:var(--portal-selected-text,#294a9b)] hover:bg-[var(--portal-hover,#eef2fa)]",
        ghost: "bg-transparent hover:bg-accent hover:text-accent-foreground",
        link: "text-sm text-[color:var(--portal-selected-text,#244993)] underline-offset-4 hover:underline",
        conversation: conversationRowTones.idle,
        conversationSelected: conversationRowTones.selected,
        brand: buttonTones.brand,
        brandOutline: buttonTones.brandOutline,
        danger: buttonTones.danger,
        rowAction: rowActionButton,
        actionInfo: pillTones.info + " hover:brightness-95",
        actionWarning: pillTones.warning + " hover:brightness-95",
      },
      size: {
        default: "h-9 px-4 text-sm",
        boardAction: "h-8 w-8 p-0 text-xs",
        boardCard:
          "min-h-11 w-full flex-col items-start justify-start gap-1 whitespace-normal px-3 py-2 text-left text-xs",
        inboxRow:
          "min-h-20 w-full items-start justify-start gap-3 whitespace-normal px-4 py-3 text-left text-xs",
        shortcutTile:
          "min-h-11 whitespace-normal px-2 py-2 text-center text-xs @min-[18rem]/shortcuts:min-h-20 @min-[18rem]/shortcuts:flex-col",
        shortcut:
          "min-h-10 justify-start whitespace-normal px-2.5 py-1.5 text-left text-xs",
        /** Compact inline action. */
        sm: "h-8 px-3 text-xs",
        actionPill:
          "min-h-8 max-w-full rounded-full whitespace-normal px-3 py-1.5 text-left text-xs",
        /** Side-panel and toolbar buttons. */
        panel: "h-[34px] rounded-lg px-3 text-xs font-semibold",
        /** Selectable project rows inside a side panel. */
        panelItem: "min-h-16 rounded-lg px-4 py-3 text-sm font-semibold",
        /** Page-header actions (e.g. "Create Employee"). */
        header:
          "min-h-[34px] gap-[7px] rounded-lg px-[13px] text-xs leading-[1.2] font-semibold",
        /** Dialog footer buttons. */
        modal:
          "min-h-[38px] gap-[7px] rounded-[9px] px-[15px] text-xs leading-[1.2] font-semibold",
        /** Full-size touch target used on profile and settings forms. */
        touch: "min-h-11 px-4 text-xs",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
)
