import { useEffect, useState } from "react"
import { cn } from "@/lib/utils"
import type { AuthCopy } from "../content/auth-copy"
import type { AuthMode } from "../model/types"
import { focusOutline } from "../styles/auth-styles"

const photos = [
  "/auth/client-desk.webp",
  "/auth/client-camera.webp",
  "/auth/client-laptop.webp",
] as const
const desktopMedia = "(min-width: 850px)"
const transparentPixel =
  "data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs="

export function ClientPhotoPanel({
  copy,
  mode,
}: {
  copy: AuthCopy
  mode: AuthMode
}) {
  const [active, setActive] = useState(0)
  const [interacted, setInteracted] = useState(false)
  const { title, description } = copy.clientPhotoHero[mode]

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
      className="sticky top-0 isolate hidden h-svh min-h-80 min-w-0 flex-col justify-center self-start overflow-hidden rounded-r-[26px] bg-[#12234d] text-white min-[850px]:flex"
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
            fetchPriority={index === 0 ? "high" : "low"}
          />
        </picture>
      ))}
      <div
        data-client-photo-overlay
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-linear-110 from-[#12234d]/90 via-[#203f8c]/75 to-[#2f63ad]/50"
      />

      <div className="px-[clamp(36px,6vw,94px)] py-16">
        <h2 className="text-[clamp(32px,3.8vw,64px)] leading-[1.02] font-bold tracking-[-0.05em]">
          {title.map((line, index) => (
            <span
              key={line}
              className={cn("block", index === 1 && "text-[#a7e1ff]")}
            >
              {line}
            </span>
          ))}
        </h2>
        <p className="mt-5 max-w-[44ch] text-sm leading-relaxed text-[#edf4ff] lg:text-base">
          {description}
        </p>
      </div>
      <div
        className="absolute right-7 bottom-7 flex"
        role="group"
        aria-label={copy.choosePhoto}
      >
        {photos.map((src, index) => (
          <button
            key={src}
            type="button"
            className={cn(
              "grid size-8 cursor-pointer place-items-center rounded-full",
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
                "size-2.5 rounded-full",
                index === active ? "bg-white" : "bg-white/60",
              )}
            />
          </button>
        ))}
      </div>
    </aside>
  )
}
