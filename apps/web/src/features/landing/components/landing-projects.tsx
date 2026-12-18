"use client"

import { useState, type ReactNode } from "react"
import Image from "next/image"
import Link from "next/link"
import { ArrowUpRight, Plus } from "lucide-react"
import { AnimatePresence } from "motion/react"
import { Button } from "@/components/ui/button"
import { PublicPagination } from "@/components/ui/public-pagination"
import { GridViewIcon, ListViewIcon } from "@/components/ui/view-icons"
import { ViewCrossfadePanel } from "@/components/ui/view-crossfade"
import type { ShowcaseCard } from "@/features/projects/model/showcase-projects"
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion"
import { publicContentWidth } from "./landing-layout"
import { LandingRevealLine } from "./landing-reveal"

const projectViews = [
  { value: "gallery", label: "Gallery", icon: GridViewIcon },
  { value: "list", label: "List", icon: ListViewIcon },
] as const

const projectControlClass =
  "min-h-11 cursor-pointer gap-1.5 bg-transparent px-0 text-sm font-medium hover:bg-transparent hover:text-(color:--landing-action)"

type GalleryWipe = "previous" | "next"

function ProjectCover({
  project,
  className,
  sizes,
  children,
}: {
  project: ShowcaseCard
  className: string
  sizes: string
  children?: ReactNode
}) {
  return (
    <div
      className={`relative overflow-hidden bg-(--landing-line) ${className}`}
    >
      <Image
        src={project.image}
        alt=""
        fill
        sizes={sizes}
        unoptimized={project.image.startsWith("https://")}
        className="object-cover transition-transform duration-500 ease-out motion-safe:group-hover:scale-[1.045] motion-safe:group-focus-visible:scale-[1.045]"
      />
      {children}
    </div>
  )
}

function ProjectGallery({
  projects,
  conceptsOnly,
  wipe,
  onWipeComplete,
}: {
  projects: ShowcaseCard[]
  conceptsOnly: boolean
  wipe: GalleryWipe | null
  onWipeComplete: () => void
}) {
  return (
    <div className="grid gap-7 md:grid-cols-[minmax(0,1.56fr)_minmax(0,1fr)]">
      {/* Keep the frames in place as their images change. */}
      {projects.map((project, index) => (
        <article
          key={index}
          className={index === 1 ? "hidden md:block" : undefined}
        >
          <Link
            href={`/explore/projects/${project.slug}`}
            aria-label={project.name}
            className="group block rounded-[clamp(0.875rem,1.5vw,1.5rem)]"
          >
            <ProjectCover
              project={project}
              className="aspect-[4/3] rounded-[inherit] md:h-[min(40cqw,37.5rem)] md:aspect-auto"
              sizes={
                index === 0
                  ? "(max-width: 767px) 100vw, (max-width: 1596px) 60vw, 900px"
                  : "(max-width: 1596px) 39vw, 580px"
              }
            >
              {wipe && (
                <span
                  aria-hidden="true"
                  data-project-cover-wipe={wipe}
                  className="pointer-events-none absolute inset-0 bg-(--landing-blue) motion-reduce:opacity-0"
                  onAnimationEnd={index === 0 ? onWipeComplete : undefined}
                />
              )}
            </ProjectCover>
            <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h3 className="text-[clamp(1.5rem,2.5vw,2.25rem)] leading-tight font-semibold tracking-[-0.055em]">
                {project.name}
              </h3>
              <p className="text-sm text-(color:--landing-muted)">
                {project.type}
              </p>
            </div>
            {!conceptsOnly && project.fictional && (
              <p className="mt-1 text-xs text-(color:--landing-muted)">
                Fictional example
              </p>
            )}
          </Link>
        </article>
      ))}
    </div>
  )
}

