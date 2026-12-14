import Link from "next/link"
import Image from "next/image"
import localFont from "next/font/local"
import { ArrowUpRight } from "lucide-react"
import { SimpleAccordion } from "@/components/ui/simple-accordion"
import { buttonPrimaryClass } from "./public-button-styles"
import {
  LandingHeader,
  LandingMotion,
  PinnedHero,
  ServiceMarquee,
} from "./landing-interactions"
import { publicHorizontalPadding } from "./landing-layout"
import { LandingFooter } from "./landing-footer"
import { ApproachCarousel } from "./approach-carousel"
import { LandingServices } from "./landing-services"
import { LandingSmoothScroll } from "./landing-smooth-scroll"
import { LandingLoader } from "./landing-loader"
import { ServicesHeroCopy } from "./services-hero-copy"
import { ServicesHeroLink } from "./services-hero-link"
import { HeroStats } from "./hero-stats"
import { ProjectsRevealMotion } from "@/features/projects/components/projects-hero-motion"
import { ProjectShowcaseCard } from "@/features/projects/components/project-showcase-card"
import { ProjectsHeroLink } from "@/features/projects/components/projects-hero-link"
import { ProjectScrollImage } from "@/features/projects/components/project-scroll-image"
import {
  showcaseStats,
  type ShowcaseCard,
} from "@/features/projects/model/showcase-projects"

const sora = localFont({
  src: "../../../../public/font/Sora/Sora-VariableFont_wght.ttf",
  variable: "--font-landing-heading",
  display: "swap",
})

const heroClass = [
  "grid grid-cols-1 gap-3 pt-3 pb-5 min-[1025px]:min-h-[max(35rem,calc(100svh-var(--landing-header-height)))] min-[1025px]:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]",
  publicHorizontalPadding,
].join(" ")

const heroCopyClass = [
  "relative z-10 p-[clamp(24px,4vw,64px)] max-[381px]:p-5",
  "[&_h1]:text-[clamp(30px,4.3vw,72px)] [&_h1]:leading-[1.08] [&_h1]:tracking-[-0.055em] [&_h1]:font-medium [&_h1]:text-balance",
  "[&>_p]:mt-5 [&>_p]:max-w-[460px] [&>_p]:text-(color:--landing-muted) [&>_p]:text-[clamp(14px,1.2vw,16px)] [&>_p]:leading-[1.65]",
].join(" ")

const heroPanelLinkClass =
  "group relative isolate flex items-end justify-between gap-4 overflow-hidden rounded-3xl p-6 text-white focus-visible:outline-2 focus-visible:outline-offset-[-5px] focus-visible:outline-white sm:p-8"

export const buttonSecondaryClass = [
  "relative isolate min-h-13 max-w-full shrink-0 inline-flex items-center justify-center gap-6 [padding:14px_22px] [border:1px_solid_var(--landing-ink)] rounded-[4px] text-[13px] font-medium whitespace-nowrap [transition:background_500ms_ease-in-out,color_500ms_ease-in-out] bg-transparent text-(color:--landing-ink)",
  "[&_svg]:shrink-0 [&_svg]:[transition:transform_500ms_ease-in-out]",
  "[&:hover_svg]:[transform:translateX(5px)]",
  "[&:focus-visible_svg]:[transform:translateX(5px)]",
  "hover:bg-(--landing-ink) hover:text-(color:--landing-paper)",
  "focus-visible:bg-(--landing-ink) focus-visible:text-(color:--landing-paper)",
  "max-[1101px]:gap-4 max-[1101px]:text-[12px] max-[1101px]:px-4.5",
].join(" ")

const faqClass = [
  "relative z-10 max-w-[1360px] m-auto [padding:72px_48px] grid grid-cols-[0.9fr_1.1fr] items-start gap-22.5",
  "[&_h2]:max-w-[330px] [&_h2]:text-[clamp(30px,3vw,42px)] [&_h2]:leading-[1.1] [&_h2]:tracking-[-1.5px]",
  "max-[1101px]:px-8",
  "max-[851px]:gap-12.5",
  "max-[1025px]:grid-cols-1 max-[1025px]:gap-8.75 max-[1025px]:[&_h2]:max-w-none",
  "max-[761px]:grid-cols-1 max-[761px]:[padding:80px_24px] max-[761px]:gap-8.75",
  "max-[761px]:[&_h2]:max-w-[none]",
].join(" ")

