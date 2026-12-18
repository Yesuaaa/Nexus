import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import { HistoryBackLink } from "@/components/ui/history-back-link"
import { LandingContact } from "@/features/landing/components/landing-contact"
import { LandingHeroRings } from "@/features/landing/components/landing-hero-rings"
import {
  publicContentWidth,
  publicPaletteClass,
} from "@/features/landing/components/landing-layout"
import { LandingRevealLine } from "@/features/landing/components/landing-reveal"
import { buttonPrimaryClass } from "@/features/landing/components/public-button-styles"
import { ShowcaseImageGrid } from "../components/showcase-image-grid"
import { showcaseImageLayouts } from "../model/showcase-images"
import type { ShowcaseProject } from "../model/showcase-projects"
import "./public-project-detail-page.css"

const catalogPath = "/explore/projects"

export function PublicProjectDetailPage({
  project,
}: {
  project: ShowcaseProject | null
}) {
  return (
    <div className={`public-project-detail ${publicPaletteClass}`}>
      <article
        className={`${publicContentWidth} pb-[clamp(3.5rem,7vw,6rem)]`}
        aria-labelledby="project-detail-heading"
      >
        <HistoryBackLink
          href={catalogPath}
          data-project-back-link
          className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-(color:--landing-action) hover:text-(color:--landing-action-hover)"
        />
        {project ? (
          <ProjectContent project={project} />
        ) : (
          <div className="mt-7 rounded-xl border border-(--landing-line) px-6 py-10 sm:px-10">
            <h1 id="project-detail-heading" className="project-detail-heading">
              Project details unavailable
            </h1>
            <p className="mt-4 text-(color:--landing-muted)">
              Please try again shortly.
            </p>
          </div>
        )}
      </article>
      {project && <LandingContact href="/explore/services" />}
    </div>
  )
}

function ProjectContent({ project }: { project: ShowcaseProject }) {
  const images = [project.image, ...(project.additionalImages ?? [])]
  const layout =
    showcaseImageLayouts.find(
      ({ id, count }) =>
        id === project.galleryLayout && count === images.length,
    ) ?? showcaseImageLayouts[0]
  const details = [
    { label: "Client", value: project.client },
    { label: "Service", value: project.type },
    ...(project.year === null ? [] : [{ label: "Year", value: project.year }]),
  ]

  return (
    <>
      <div className="mt-[clamp(1rem,2.8vw,2.75rem)] mb-[clamp(1.75rem,4vw,3.5rem)] grid items-center gap-x-[clamp(2rem,5vw,5rem)] gap-y-5 min-[850px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-4">
          <h1
            id="project-detail-heading"
            aria-label={project.name}
            className="project-detail-heading min-w-0"
            data-hero-reveal
          >
            <LandingRevealLine>
              {project.name}
              {!/[.!?…]$/.test(project.name) && (
                <span className="text-(color:--landing-action)">.</span>
              )}
            </LandingRevealLine>
          </h1>
          <LandingHeroRings className="aspect-[2.75] w-[clamp(4.5rem,8vw,8.875rem)]" />
        </div>
        <div data-hero-fade>
          {project.fictional && (
            <p className="mb-2 text-sm font-semibold text-(color:--landing-action)">
              Fictional example
            </p>
          )}
          <p className="max-w-[42ch] text-[clamp(1rem,1.4vw,1.25rem)] leading-relaxed whitespace-pre-line wrap-break-word text-(color:--landing-muted)">
            {project.description}
          </p>
        </div>
      </div>
      <dl
        data-hero-fade
        className="grid grid-cols-2 gap-x-4 gap-y-4 border-y border-(--landing-line) py-4 text-sm sm:grid-cols-[repeat(3,minmax(0,14rem))] sm:gap-x-8 sm:py-5"
      >
        {details.map(({ label, value }) => (
          <div key={label} className="min-w-0">
            <dt className="text-(color:--landing-muted)">{label}</dt>
            <dd className="mt-1 font-semibold wrap-break-word">{value}</dd>
          </div>
        ))}
      </dl>
      <div
        role="group"
        aria-label="Project images"
        className="mt-[clamp(1.5rem,3.5vw,3rem)]"
      >
        <ShowcaseImageGrid
          layout={layout}
          images={images}
          className="[&>span]:rounded-[clamp(0.65rem,1.4vw,1.375rem)] [&>span]:bg-(--landing-line)"
        />
      </div>
      <div className="mt-[clamp(1.75rem,4vw,3.25rem)]">
        <Link
          href={catalogPath}
          data-project-back-link
          className={buttonPrimaryClass}
        >
          View all projects <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </>
  )
}