function ProjectList({
  projects,
  conceptsOnly,
}: {
  projects: ShowcaseCard[]
  conceptsOnly: boolean
}) {
  return (
    <ul className="divide-y divide-(--landing-line) border-y border-(--landing-line)">
      {projects.map((project) => (
        <li key={project.slug}>
          <Link
            href={`/explore/projects/${project.slug}`}
            aria-label={project.name}
            className="group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3.5 md:grid-cols-[auto_minmax(0,1.3fr)_minmax(0,1fr)_auto] md:gap-x-[clamp(1.5rem,4vw,3rem)]"
          >
            <ProjectCover
              project={project}
              className="row-span-2 aspect-[5/3] w-20 rounded-md sm:w-36 md:row-span-1"
              sizes="(max-width: 639px) 80px, 144px"
            />
            <div className="min-w-0 self-end md:self-auto">
              <h3 className="text-[clamp(1.125rem,2.4vw,2.125rem)] leading-tight font-semibold tracking-[-0.055em] wrap-break-word">
                {project.name}
              </h3>
              {!conceptsOnly && project.fictional && (
                <p className="mt-1 text-xs text-(color:--landing-muted)">
                  Fictional example
                </p>
              )}
            </div>
            <p className="col-start-2 self-start text-sm text-(color:--landing-muted) md:col-start-auto md:self-auto">
              {project.type}
            </p>
            <Plus
              size={20}
              aria-hidden="true"
              className="col-start-3 row-start-1 row-span-2 md:col-start-auto md:row-start-auto md:row-span-1"
            />
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function LandingProjects({ projects }: { projects: ShowcaseCard[] }) {
  const [view, setView] =
    useState<(typeof projectViews)[number]["value"]>("gallery")
  const [gallery, setGallery] = useState<{
    page: number
    wipe: GalleryWipe | null
  }>({ page: 1, wipe: null })
  const reducedMotion = usePrefersReducedMotion()
  const count = projects.length
  if (!count) return null

  const current = Math.min(gallery.page, count) - 1
  const visibleProjects =
    count > 1
      ? [projects[current], projects[(current + 1) % count]]
      : [projects[current]]
  const conceptsOnly = projects.every((project) => project.fictional)
  const content =
    view === "gallery" ? (
      <div>
        <ProjectGallery
          projects={visibleProjects}
          conceptsOnly={conceptsOnly}
          wipe={gallery.wipe}
          onWipeComplete={() =>
            setGallery((state) =>
              state === gallery ? { ...state, wipe: null } : state,
            )
          }
        />
        <PublicPagination
          label="Project gallery pages"
          status={`Project ${current + 1} of ${count}: ${projects[current].name}`}
          page={current + 1}
          pageCount={count}
          loop
          onPageChange={(page, direction) =>
            setGallery((state) =>
              state.wipe && !reducedMotion
                ? state
                : {
                    page,
                    wipe: reducedMotion ? null : direction,
                  },
            )
          }
        />
      </div>
    ) : (
      <ProjectList projects={projects} conceptsOnly={conceptsOnly} />
    )

  return (
    <section
      id="projects"
      aria-labelledby="home-projects-heading"
      className={`${publicContentWidth} @container pt-[clamp(2.5rem,5vw,5.5rem)] pb-[clamp(2.5rem,4.5vw,5rem)]`}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2
          id="home-projects-heading"
          data-scroll-reveal="heading"
          className="text-[clamp(2.25rem,5.1vw,5rem)] leading-[1.06] font-bold tracking-[-0.065em]"
        >
          <LandingRevealLine>
            {conceptsOnly ? "Concept" : "Selected"}
          </LandingRevealLine>{" "}
          <LandingRevealLine delay={80}>projects</LandingRevealLine>
        </h2>
        <div role="group" aria-label="Project view" className="flex gap-5">
          {projectViews.map(({ value, label, icon: Icon }) => (
            <Button
              key={value}
              type="button"
              variant="ghost"
              size="sm"
              aria-pressed={view === value}
              onClick={() => {
                if (value === view) return
                setGallery(({ page }) => ({ page, wipe: null }))
                setView(value)
              }}
              className={`${projectControlClass} text-(color:--landing-muted) aria-pressed:text-(color:--landing-action)`}
            >
              <Icon size={16} aria-hidden="true" /> {label}
            </Button>
          ))}
        </div>
      </div>

      <div className="mt-[clamp(1.5rem,4vw,3.5rem)] grid">
        {reducedMotion ? (
          content
        ) : (
          <AnimatePresence initial={false}>
            <ViewCrossfadePanel key={view} view={view}>
              {content}
            </ViewCrossfadePanel>
          </AnimatePresence>
        )}
      </div>

      <div className="mt-4 flex justify-end">
        <Link
          href="/explore/projects"
          className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-(color:--landing-action) hover:underline hover:underline-offset-4"
        >
          View all projects <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </section>
  )
}
