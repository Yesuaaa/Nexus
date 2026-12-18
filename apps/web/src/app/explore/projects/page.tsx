import type { Metadata } from "next"
import { ChevronDown } from "lucide-react"
import { PublicServicesShell } from "@/features/public-services/components/public-services-shell"
import { ProjectsRevealMotion } from "@/features/projects/components/projects-hero-motion"
import { ProjectsHeroBackLink } from "@/features/projects/components/projects-hero-link"
import { ProjectShowcaseCard } from "@/features/projects/components/project-showcase-card"
import { listPublicProjects } from "@/features/projects/api/project-showcase.server"
import { publicHorizontalPadding } from "@/features/landing/components/landing-layout"
import { LandingRevealLine } from "@/features/landing/components/landing-reveal"
import { HeroStats } from "@/features/landing/components/hero-stats"
import { showcaseStats } from "@/features/projects/model/showcase-projects"
import {
  PinnedHero,
  ServiceMarquee,
} from "@/features/landing/components/landing-interactions"

export const metadata: Metadata = { title: "Projects | EXP Digital Solutions" }

export default async function PublicProjectsPage() {
  const projects = await listPublicProjects()
  const clients = [...new Set(projects?.map((project) => project.client))]
  return (
    <PublicServicesShell hideFrame>
      <PinnedHero>
        <section
          aria-labelledby="projects-heading"
          className={`relative left-1/2 grid min-h-[max(35rem,calc(100svh-var(--landing-header-height)))] w-screen -translate-x-1/2 pt-3 pb-5 ${publicHorizontalPadding}`}
        >
          <div
            data-projects-hero-destination
            className="relative overflow-hidden rounded-3xl bg-[#203f8c]"
          >
            <div className="absolute left-1/2 top-1/2 flex w-[min(90%,760px)] -translate-x-1/2 -translate-y-1/2 flex-col items-center">
              <ProjectsHeroBackLink />
              <h1
                id="projects-heading"
                data-projects-reveal
                data-hero-reveal
                className="!m-0 text-center font-[family-name:var(--font-public-heading),sans-serif] !text-white !text-[clamp(20px,2.2vw,34px)] !font-normal !leading-[1.5] !tracking-[-0.03em]"
              >
                <LandingRevealLine>
                  Selected projects shaped by
                </LandingRevealLine>
                <br />
                <LandingRevealLine delay={100}>
                  strategy, creativity, and collaboration.
                </LandingRevealLine>
              </h1>
              {projects && (
                <HeroStats stats={showcaseStats(projects)} centered />
              )}
            </div>
            <a
              href="#selected-projects-heading"
              aria-label="Scroll to selected projects"
              className="absolute bottom-[12%] left-1/2 z-10 grid size-11 -translate-x-1/2 place-items-center text-white transition-transform hover:translate-y-1 focus-visible:rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <ChevronDown size={28} aria-hidden="true" />
            </a>
          </div>
        </section>
      </PinnedHero>
      <div className="relative z-10 bg-(--landing-paper) before:pointer-events-none before:absolute before:inset-y-0 before:left-1/2 before:-z-10 before:w-[100cqw] before:-translate-x-1/2 before:bg-(--landing-paper) before:content-[''] after:pointer-events-none after:absolute after:top-0 after:left-1/2 after:z-10 after:w-[100cqw] after:-translate-x-1/2 after:border-t after:border-[#121214]/10 min-[1025px]:after:shadow-[0_-4px_16px_rgb(7_15_31_/_6%)] after:content-['']">
        {clients.length > 0 && (
          <div className="relative left-1/2 w-screen -translate-x-1/2 bg-(--landing-paper) [&>section]:border-t-0">
            <ServiceMarquee
              headingId="projects-brands-heading"
              heading="Brands brought to life together."
              description="Explore the brands represented in the project showcase."
              label="Showcase brands"
              items={clients}
            />
          </div>
        )}
        <section
          aria-labelledby="selected-projects-heading"
          className="pt-8 pb-12"
        >
          <ProjectsRevealMotion triggerOnScroll>
            <div>
              <h2
                id="selected-projects-heading"
                data-scroll-reveal="heading"
                className="!text-xl !tracking-normal"
              >
                <LandingRevealLine>Selected</LandingRevealLine>{" "}
                <LandingRevealLine delay={80}>projects</LandingRevealLine>
              </h2>
            </div>
            {projects?.length ? (
              <div className="mt-7 grid grid-cols-2 items-start gap-4 max-[761px]:grid-cols-1">
                {[0, 1].map((column) => (
                  <div
                    key={column}
                    className="grid content-start gap-4 max-[761px]:contents"
                  >
                    {projects
                      .filter((_, index) => index % 2 === column)
                      .map((project, row) => (
                        <ProjectShowcaseCard
                          key={project.slug}
                          project={project}
                          number={row * 2 + column + 1}
                          aspect={row % 2 === column ? "wide" : "tall"}
                        />
                      ))}
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-sm text-(color:--landing-muted)">
                {projects
                  ? "No projects are currently showcased."
                  : "Projects are temporarily unavailable."}
              </p>
            )}
          </ProjectsRevealMotion>
        </section>
      </div>
    </PublicServicesShell>
  )
}
