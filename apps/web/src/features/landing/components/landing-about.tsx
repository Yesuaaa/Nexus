import Image from "next/image"
import Link from "next/link"
import { Play } from "lucide-react"
import { Button } from "@/components/ui/button"
import { CountUp } from "@/components/ui/count-up"
import { SimpleAccordion } from "@/components/ui/simple-accordion"
import { cn } from "@/lib/utils"
import { aboutVideos } from "../model/about-videos"
import { AboutVideoDialog } from "./about-video-dialog"
import { publicContentWidth, publicPaletteClass } from "./landing-layout"
import { LandingRevealLine } from "./landing-reveal"
import { publicActionClass } from "./public-button-styles"
import { PublicCatalogHero } from "./public-catalog"
import "./landing-about.css"

const officePhoto = "/about/exp-office.webp"

const milestones = [
  { value: 10, suffix: "+", label: "Years in the market" },
  { value: 100, suffix: "M+", label: "Impressions" },
  { value: 5000, suffix: "+", label: "Digital outputs" },
  { value: 100, suffix: "+", label: "Clients served" },
  { value: 5, suffix: "★", label: "Client rating" },
]

const awardYears = [
  {
    year: "2023",
    awards: [
      [
        "Best Reliable Global Digital Marketing",
        "Golden Globes Annual Awards for Business Excellence",
      ],
      [
        "Top Choice Trusted Digital Marketing Agency",
        "Asian Top Choice Awards for Business",
      ],
      [
        "Best Digital Marketing Service Provider",
        "Asia-Pacific Excellence Awards",
      ],
      [
        "Best Reliable Global Digital Marketing",
        "Q Asia Quality Excellence Award",
      ],
    ],
  },
  {
    year: "2022",
    awards: [
      [
        "Premier Digital Marketing Services Provider",
        "Elite Business and Leadership Awards",
      ],
      [
        "Best Reliable Global Digital Marketing",
        "Q Asia Quality Excellence Award",
      ],
      [
        "Best Reliable Global Digital Marketing",
        "Golden Globes Annual Awards for Business Excellence",
      ],
    ],
  },
  {
    year: "2021",
    awards: [
      [
        "Premier Digital Marketing Services Provider",
        "Elite Business and Leadership Awards",
      ],
    ],
  },
]

const splitClass =
  "grid items-center gap-8 py-[clamp(3rem,8vw,7rem)] md:grid-cols-2 lg:gap-[clamp(2rem,5.4vw,5rem)]"
const photoRadiusClass = "rounded-[clamp(1rem,1.65vw,1.375rem)]"
const featurePhotoClass = `${photoRadiusClass} relative aspect-[1.46] overflow-hidden bg-(--landing-line)`
const copyClass =
  "max-w-[50ch] text-[clamp(1rem,1.37vw,1.125rem)] leading-[1.52] text-(color:--landing-muted)"
const purposeClass =
  "grid items-start gap-[clamp(1.25rem,4vw,3rem)] py-[clamp(3rem,6.5vw,6.5rem)] md:grid-cols-[minmax(0,0.75fr)_minmax(0,1fr)]"
const purposeCopyClass =
  "max-w-[49ch] text-[clamp(1.125rem,2.1vw,1.75rem)] leading-[1.35] font-medium tracking-[-0.025em] md:pt-[0.5em]"

function AboutHeading({
  id,
  start,
  accent,
  onBlue = false,
}: {
  id: string
  start: string
  accent: string
  onBlue?: boolean
}) {
  return (
    <h2
      id={id}
      data-scroll-reveal="heading"
      className="flex flex-wrap gap-x-[0.14em] text-[clamp(2.5rem,4.55vw,4rem)] leading-[1.06] font-[750] tracking-[-0.07em]"
    >
      <LandingRevealLine>{start}</LandingRevealLine>{" "}
      <LandingRevealLine
        delay={80}
        className={
          onBlue
            ? "text-(color:--landing-highlight)"
            : "text-(color:--landing-action)"
        }
      >
        {accent}.
      </LandingRevealLine>
    </h2>
  )
}

