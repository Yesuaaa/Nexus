"use client"

import Image from "next/image"
import { Play } from "lucide-react"
import { useEffect, useRef, useState } from "react"

const showreel = "/landing/exp-stop-the-scroll-web.mp4"
const poster = "/landing/exp-stop-the-scroll-poster.webp"

export function LandingShowreel() {
  const player = useRef<HTMLVideoElement>(null)
  const [started, setStarted] = useState(false)
  const [playbackFailed, setPlaybackFailed] = useState(false)

  useEffect(() => {
    if (started) player.current?.focus()
  }, [started])

  async function playShowreel() {
    const video = player.current
    if (!video) return

    setPlaybackFailed(false)
    if (video.error) video.load()
    try {
      await video.play()
      setStarted(true)
    } catch {
      setPlaybackFailed(true)
    }
  }

  return (
    <figure
      aria-label="EXP showreel"
      className="relative isolate mt-[clamp(2.25rem,4vw,4.5rem)] aspect-[1.55] overflow-hidden rounded-[clamp(1rem,1.65vw,1.625rem)] bg-(--landing-midnight) text-white sm:aspect-[2.58]"
    >
      <div data-showreel-image className="absolute inset-0">
        <video
          ref={player}
          aria-label="EXP showreel video"
          poster={poster}
          controls
          playsInline
          preload="none"
          className={`absolute inset-0 size-full object-contain ${started ? "" : "invisible [@media(scripting:none)]:visible"}`}
        >
          <source src={showreel} type="video/mp4" />
          <a href={showreel}>Watch the EXP showreel</a>
        </video>
        {!started && (
          <Image
            src={poster}
            alt=""
            fill
            loading="eager"
            unoptimized
            className="object-cover [@media(scripting:none)]:hidden"
          />
        )}
      </div>

      {!started && (
        <button
          type="button"
          aria-label="Play showreel"
          aria-describedby="showreel-duration"
          onClick={() => void playShowreel()}
          className="group absolute inset-0 grid size-full cursor-pointer place-items-center bg-linear-to-t from-(--landing-midnight)/85 via-transparent via-40% to-transparent text-white focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white [@media(scripting:none)]:hidden"
        >
          <span
            aria-hidden="true"
            className="grid size-[clamp(3.5rem,6.7vw,6.625rem)] place-items-center rounded-full border border-white/75 bg-black/25 backdrop-blur-[6px] transition-colors group-hover:bg-black/45 motion-reduce:transition-none"
          >
            <Play className="ms-1 size-[27%] fill-current stroke-none" />
          </span>
          <span className="absolute inset-x-4 bottom-4 flex justify-between gap-4 text-xs font-semibold sm:inset-x-8 sm:bottom-7 sm:text-sm">
            <span>Play showreel</span>
            <span id="showreel-duration" className="tabular-nums">
              00:30
            </span>
          </span>
        </button>
      )}
      {playbackFailed && (
        <p
          role="status"
          className="pointer-events-none absolute inset-x-4 bottom-10 text-center text-sm font-semibold text-white sm:bottom-14"
        >
          The showreel couldn’t play. Try again.
        </p>
      )}
    </figure>
  )
}
