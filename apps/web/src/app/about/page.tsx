import type { Metadata } from "next"
import { AboutStoryCards } from "@/features/landing/components/about-story-cards"
import { LandingRevealLine } from "@/features/landing/components/landing-reveal"
import { PublicServicesShell } from "@/features/public-services/components/public-services-shell"

export const metadata: Metadata = {
  title: "About us | EXP Digital Solutions",
  description:
    "Get to know EXP Digital Solutions and how we bring creative ideas to life.",
}

export default function AboutPage() {
  return (
    <PublicServicesShell hideFrame>
      <section
        className="grid items-center gap-10 py-8 md:grid-cols-2 md:py-16"
        aria-labelledby="about-heading"
      >
        <div>
          <h1 id="about-heading" data-hero-reveal>
            <LandingRevealLine>About</LandingRevealLine>{" "}
            <LandingRevealLine delay={80}>us</LandingRevealLine>
          </h1>
          <p
            data-hero-fade
            className="max-w-xl text-base leading-relaxed text-(color:--landing-muted)"
          >
            EXP Digital Solutions brings together creative content, digital
            marketing, and web design to help businesses share their story and
            connect with their customers.
          </p>
        </div>
        <AboutStoryCards />
      </section>
    </PublicServicesShell>
  )
}