function PlayIcon({ className }: { className: string }) {
  return (
    <span
      className={cn(
        "inline-grid shrink-0 place-items-center rounded-full border border-current transition-colors",
        className,
      )}
      aria-hidden="true"
    >
      <Play className="ml-0.5 size-[22%] fill-current stroke-none" />
    </span>
  )
}

export function LandingAbout() {
  return (
    <div className={`public-catalog about-page pb-0! ${publicPaletteClass}`}>
      <div className={`@container/public-catalog ${publicContentWidth}`}>
        <PublicCatalogHero
          headingId="about-heading"
          prefix="About"
          subject="EXP"
          description="We’re a digital marketing agency in the Philippines. We help businesses reach customers online and turn interest into sales."
        />
        <AboutVideoDialog
          video={aboutVideos.showreel}
          className={`${photoRadiusClass} group relative isolate block aspect-[1.4] w-full overflow-hidden bg-(--landing-midnight) text-white [container-type:size] md:aspect-[2.22]`}
        >
          <Image
            data-showreel-image
            src={officePhoto}
            alt=""
            width={1024}
            height={1024}
            sizes="(max-width: 1596px) 100vw, 1500px"
            loading="eager"
            unoptimized
            className="absolute top-[-5.4%] left-1/2 h-auto w-[max(100%,200cqh)] max-w-none -translate-x-1/2"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-linear-to-t from-[#07132e]/85 via-[#07132e]/15 to-transparent"
          />
          <span className="absolute bottom-[clamp(1rem,2.5vw,2rem)] left-[clamp(1rem,2.5vw,2rem)] flex items-center gap-4 text-sm font-semibold sm:text-base">
            <PlayIcon className="size-[clamp(2.75rem,5vw,4rem)] border-white/70 bg-white/10 group-hover:bg-white group-hover:text-(color:--landing-action)" />
            {aboutVideos.showreel.title}
          </span>
        </AboutVideoDialog>

        <dl
          aria-label="EXP in numbers"
          data-scroll-reveal="fade"
          className="grid grid-cols-2 gap-x-4 gap-y-7 border-b border-(--landing-line) py-[clamp(2.5rem,4.7vw,4rem)] sm:grid-cols-3 lg:grid-cols-5"
        >
          {milestones.map(({ value, suffix, label }) => (
            <div
              key={label}
              className="flex min-w-0 flex-col items-center gap-2 text-center max-sm:last:col-span-2"
            >
              <dt className="text-sm text-(color:--landing-muted) sm:text-base">
                {label}
              </dt>
              <dd className="order-first text-[clamp(2.2rem,4.5vw,3.7rem)] leading-none font-bold tracking-[-0.06em] text-(color:--landing-action) tabular-nums">
                <CountUp value={value} suffix={suffix} />
              </dd>
            </div>
          ))}
        </dl>

        <section aria-labelledby="about-work-heading" className={splitClass}>
          <div>
            <AboutHeading id="about-work-heading" start="What we" accent="do" />
            <div
              className={`${copyClass} mt-6 grid gap-4`}
              data-scroll-reveal="fade"
            >
              <p>
                We help people find your business through search, social media
                and paid ads. Our team designs the graphics, makes the videos
                and builds the websites and online stores where customers can
                buy from you.
              </p>
              <p>
                We also work with businesses on email marketing, telemarketing
                and consulting.
              </p>
            </div>
            <Button
              asChild
              className={`${publicActionClass} mt-8 min-h-11 px-5 font-semibold`}
            >
              <Link href="#contact">Talk to an EXPert</Link>
            </Button>
          </div>
          <div className={featurePhotoClass}>
            <Image
              src={officePhoto}
              alt="The EXP team in a meeting"
              width={1024}
              height={1024}
              sizes="(max-width: 767px) 100vw, 50vw"
              unoptimized
              className="absolute bottom-0 left-[61%] h-auto w-[155%] max-w-none -translate-x-1/2"
            />
          </div>
        </section>

        <section
          aria-labelledby="about-founder-heading"
          className={cn(splitClass, "pt-0")}
        >
          <div className={`${featurePhotoClass} order-last md:order-none`}>
            <Image
              src="/about/exp-founder.webp"
              alt="Clarence Yarte speaking with the team"
              width={786}
              height={490}
              sizes="(max-width: 767px) 100vw, 50vw"
              className="absolute bottom-0 left-[50%] h-auto w-[157%] max-w-none -translate-x-1/2"
            />
          </div>
          <div>
            <AboutHeading
              id="about-founder-heading"
              start="Clarence"
              accent="Yarte"
            />
            <p className="pt-3 text-lg font-semibold sm:text-xl">
              Founder &amp; Chief Executive Officer
            </p>
            <div
              className={`${copyClass} mt-6 grid gap-4`}
              data-scroll-reveal="fade"
            >
              <p>
                Clarence Yarte is a Filipino digital marketer and the founder of
                EXP Digital Marketing. He plans media campaigns, tracks market
                trends and manages social media and paid advertising.
              </p>
              <p>
                His experience in sales, training and public speaking
                complements his hands-on work in graphic design, video editing,
                web design and basic programming.
              </p>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="about-awards-heading"
          className="grid items-start gap-8 border-t border-(--landing-line) py-[clamp(3rem,8vw,7rem)] md:grid-cols-[minmax(0,0.75fr)_minmax(0,1fr)] lg:gap-12"
        >
          <div>
            <AboutHeading
              id="about-awards-heading"
              start="Our"
              accent="awards"
            />
            <p className={`${copyClass} pt-6`} data-scroll-reveal="fade">
              In 2022, the Golden Globe Annual Awards named EXP Digital
              Marketing Services Best Reliable Digital Marketing Agency.
            </p>
            <AboutVideoDialog
              video={aboutVideos.ceremony}
              className="group mt-7 inline-flex min-h-11 items-center gap-3 text-sm font-semibold text-(color:--landing-action)"
            >
              <PlayIcon className="size-9 group-hover:bg-(--landing-action) group-hover:text-white" />
              Watch the ceremony
            </AboutVideoDialog>
          </div>
          <SimpleAccordion
            variant="faq"
            className="border-t border-(--landing-line) [&_summary]:min-h-[clamp(4.25rem,7.3vw,6rem)]"
            titleClassName="text-[clamp(1.5rem,2.5vw,2rem)] font-medium"
            answerClassName="max-w-none"
            items={awardYears.map(({ year, awards }) => ({
              id: year,
              title: year,
              description: (
                <ul className="grid gap-5">
                  {awards.map(([name, organization]) => (
                    <li key={`${name}-${organization}`}>
                      <p className="text-base font-semibold text-(color:--landing-ink) sm:text-lg">
                        {name}
                      </p>
                      <p className="pt-1">{organization}</p>
                    </li>
                  ))}
                </ul>
              ),
            }))}
          />
        </section>
      </div>

      <div className="bg-(--landing-action) text-white">
        <div className={publicContentWidth}>
          <section
            aria-labelledby="about-mission-heading"
            className={`${purposeClass} border-b border-white/25`}
          >
            <AboutHeading
              id="about-mission-heading"
              start="Our"
              accent="mission"
              onBlue
            />
            <p className={purposeCopyClass} data-scroll-reveal="fade">
              To help businesses of every size meet their goals with
              high-quality media and targeted marketing that makes the most of
              their budgets.
            </p>
          </section>
          <section
            aria-labelledby="about-vision-heading"
            className={purposeClass}
          >
            <AboutHeading
              id="about-vision-heading"
              start="Our"
              accent="vision"
              onBlue
            />
            <p className={purposeCopyClass} data-scroll-reveal="fade">
              To be the digital marketing agency that businesses of every kind
              trust most, anywhere in the world.
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
