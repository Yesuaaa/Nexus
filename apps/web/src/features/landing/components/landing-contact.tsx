import Image from "next/image"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { publicContentWidth, publicPaletteClass } from "./landing-layout"
import { LandingRevealLine } from "./landing-reveal"
import { publicActionClass } from "./public-button-styles"

export function LandingContact({
  href,
  contentClassName = "",
}: {
  href: string
  contentClassName?: string
}) {
  return (
    <section
      id="contact"
      aria-labelledby="contact-heading"
      className={`${publicPaletteClass} relative isolate overflow-hidden bg-(--landing-midnight) text-white`}
    >
      <Image
        src="/auth/client-desk.webp"
        alt=""
        fill
        sizes="100vw"
        className="-z-20 object-cover object-[center_38%] opacity-65 mix-blend-luminosity"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-linear-to-r from-(--landing-midnight)/90 via-(--landing-action)/75 to-[#385e96]/65"
      />
      <div
        className={`${publicContentWidth} flex min-h-[clamp(14rem,16.4vw,21rem)] flex-wrap items-center justify-between gap-x-8 gap-y-6 py-10 ${contentClassName}`}
      >
        <h2
          id="contact-heading"
          data-scroll-reveal="heading"
          className="text-[clamp(2.5rem,4.4vw,5.5rem)] leading-[1.06] font-bold tracking-[-0.065em]"
        >
          <LandingRevealLine>Let&rsquo;s work</LandingRevealLine>{" "}
          <LandingRevealLine
            delay={80}
            className="text-(color:--landing-highlight)"
          >
            together.
          </LandingRevealLine>
        </h2>
        <Button
          asChild
          className={`${publicActionClass} min-h-11 shrink-0 border-white bg-white px-5 font-semibold text-(color:--landing-action) hover:text-white focus-visible:text-white`}
        >
          <Link href={href}>Start a project</Link>
        </Button>
      </div>
    </section>
  )
}
