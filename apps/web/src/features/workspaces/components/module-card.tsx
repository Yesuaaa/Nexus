"use client"

import Link from "next/link"
import {
  Banknote,
  BriefcaseBusiness,
  Clock3,
  FolderKanban,
  ShieldCheck,
  UsersRound,
  WalletCards,
  type LucideIcon,
} from "lucide-react"
import { useHoverLabel } from "@/components/ui/use-hover-label"
import type { WorkspaceModule } from "../../dashboard/model/workspace-modules"
import {
  moduleRegistry,
  type WorkspaceModuleId,
} from "../model/module-registry"

const moduleIcons: Record<string, LucideIcon> = {
  services: BriefcaseBusiness,
  projects: FolderKanban,
  people: UsersRound,
  attendance: Clock3,
  administration: ShieldCheck,
  finance: WalletCards,
  payroll: Banknote,
}

const modulePalette: Partial<
  Record<WorkspaceModuleId, { background: string; accent: string }>
> = {
  "service-operations": { background: "#E1EDFF", accent: "#315C9B" },
  "project-management": { background: "#EEE5FF", accent: "#6945A0" },
  "people-hr": { background: "#DDF2E7", accent: "#347451" },
  "attendance-monitoring": { background: "#FBE4EA", accent: "#A34D69" },
  administration: { background: "#E3EAF0", accent: "#49647F" },
  "billing-finance": { background: "#FFF0D8", accent: "#91621D" },
}

export function ModuleCard({
  module,
  active = false,
}: {
  module: WorkspaceModule
  active?: boolean
}) {
  const { background, accent } = modulePalette[module.id] ?? {
    background: "#E3EAF0",
    accent: "#49647F",
  }
  const {
    labelRef,
    show: showHoverLabel,
    restore: restoreHoverLabel,
  } = useHoverLabel(module.title, "Coming Soon")
  const appearance = moduleRegistry[module.id]
  const Icon = moduleIcons[appearance.icon] ?? FolderKanban
  const cardClassName =
    "group flex w-full max-w-[280px] flex-none flex-col rounded-2xl text-center no-underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[color:var(--portal-ring,#2f5bff)] max-[1025px]:max-w-none max-[1025px]:flex-row max-[1025px]:items-center max-[1025px]:gap-4 max-[1025px]:border max-[1025px]:border-[color:var(--portal-border,#dedede)] max-[1025px]:p-3 max-[1025px]:text-left"

  const cardContent = (
    <>
      <span
        className="relative flex aspect-square w-full flex-col overflow-hidden rounded-2xl p-8 transition-shadow group-hover:shadow-md group-focus-visible:shadow-md motion-reduce:transition-none max-[1025px]:size-20 max-[1025px]:shrink-0 max-[1025px]:p-4"
        style={{
          backgroundColor:
            "color-mix(in srgb, " +
            background +
            " var(--portal-module-tint,100%), var(--portal-elevated,transparent))",
          color:
            "color-mix(in srgb, " +
            accent +
            " var(--portal-module-icon-tint,100%), var(--foreground))",
        }}
      >
        <span
          className="pointer-events-none absolute inset-0 bg-current/22 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
          aria-hidden="true"
        />
        <span className="relative flex h-full min-w-0 items-center justify-center">
          <Icon
            className="size-20 shrink-0 overflow-visible sm:size-24 max-[1025px]:size-10"
            color="currentColor"
            strokeWidth={1.35}
            aria-hidden="true"
          />
        </span>
      </span>
      <h2 className="mt-4 min-h-[65px] min-w-0 text-[clamp(20px,1.7vw,26px)] leading-[1.25] font-bold tracking-[-0.03em] text-[color:var(--portal-foreground,#172B4D)] max-[1025px]:mt-0 max-[1025px]:min-h-0 max-[1025px]:text-lg">
        <span ref={labelRef}>{module.title}</span>
      </h2>
    </>
  )

  if (module.placeholder) {
    return (
      <div
        aria-label={`${module.title} module coming soon`}
        aria-disabled="true"
        aria-current={active || undefined}
        tabIndex={0}
        className={`${cardClassName} cursor-default`}
        onMouseEnter={showHoverLabel}
        onMouseLeave={restoreHoverLabel}
        onFocus={showHoverLabel}
        onBlur={restoreHoverLabel}
      >
        {cardContent}
      </div>
    )
  }

  return (
    <Link
      href={module.href ?? "/module"}
      aria-label={`Open ${module.title} workspace`}
      aria-current={active || undefined}
      className={cardClassName}
    >
      {cardContent}
    </Link>
  )
}
