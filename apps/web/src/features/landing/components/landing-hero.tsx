import Image from "next/image"
import Link from "next/link"
import { ArrowUpRight, Play } from "lucide-react"
import { Button } from "@/components/ui/button"
import { LandingHeroRings } from "./landing-hero-rings"
import { LandingRevealLine } from "./landing-reveal"
import { publicContentWidth } from "./landing-layout"
import { publicActionClass } from "./public-button-styles"

export function LandingHero() {
  return (
    <section
      className={`${publicContentWidth} pt-[clamp(3rem,5vw,6rem)]`}
      aria-labelledby="hero-heading"
    >
      <div className="grid items-end gap-7 min-[1025px]:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] min-[1025px]:gap-[4%]">
        <h1
          id="hero-heading"
          data-hero-reveal
          className="text-[clamp(2rem,11vw,5.25rem)] leading-[1.07] font-bold tracking-[-0.065em] min-[1025px]:text-[clamp(5.25rem,7.6vw,9rem)]"
        >
          <span className="block whitespace-nowrap">
            <LandingRevealLine>Design.</LandingRevealLine>{" "}
            <LandingRevealLine delay={80}>Build.</LandingRevealLine>
          </span>{" "}
          <span className="flex items-center gap-[0.21em] text-(color:--landing-action)">
            <LandingRevealLine delay={160}>EXPand.</LandingRevealLine>
            <LandingHeroRings className="h-[0.78em] w-[2.16em]" />
          </span>
        </h1>
        <div className="max-w-[30rem] min-[1025px]:pb-2">
          <p
            data-hero-fade
            className="text-[clamp(1rem,1.35vw,1.5625rem)] leading-[1.48] text-(color:--landing-muted)"
          >
            We&rsquo;re{" "}
            <strong className="font-semibold text-(color:--landing-ink)">
              EXP Digital Solutions.
            </strong>{" "}
            Our team in the Philippines designs brands, builds websites, and
            runs digital campaigns.
          </p>
          <div className="mt-[clamp(1.25rem,2vw,2.25rem)] flex flex-wrap items-center gap-x-[clamp(1.25rem,2.1vw,2.5rem)] gap-y-3">
            <Button
              asChild
              className={`${publicActionClass} min-h-13 gap-6 px-[22px] py-3.5 max-[1101px]:gap-4 max-[1101px]:px-4.5 max-[1101px]:text-[13px]`}
            >
              <Link href="/explore/services">
                Explore services
                <ArrowUpRight size={18} aria-hidden="true" />
              </Link>
            </Button>
            <Link
              href="/explore/projects"
              className="group inline-flex min-h-11 items-center gap-2.5 text-sm font-medium whitespace-nowrap text-[#262626] sm:text-base"
            >
              <span
                aria-hidden="true"
                className="grid size-[18px] shrink-0 grid-cols-2 grid-rows-2 gap-px transition-transform duration-300 motion-safe:group-hover:rotate-90 motion-safe:group-focus-visible:rotate-90 [&>span]:rounded-[1.5px] [&>span]:bg-current"
              >
                <span />
                <span />
                <span />
                <span />
              </span>
              <span className="relative after:absolute after:inset-x-0 after:-bottom-1 after:h-px after:origin-left after:scale-x-[0.2] after:bg-current after:transition-transform after:duration-300 group-hover:after:scale-x-100 group-focus-visible:after:scale-x-100">
                View Projects
              </span>
            </Link>
          </div>
        </div>
      </div>

      <figure className="relative isolate mt-[clamp(2.25rem,4vw,4.5rem)] grid aspect-[1.55] place-items-center overflow-hidden rounded-[clamp(1rem,1.4vw,1.625rem)] bg-(--landing-midnight) text-white sm:aspect-[2.58]">
        <Image
          data-showreel-image
          src="/landing/converyn-team-collaboration.webp"
          alt=""
          fill
          sizes="(max-width: 1596px) 100vw, 1500px"
          loading="eager"
          className="object-cover object-center opacity-60 mix-blend-luminosity"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-linear-to-t from-(--landing-midnight)/80 via-transparent to-(--landing-action)/20"
        />
        <span
          aria-hidden="true"
          className="relative grid size-[clamp(3.5rem,5.6vw,6.625rem)] place-items-center rounded-full border border-white/65 bg-black/20 backdrop-blur-sm"
        >
          <Play className="ms-1 size-[27%] fill-current stroke-none" />
        </span>
        <figcaption
          data-scroll-reveal="fade"
          className="absolute right-5 bottom-5 left-5 text-sm font-semibold sm:right-8 sm:bottom-7 sm:left-8"
        >
          Showreel coming soon
        </figcaption>
      </figure>
    </section>
  )
}
