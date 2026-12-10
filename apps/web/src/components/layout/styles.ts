export const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--portal-ring,#294a9b)]"

export const iconButtonClass = `grid size-9 flex-none place-items-center rounded-lg border-0 bg-transparent text-[color:var(--portal-muted-foreground,#667b9e)] cursor-pointer hover:bg-[var(--portal-hover,#e9eef5)] hover:text-[color:var(--portal-selected-text,#203a78)] ${focusRing}`

// Fills the viewport below the global topbar: 8px gaps + 60px topbar
// (6px + 58px on phones).
export const contentClass =
  "mt-2 min-h-[calc(100dvh-var(--portal-topbar-height,60px)-24px)] rounded-[13px] border border-[color:var(--portal-border,#dedede)] bg-background max-[767px]:mt-1.5 max-[767px]:min-h-[calc(100dvh-var(--portal-topbar-height,58px)-18px)]"

export const dashboardHeroSurface =
  "portal-content-card bg-[var(--portal-elevated,white)]"
export const dashboardCardSurface =
  "portal-content-card bg-[color-mix(in_srgb,var(--background)_50%,var(--portal-canvas)_50%)] [body[data-portal-appearance=dark]_&]:bg-[color-mix(in_srgb,var(--background)_55%,var(--card)_45%)]"
