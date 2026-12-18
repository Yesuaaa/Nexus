"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { publicActionClass } from "@/features/landing/components/public-button-styles"
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion"
import { cn } from "@/lib/utils"
import type { ShowcaseCard } from "../model/showcase-projects"
import {
  ProjectCover,
  ProjectCoverWipe,
  type ProjectWipeDirection,
} from "./project-cover"
import { ProjectName } from "./project-name"

export function FeaturedProjects({ projects }: { projects: ShowcaseCard[] }) {
  const [selection, setSelection] = useState<{
    index: number
    wipe: ProjectWipeDirection | null
  }>({ index: 0, wipe: null })
  const reducedMotion = usePrefersReducedMotion()
  const active = Math.min(selection.index, projects.length - 1)
  const project = projects[active]
  if (!project) return null

  return (
    <section
      aria-label="Featured projects"
      data-featured-project-reveal
      className="group/featured relative isolate mb-[clamp(2.5rem,6cqw,5.5rem)] flex min-h-[clamp(22rem,40cqw,34rem)] flex-col justify-center gap-6 overflow-hidden rounded-(--featured-project-radius) bg-(--landing-midnight) p-[clamp(1.5rem,5cqw,4rem)] text-white [--featured-project-radius:clamp(1rem,2cqw,1.5rem)]"
    >
      <ProjectCover
        image={project.image}
        sizes="(max-width: 1596px) 100vw, 1500px"
        className="absolute inset-0 -z-10 bg-(--landing-midnight)"
        imageClassName="object-[62%_center] motion-safe:group-hover/featured:scale-[1.045]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-linear-to-r from-[#07132e]/95 via-[#07132e]/60 via-42% to-[#07132e]/10"
        />
        {selection.wipe && !reducedMotion && (
          <ProjectCoverWipe
            key={active}
            direction={selection.wipe}
            onComplete={() =>
              setSelection((current) =>
                current === selection ? { ...current, wipe: null } : current,
              )
            }
          />
        )}
      </ProjectCover>
      <div className="max-w-[27rem]">
        <ProjectName
          key={project.slug}
          name={project.name}
          className="featured-project-name !text-[clamp(3rem,7.5cqw,6.5rem)] !leading-none !font-bold !tracking-[-0.075em]"
          reveal
        />
        <p
          key={project.slug + "-type"}
          data-hero-fade
          className="pt-3 text-[clamp(1rem,1.8cqw,1.375rem)] font-medium"
        >
          {project.type}
        </p>
        <Button
          asChild
          className={`${publicActionClass} mt-6 min-h-11 gap-3 border-white bg-white px-4 font-semibold text-(color:--landing-action) group-hover/featured:bg-transparent group-hover/featured:text-white hover:text-white focus-visible:text-white motion-safe:group-hover/featured:[--public-arrow-offset:5px]`}
        >
          <Link
            href={`/explore/projects/${project.slug}`}
            aria-label={`View project: ${project.name}`}
          >
            View project <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </Button>
      </div>
      {projects.length > 1 && (
        <div
          role="group"
          aria-label="Choose featured project"
          className="flex flex-wrap gap-2 self-end sm:absolute sm:right-8 sm:bottom-8"
        >
          {projects.map((item, index) => (
            <button
              key={item.slug}
              type="button"
              aria-label={`Show ${item.name}`}
              aria-pressed={index === active}
              className={cn(
                "group rounded-lg focus-visible:outline-white! motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out motion-safe:hover:-translate-y-1 motion-safe:focus-visible:-translate-y-1",
                index === active && "outline-1 outline-offset-2 outline-white",
              )}
              onClick={() => {
                if (index === active) return
                setSelection({
                  index,
                  wipe: reducedMotion
                    ? null
                    : index > active
                      ? "next"
                      : "previous",
                })
              }}
            >
              <ProjectCover
                as="span"
                image={item.image}
                sizes="86px"
                className="aspect-[1.6] w-[clamp(3.25rem,6.7cqw,5.25rem)] rounded-[inherit]"
              />
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
