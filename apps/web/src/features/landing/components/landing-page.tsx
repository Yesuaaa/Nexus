import Link from "next/link"
import localFont from "next/font/local"
import { ArrowUpRight } from "lucide-react"
import { SimpleAccordion } from "@/components/ui/simple-accordion"
import {
  LandingHeader,
  LandingMotion,
  ServiceMarquee,
} from "./landing-interactions"
import { LandingContact } from "./landing-contact"
import { LandingFooter } from "./landing-footer"
import { LandingHero } from "./landing-hero"
import { publicContentWidth } from "./landing-layout"
import { LandingProjects } from "./landing-projects"
import { LandingRevealLine } from "./landing-reveal"
import { LandingServices } from "./landing-services"
import { LandingSmoothScroll } from "./landing-smooth-scroll"
import { LandingLoader } from "./landing-loader"
import type { ShowcaseCard } from "@/features/projects/model/showcase-projects"

const sora = localFont({
  src: "../../../../public/font/Sora/Sora-VariableFont_wght.ttf",
  variable: "--font-landing-heading",
  display: "swap",
})

const faqItems = [
  {
    id: "start",
    title: "How do I start a project?",
    description:
      "Choose a service and send us a short brief. Tell us what you want to make, who it’s for, and when you’d like to launch. If you’re still deciding, start with what you want to achieve.",
  },
  {
    id: "multiple-services",
    title: "Can we work together on more than one service?",
    description:
      "Yes. Mention the other services in your brief. We can discuss how the work fits together and which pieces to tackle first.",
  },
  {
    id: "inquiry",
    title: "What happens after I send an inquiry?",
    description:
      "We review your brief and may follow up for more details. We’ll discuss the scope, timing, and any quote with you before you decide whether to book.",
  },
  {
    id: "existing-project",
    title: "Where can I check an existing project?",
    description: (
      <>
        <Link
          href="/login"
          className="font-medium text-(color:--landing-action) underline underline-offset-2"
        >
          Log in
        </Link>{" "}
        and open My Projects to check your progress and deliverables. Use
        Messages to get in touch with your team.
      </>
    ),
  },
]

export function LandingPage({
  projects,
  showcase,
}: {
  projects: ShowcaseCard[]
  showcase: ShowcaseCard[] | null
}) {
  const brands = [
    ...new Set((showcase ?? projects).map(({ client }) => client)),
  ]

  return (
    <LandingLoader>
      <LandingMotion
        home
        className={`${sora.variable} before:hidden [&_h1]:[font-family:var(--font-landing-heading),sans-serif] [&_h2]:[font-family:var(--font-landing-heading),sans-serif] [&_h3]:[font-family:var(--font-landing-heading),sans-serif]`}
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
          <LandingHero />
          {brands.length > 0 && (
            <div className="border-b border-(--landing-line)">
              <ServiceMarquee
                headingId="home-brands-heading"
                heading="Brands we’ve worked with"
                label="Showcase brands"
                items={brands}
                inline
              />
            </div>
          )}

          <LandingProjects projects={projects} />

          <section
            id="expertise"
            className="border-t border-white/20 bg-(--landing-midnight) text-white min-[1025px]:min-h-screen"
            aria-labelledby="home-services-heading"
          >
            <div
              className={`${publicContentWidth} pt-[clamp(3.25rem,8vh,6rem)] pb-[clamp(1.25rem,3vh,2.5rem)]`}
            >
              <div className="flex items-center justify-between gap-3">
                <h2
                  id="home-services-heading"
                  data-scroll-reveal="heading"
                  className="text-[clamp(1.375rem,6.5vw,2.5rem)] leading-none font-bold tracking-[-0.06em] sm:text-[clamp(2.5rem,5vw,5.5rem)]"
                >
                  <LandingRevealLine>Our</LandingRevealLine>{" "}
                  <LandingRevealLine
                    delay={80}
                    className="text-(color:--landing-highlight)"
                  >
                    Services
                  </LandingRevealLine>
                </h2>
                <Link
                  href="/explore/services"
                  className="inline-flex min-h-11 shrink-0 items-center gap-2 text-xs font-medium whitespace-nowrap hover:text-(color:--landing-highlight) focus-visible:text-(color:--landing-highlight) sm:gap-3 sm:text-sm"
                >
                  View all services{" "}
                  <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
              </div>
              <LandingServices />
            </div>
          </section>

          <section
            id="faq"
            aria-labelledby="faq-heading"
            className={`${publicContentWidth} grid items-start gap-x-12 gap-y-3 py-[clamp(3rem,5vw,5.5rem)] md:grid-cols-[minmax(0,0.86fr)_minmax(0,1fr)]`}
          >
            <h2
              id="faq-heading"
              data-scroll-reveal="heading"
              className="text-[clamp(2.75rem,5vw,4.5rem)] leading-none font-bold tracking-[-0.065em] md:pt-3"
            >
              <LandingRevealLine>FAQs</LandingRevealLine>
            </h2>
            <SimpleAccordion
              items={faqItems}
              variant="faq"
              defaultOpenId="start"
              className="max-w-[40rem]"
            />
          </section>

          <LandingContact
            href="/explore/services"
            contentClassName="min-[1400px]:max-w-[1296px]"
          />
        </main>

        <LandingFooter flush />
      </LandingMotion>
    </LandingLoader>
  )
}
