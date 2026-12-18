"use client"

import { useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { ViewCrossfadePanel } from "@/components/ui/view-crossfade"
import {
  publicContentWidth,
  publicPaletteClass,
} from "@/features/landing/components/landing-layout"
import {
  PublicCatalogHero,
  PublicCatalogToolbar,
  type CatalogView,
} from "@/features/landing/components/public-catalog"
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion"
import { FeaturedProjects } from "../components/featured-projects"
import { ProjectShowcaseCard } from "../components/project-showcase-card"
import type { ShowcaseCard } from "../model/showcase-projects"
import "./public-projects-page.css"

const allProjects = "all"

function projectCategory(type: string) {
  return `type-${encodeURIComponent(type.trim().toLowerCase())}`
}

export function PublicProjectsPage({
  projects,
}: {
  projects: ShowcaseCard[] | null
}) {
  const [category, setCategory] = useState(allProjects)
  const [search, setSearch] = useState("")
  const [view, setView] = useState<CatalogView>("list")
  const reducedMotion = usePrefersReducedMotion()
  const entries = projects ?? []
  const categories = new Map<string, string>()
  for (const { type } of entries) {
    if (!categories.has(projectCategory(type)))
      categories.set(projectCategory(type), type.trim())
  }

  const types = [...categories.values()]
  const conceptsOnly =
    entries.length > 0 && entries.every(({ fictional }) => fictional)
  const introduction =
    types.length > 0 && types.length <= 3
      ? `Explore ${conceptsOnly ? "concept" : "selected"} projects in ${new Intl.ListFormat("en").format(types.map((type) => type.toLowerCase()))}.`
      : "Explore our showcase of creative and digital work."
  const tabs = [[allProjects, "All projects"] as const, ...categories]
  const query = search.trim().toLowerCase()
  const matching = entries.filter(
    ({ name, client, type }) =>
      (category === allProjects || category === projectCategory(type)) &&
      [name, client, type].some((field) => field.toLowerCase().includes(query)),
  )
  const cards = matching.map((project) => (
    <ProjectShowcaseCard key={project.slug} project={project} view={view} />
  ))

  return (
    <div
      className={`public-catalog ${publicContentWidth} ${publicPaletteClass}`}
    >
      <PublicCatalogHero
        headingId="projects-heading"
        subject="projects"
        description={introduction}
      />
      <FeaturedProjects projects={entries.slice(0, 3)} />
      <Tabs
        value={category}
        onValueChange={setCategory}
        activationMode="manual"
      >
        <PublicCatalogToolbar
          id="projects-catalog"
          searchId="project-search"
          labels={{
            categories: "Project categories",
            search: "Search projects",
            view: "Project view",
          }}
          tabs={tabs}
          activeTab={category}
          total={projects?.length}
          search={search}
          view={view}
          onSearchChange={(event) => setSearch(event.target.value)}
          onViewChange={setView}
        />
        {tabs.map(([value]) =>
          value === category ? null : <TabsContent key={value} value={value} />,
        )}
        <TabsContent key={category} value={category} className="mt-0">
          {!matching.length ? (
            <p
              className="py-8 text-sm text-(color:--catalog-muted)"
              role="status"
            >
              {projects === null
                ? "Projects are temporarily unavailable."
                : entries.length
                  ? "No projects match your search or category."
                  : "No projects are currently showcased."}
            </p>
          ) : (
            <motion.div
              className="grid motion-reduce:transform-none! motion-reduce:opacity-100!"
              initial={reducedMotion ? false : { y: 3, opacity: 0.94 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{
                duration: reducedMotion ? 0 : 0.18,
                ease: "easeOut",
              }}
            >
              <AnimatePresence initial={false}>
                <ViewCrossfadePanel
                  key={view}
                  as="ul"
                  view={view}
                  reducedMotion={reducedMotion}
                  className="public-catalog-results project-catalog-results"
                >
                  {cards}
                </ViewCrossfadePanel>
              </AnimatePresence>
            </motion.div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
