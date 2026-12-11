export const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--portal-ring,#294a9b)]"

export const iconButtonClass = `grid size-9 flex-none place-items-center rounded-lg border-0 bg-transparent text-[color:var(--portal-muted-foreground,#667b9e)] cursor-pointer hover:bg-[var(--portal-hover,#e9eef5)] hover:text-[color:var(--portal-selected-text,#203a78)] ${focusRing}`

// Fills the viewport below the global topbar: 8px gaps + 60px topbar
// (6px + 58px on phones).
export const contentClass =
  "mt-2 min-h-[calc(100dvh-var(--portal-topbar-height,60px)-24px)] rounded-[13px] border border-[color:var(--portal-border,#dedede)] bg-background max-[767px]:mt-1.5 max-[767px]:min-h-[calc(100dvh-var(--portal-topbar-height,58px)-18px)]"

export const dashboardPageClass = "mt-2 min-w-0 max-[767px]:mt-1.5"
export const dashboardGap = "gap-2 max-[767px]:gap-1.5"
export const dashboardSummaryGrid =
  "grid min-w-0 gap-2 max-[767px]:gap-1.5 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]"
export const dashboardMetricGrid =
  "grid grid-cols-2 gap-2 self-start max-[767px]:gap-1.5 max-[560px]:grid-cols-2"
export const dashboardHeroFrame =
  "min-w-0 rounded-xl border border-[color:var(--portal-border,#e7e5e4)] p-[clamp(24px,4vw,40px)]"
export const dashboardHeroTitle =
  "[&_h1]:text-[clamp(30px,4vw,48px)] [&_h1]:leading-[1.02] [&_h1]:font-bold [&_h1]:uppercase"
export const dashboardHeroSurface =
  "portal-content-card bg-[var(--portal-elevated,white)]"
export const dashboardCard =
  "min-w-0 rounded-xl border border-[color:var(--portal-border,#e7e5e4)] bg-background p-5"
export const dashboardCardHeader =
  "-mx-5 -mt-5 mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-5 py-2.5"
export const dashboardCardTitle = "text-xl font-bold tracking-tight uppercase"
export const dashboardCardSurface =
  "portal-content-card bg-[color-mix(in_srgb,var(--background)_50%,var(--portal-canvas)_50%)] [body[data-portal-appearance=dark]_&]:bg-[color-mix(in_srgb,var(--background)_55%,var(--card)_45%)]"