const faqItems = [
  {
    id: "services",
    title: "What does EXP Digital Solutions offer?",
    description:
      "EXP Digital Solutions brings together creative content, digital marketing, and web experiences. The aim is to find the right support for your business, from a focused creative project to a broader digital direction.",
  },
  {
    id: "discuss",
    title: "Can I discuss an idea before committing?",
    description:
      "Yes. You can start with your goals, questions, or an early idea. A conversation helps clarify what you need before you decide on a service or agree to any work.",
  },
  {
    id: "booking",
    title: "Does an inquiry confirm a booking?",
    description:
      "No. An inquiry expresses your interest and starts a conversation. The scope, timeline, and any service agreement are discussed and confirmed separately.",
  },
]

export function LandingPage({
  projects,
  showcase,
}: {
  projects: ShowcaseCard[]
  showcase: ShowcaseCard[] | null
}) {
  const featuredProject = projects[0]
  const projectStats = showcase && showcaseStats(showcase)

  return (
    <LandingLoader>
      <LandingMotion
        className={`${sora.variable} before:[clip-path:inset(max(100svh,calc(var(--landing-header-height)_+_35rem))_0_0_0)] [&_h1]:[font-family:var(--font-landing-heading),sans-serif] [&_h2]:[font-family:var(--font-landing-heading),sans-serif] [&_h3]:[font-family:var(--font-landing-heading),sans-serif]`}
      >
        <LandingSmoothScroll />
        <a
          className="fixed left-4 -top-20 z-100 [padding:12px_20px] bg-(--landing-paper) text-(color:--landing-ink) focus:top-4"
          href="#main-content"
        >
          Skip to content
        </a>
        <LandingHeader />

        <main id="main-content">
          <PinnedHero>
            <section className={heroClass} aria-labelledby="hero-heading">
              <div
                data-services-hero-origin
                className="relative isolate flex min-w-0 flex-col overflow-hidden rounded-3xl"
              >
                <div
                  data-services-hero-surface
                  aria-hidden="true"
                  className="absolute inset-0 -z-10 rounded-3xl border border-[#121214]/20 bg-white"
                />
                <ProjectsRevealMotion duration={0.15}>
                  <div className={heroCopyClass} data-projects-reveal>
                    <ServicesHeroCopy
                      headingId="hero-heading"
                      description="We turn ideas into meaningful digital experiences through thoughtful design, innovative development, and technology built around your business."
                    />
                    <ServicesHeroLink className={`${buttonPrimaryClass} mt-6`}>
                      Explore Services
                      <ArrowUpRight size={18} aria-hidden="true" />
                    </ServicesHeroLink>
                  </div>
                </ProjectsRevealMotion>
                <div
                  data-services-hero-return-reveal
                  className="relative min-h-56 flex-1"
                >
                  <div className="absolute right-0 bottom-0 h-[110%] w-[110%]">
                    <Image
                      src="/landing/hero-image.svg"
                      alt=""
                      fill
                      sizes="(max-width: 761px) 110vw, 73vw"
                      className="object-contain object-right-bottom"
                      priority
                    />
                  </div>
                </div>
              </div>
              {featuredProject ? (
                <ProjectShowcaseCard
                  project={featuredProject}
                  placement="hero"
                  stats={projectStats}
                />
              ) : (
                <div
                  data-projects-hero-origin
                  className="relative min-h-56 rounded-3xl bg-[#203f8c]"
                >
                  <ProjectsHeroLink
                    className={`${heroPanelLinkClass} h-full min-h-56 bg-[#203f8c]`}
                  >
                    {projectStats && <HeroStats stats={projectStats} />}
                    <h2
                      data-projects-hero-return-copy
                      className="!text-[clamp(22px,2.5vw,34px)] !leading-tight !tracking-tight"
                    >
                      Explore projects
                    </h2>
                    <ArrowUpRight className="shrink-0" aria-hidden="true" />
                  </ProjectsHeroLink>
                </div>
              )}
            </section>
          </PinnedHero>

          <div className="relative z-10 border-t border-[#121214]/10 bg-(--landing-paper) min-[1025px]:shadow-[0_-4px_16px_rgb(7_15_31_/_6%)] [&>section:first-child]:border-t-0">
            <ServiceMarquee />

            <section
              id="expertise"
              className="mx-auto max-w-[1360px] px-12 min-[1025px]:min-h-[100vh] max-[1101px]:px-8 max-[761px]:px-6"
              aria-label="Services"
            >
              <LandingServices />
            </section>
          </div>

          <ApproachCarousel />

          <div className="relative z-10 bg-(--landing-paper)">
            <div className="relative isolate overflow-hidden">
              {projects.length > 0 && (
                <section
                  id="projects"
                  aria-labelledby="home-projects-heading"
                  className="relative z-10 mx-auto flex min-h-[100vh] max-w-[1360px] flex-col justify-center px-12 pt-36 pb-24 max-[1101px]:px-8 max-[761px]:px-6 max-[761px]:pt-24 max-[761px]:pb-16"
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-12 left-12 grid grid-cols-3 divide-x divide-(--landing-line) max-[1101px]:right-8 max-[1101px]:left-8 max-[761px]:hidden"
                  >
                    <div />
                    <div />
                    <div />
                  </div>
                  <div className="text-center">
                    <h2
                      id="home-projects-heading"
                      data-reveal
                      className="!text-[clamp(36px,5vw,68px)] !leading-[1.1] !tracking-[-0.05em] !text-[#203f8c]"
                    >
                      Selected projects
                    </h2>
                    {projects.every((project) => project.fictional) && (
                      <p className="relative mt-3 text-sm text-(color:--landing-muted)">
                        Fictional projects for illustration.
                      </p>
                    )}
                  </div>
                  <ProjectsRevealMotion triggerOnScroll>
                    <div className="relative mt-16 grid grid-cols-3 divide-x divide-(--landing-line) max-[761px]:mt-10 max-[761px]:grid-cols-1 max-[761px]:divide-x-0">
                      {projects.map((project) => (
                        <article
                          key={project.slug}
                          className="relative px-4 py-4 first:pl-0 last:pr-0 max-[761px]:px-0"
                        >
                          <div data-projects-reveal>
                            <div className="relative aspect-square overflow-hidden bg-[#203f8c]">
                              <ProjectScrollImage src={project.image} />
                              <div className="absolute inset-0 bg-black/20" />
                              <p className="absolute top-5 left-5 text-xs font-semibold uppercase text-white">
                                {project.type}
                              </p>
                            </div>
                            <h3 className="mt-4 !text-xl !font-semibold !tracking-[-0.03em]">
                              <Link
                                href={`/explore/projects/${project.slug}`}
                                className="after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#203f8c]"
                              >
                                {project.name}
                              </Link>
                            </h3>
                            {project.fictional && (
                              <p className="mt-1 text-sm text-(color:--landing-muted)">
                                Fictional example
                              </p>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  </ProjectsRevealMotion>
                  <div className="mt-16 text-center max-[761px]:mt-10">
                    <Link
                      href="/explore/projects"
                      className={buttonPrimaryClass}
                    >
                      View all projects{" "}
                      <ArrowUpRight size={20} aria-hidden="true" />
                    </Link>
                  </div>
                </section>
              )}
              <div className="bg-[#e8edf0]">
                <section
                  id="faq"
                  className={`${faqClass} relative before:pointer-events-none before:absolute before:top-0 before:left-1/2 before:w-screen before:-translate-x-1/2 before:border-t before:border-(--landing-line)`}
                  aria-labelledby="faq-heading"
                >
                  <div data-reveal>
                    <h2
                      id="faq-heading"
                      className="!max-w-none !text-[#203f8c]"
                    >
                      FAQ&apos;S
                    </h2>
                    <p className="mt-3 max-w-[360px] text-[16px] font-medium leading-[1.5] text-(color:--landing-muted)">
                      Answers to some of the most asked questions about EXP
                      Digital Solutions and our services.
                    </p>
                  </div>
                  <div data-reveal>
                    <SimpleAccordion items={faqItems} />
                  </div>
                </section>
              </div>
              <section
                id="contact"
                className={faqClass}
                aria-labelledby="contact-heading"
              >
                <div data-reveal>
                  <h2
                    id="contact-heading"
                    className="!max-w-none !text-[#203f8c]"
                  >
                    Contact us
                  </h2>
                </div>
                <div data-reveal>
                  <p className="max-w-[560px] text-[16px] leading-[1.6] text-(color:--landing-muted)">
                    Choose any service and send us an inquiry. Use it for
                    questions about a project, your account, a bill, or your
                    personal information. You don&apos;t need an account. If you
                    already have a booking, sign in and message your team.
                  </p>
                  <div className="mt-6 flex flex-wrap gap-4">
                    <Link
                      href="/explore/services"
                      className={buttonPrimaryClass}
                    >
                      Send an inquiry
                      <ArrowUpRight size={18} aria-hidden="true" />
                    </Link>
                    <Link href="/login" className={buttonSecondaryClass}>
                      Message your team
                      <ArrowUpRight size={18} aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </main>

        <LandingFooter flush />
      </LandingMotion>
    </LandingLoader>
  )
}
