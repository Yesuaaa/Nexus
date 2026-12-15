import Link from "next/link"
import Image from "next/image"
import { ArrowUpRight } from "lucide-react"
import { cn } from "@/lib/utils"
import type { ShowcaseCard } from "../model/showcase-projects"
import { HeroStats } from "@/features/landing/components/hero-stats"
import { ProjectsHeroLink } from "./projects-hero-link"

type ProjectShowcaseCardProps = { project: ShowcaseCard } & (
  | { placement: "hero"; stats: { value: number; label: string }[] | null }
  | { placement?: "gallery"; number: number; aspect: "wide" | "tall" }
)

const galleryRevealClass =
  "opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-within:opacity-100 motion-reduce:transition-none [@media(hover:none)]:opacity-100"

export function ProjectShowcaseCard(props: ProjectShowcaseCardProps) {
  const { project } = props
  const inHero = props.placement === "hero"
  const Heading = inHero ? "h2" : "h3"

  return (
    <article
      data-projects-reveal
      data-projects-hero-origin={inHero ? "" : undefined}
      style={
        inHero
          ? undefined
          : {
              aspectRatio: props.aspect === "wide" ? "1.4" : "0.82",
              order: props.number,
            }
      }
      className={cn(
        "group relative w-full overflow-hidden bg-[#203f8c] text-white",
        inHero ? "min-h-56 rounded-3xl max-[1025px]:min-h-72" : "rounded-md",
      )}
    >
      {inHero && props.stats && <HeroStats stats={props.stats} />}
      {!inHero && (
        <>
          <Image
            src={project.image}
            alt=""
            fill
            unoptimized={project.image.startsWith("https://")}
            sizes="(max-width: 761px) 100vw, (max-width: 1360px) 50vw, 632px"
            className="object-cover"
          />
          <div
            aria-hidden="true"
            style={{ backgroundColor: "rgba(16, 43, 107, 0.6)" }}
            className={cn(
              "pointer-events-none absolute inset-0 z-10",
              galleryRevealClass,
            )}
          />
        </>
      )}
      {!inHero && (
        <span
          style={{ top: 4, left: 4 }}
          className={cn(
            "absolute z-20 text-sm font-semibold",
            galleryRevealClass,
          )}
        >
          CON — {String(props.number).padStart(2, "0")}
        </span>
      )}
      <div
        data-projects-hero-return-copy={inHero ? "" : undefined}
        className={cn(
          "absolute inset-0 z-20 flex flex-col",
          inHero
            ? "items-start justify-end p-6 sm:p-8"
            : cn(
                "items-center justify-center px-6 text-center",
                galleryRevealClass,
              ),
        )}
      >
        {inHero && (
          <p className="mb-2 text-sm font-medium text-white/85">Our work</p>
        )}
        <Heading
          className={cn(
            "!font-semibold !tracking-[-0.04em]",
            inHero
              ? "max-w-full pr-8 !text-[clamp(22px,2.5vw,34px)] !leading-tight wrap-break-word"
              : "!text-[clamp(24px,3vw,42px)]",
          )}
        >
          {inHero ? "Explore projects" : project.name}
        </Heading>
        <p className="mt-2 text-sm text-white/85">
          {inHero ? "Discover our project showcase" : project.type}
        </p>
        {!inHero && project.fictional && (
          <p className="mt-1 text-xs text-white/85">Fictional example</p>
        )}
        {inHero && (
          <ArrowUpRight
            className="absolute right-6 bottom-6 transition-transform group-hover:translate-x-1 group-hover:-translate-y-1 sm:right-8 sm:bottom-8"
            aria-hidden="true"
          />
        )}
      </div>
      {inHero ? (
        <ProjectsHeroLink
          label="Explore projects"
          className="absolute inset-0 z-30 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-white"
        />
      ) : (
        <Link
          href={`/explore/projects/${project.slug}`}
          data-project-card-link
          aria-label={`View ${project.name} project details`}
          className="absolute inset-0 z-30 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-white"
        />
      )}
    </article>
  )
}
