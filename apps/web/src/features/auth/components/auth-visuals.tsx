import { useEffect, useState } from "react"
import { LandingHeroRings } from "@/features/landing/components/landing-hero-rings"
import { LandingRevealLine } from "@/features/landing/components/landing-reveal"
import { cn } from "@/lib/utils"
import type { AuthCopy } from "../content/auth-copy"
import { focusOutline } from "../styles/auth-styles"

const photos = [
  "/auth/client-desk.webp",
  "/landing/converyn-team-strategy.webp",
  "/auth/client-laptop.webp",
] as const
const desktopMedia = "(min-width: 850px)"
const transparentPixel =
  "data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs="

const staffRingCount = 52

export function StaffLoginArtwork() {
  return (
    <div
      aria-hidden="true"
      data-staff-login-artwork
      className="relative isolate hidden min-h-[min(30rem,70svh)] min-w-0 place-items-center overflow-hidden rounded-[clamp(1.625rem,2.1vw,2.5rem)] bg-[#12234d] bg-linear-35 from-[#1b3e86] via-[#12234d] to-[#294981] [container-type:size] min-[850px]:grid"
    >
      <div
        data-staff-login-rings
        className="pointer-events-none relative aspect-square w-[min(100cqh,94%)]"
      >
        {Array.from({ length: staffRingCount }, (_, index) => (
          <span
            key={index}
            className="absolute top-1/2 left-1/2 h-[62%] w-[86%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border-[clamp(1px,0.1vw,2px)] border-[#7bbcff]"
            style={{
              transform: `rotate(${(index * 360) / staffRingCount}deg) translateX(8%)`,
              opacity:
                0.28 + 0.34 * Math.sin((index * Math.PI) / staffRingCount),
            }}
          />
        ))}
      </div>
      <img
        src="/auth/exp-logo-white.svg"
        alt=""
        width={296}
        height={108}
        className="absolute top-1/2 left-1/2 w-[31%] -translate-x-1/2 -translate-y-1/2"
      />
    </div>
  )
}

export function ClientPhotoPanel({
  copy,
  initialPhoto,
}: {
  copy: AuthCopy
  initialPhoto: 0 | 1
}) {
  const [active, setActive] = useState<number>(initialPhoto)
  const [interacted, setInteracted] = useState(false)

  useEffect(() => {
    if (interacted) return
    const desktop = window.matchMedia(desktopMedia)
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)")
    let timer: ReturnType<typeof setInterval> | undefined

    function update() {
      clearInterval(timer)
      if (!desktop.matches || reduced.matches) return
      timer = setInterval(() => {
        if (document.visibilityState === "visible") {
          setActive((index) => (index + 1) % photos.length)
        }
      }, 6000)
    }

    update()
    desktop.addEventListener("change", update)
    reduced.addEventListener("change", update)
    return () => {
      clearInterval(timer)
      desktop.removeEventListener("change", update)
      reduced.removeEventListener("change", update)
    }
  }, [interacted])

  return (
    <aside
      className="sticky top-(--auth-gutter) isolate hidden h-[calc(100svh-2*var(--auth-gutter))] min-h-[30rem] min-w-0 flex-col justify-end gap-[clamp(1.5rem,8vh,5.5rem)] self-start overflow-hidden rounded-[clamp(1.625rem,2.1vw,2.5rem)] bg-[#12234d] px-[clamp(2rem,4.4vw,5.25rem)] pb-[clamp(2rem,7.5vh,4.75rem)] text-white min-[850px]:flex"
      aria-label={copy.community}
      onPointerEnter={() => setInteracted(true)}
      onFocus={() => setInteracted(true)}
    >
      {photos.map((src, index) => (
        <picture
          key={src}
          className={cn(
            "absolute inset-0 -z-20 transition-opacity duration-700 motion-reduce:transition-none",
            index === active ? "opacity-100" : "opacity-0",
          )}
        >
          <source media={desktopMedia} srcSet={src} />
          <img
            alt=""
            src={transparentPixel}
            className="size-full object-cover object-center"
            fetchPriority={index === initialPhoto ? "high" : "low"}
          />
        </picture>
      ))}
      <div
        data-client-photo-overlay
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-linear-145 from-[#203f8c]/40 via-[#253f8c]/65 to-[#101c3a]/95"
      />

      <div>
        <LandingHeroRings className="mb-[clamp(1.5rem,2.7vw,3rem)] aspect-[2.8] w-[clamp(7.5rem,11vw,13.25rem)] [--landing-action:white] [--landing-highlight:#65cfff] [&_[data-hero-ring]]:border-[clamp(1.5px,0.15vw,3px)]" />
        <div className="grid">
          {copy.clientPhotoHeadlines.map(([title, accent], index) => (
            <h2
              key={title}
              aria-hidden={index !== active}
              data-hero-reveal={index === active ? true : undefined}
              className={cn(
                "col-start-1 row-start-1 text-[clamp(2rem,4.9vw,5.875rem)] leading-[1.04] font-bold tracking-[-0.065em] transition-opacity duration-200 motion-reduce:transition-none",
                index === active ? "opacity-100" : "opacity-0",
              )}
            >
              <span className="block">
                <LandingRevealLine delay={70}>{title}</LandingRevealLine>
              </span>{" "}
              <span className="block text-[#a7e1ff]">
                <LandingRevealLine delay={150}>{accent}</LandingRevealLine>
              </span>
            </h2>
          ))}
        </div>
      </div>
      <div
        className="flex w-fit gap-1"
        role="group"
        aria-label={copy.choosePhoto}
      >
        {photos.map((src, index) => (
          <button
            key={src}
            type="button"
            className={cn(
              "grid h-8 cursor-pointer place-items-center rounded-sm",
              focusOutline,
            )}
            aria-label={copy.showPhoto + " " + (index + 1)}
            aria-current={index === active ? "true" : undefined}
            onClick={() => {
              setInteracted(true)
              setActive(index)
            }}
          >
            <span
              aria-hidden="true"
              className={cn(
                "h-1 rounded-full transition-[width,background-color] duration-300 motion-reduce:transition-none",
                index === active ? "w-14 bg-white" : "w-8 bg-white/50",
              )}
            />
          </button>
        ))}
      </div>
    </aside>
  )
}
