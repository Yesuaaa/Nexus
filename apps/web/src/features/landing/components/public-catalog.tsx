import type { ChangeEventHandler, Ref } from "react"
import { ManagementViewToggle } from "@/components/layout/management-view-toggle"
import { SearchField } from "@/components/ui/search-field"
import { TabsList, TabsTrigger } from "@/components/ui/tabs"
import { GridViewIcon, ListViewIcon } from "@/components/ui/view-icons"
import { LandingHeroRings } from "./landing-hero-rings"
import { LandingRevealLine } from "./landing-reveal"
import "./public-catalog.css"

const catalogViews = [
  { value: "grid", label: "Grid view", icon: GridViewIcon },
  { value: "list", label: "List view", icon: ListViewIcon },
] as const

export type CatalogView = (typeof catalogViews)[number]["value"]

export function PublicCatalogHero({
  headingId,
  prefix = "Our",
  subject,
  description,
}: {
  headingId: string
  prefix?: string
  subject: string
  description: string
}) {
  return (
    <section aria-labelledby={headingId} className="public-catalog-hero">
      <h1 id={headingId} data-hero-reveal>
        <LandingRevealLine>{prefix}</LandingRevealLine>{" "}
        <LandingRevealLine delay={80} className="text-(color:--catalog-blue)">
          {subject}.
        </LandingRevealLine>
      </h1>
      <LandingHeroRings className="public-catalog-rings" />
      <p data-hero-fade>{description}</p>
    </section>
  )
}

export function PublicCatalogToolbar({
  id,
  searchId,
  toolbarRef,
  labels,
  tabs,
  activeTab,
  total,
  search,
  view,
  onSearchChange,
  onViewChange,
}: {
  id: string
  searchId: string
  toolbarRef?: Ref<HTMLDivElement>
  labels: { categories: string; search: string; view: string }
  tabs: readonly (readonly [value: string, label: string])[]
  activeTab: string
  total?: number
  search: string
  view: CatalogView
  onSearchChange: ChangeEventHandler<HTMLInputElement>
  onViewChange: (view: CatalogView) => void
}) {
  return (
    <div id={id} ref={toolbarRef} className="public-catalog-toolbar">
      <TabsList
        aria-label={labels.categories}
        variant="underline"
        indicatorValue={activeTab}
        className="public-catalog-tabs w-auto gap-x-5 gap-y-0 border-b-0 px-0 max-[560px]:px-0"
      >
        {tabs.map(([value, label], index) => (
          <TabsTrigger
            key={value}
            value={value}
            variant="underline"
            className="public-catalog-tab"
          >
            {label}
            {index === 0 && total !== undefined && (
              <sup className="ml-0.5 text-[0.7em]" aria-hidden="true">
                {total}
              </sup>
            )}
          </TabsTrigger>
        ))}
      </TabsList>
      <div className="public-catalog-controls">
        <div role="search" className="min-w-0 flex-1">
          <SearchField
            id={searchId}
            name="q"
            label={labels.search}
            fullWidth
            containerClassName="public-catalog-search h-9 bg-(--catalog-control)"
            maxLength={120}
            placeholder={labels.search}
            value={search}
            onChange={onSearchChange}
          />
        </div>
        <ManagementViewToggle
          active={view}
          views={catalogViews}
          ariaLabel={labels.view}
          iconOnly
          className="gap-0.5 border-0 bg-transparent p-0"
          onChange={onViewChange}
        />
      </div>
    </div>
  )
}
