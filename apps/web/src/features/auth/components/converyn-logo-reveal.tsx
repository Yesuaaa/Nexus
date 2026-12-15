"use client"

import {
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type Ref,
} from "react"
import { gsap } from "gsap"
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin"

gsap.registerPlugin(DrawSVGPlugin)

export type ConverynLogoRevealHandle = { replay: () => void }

export function ConverynLogoReveal({
  ref,
  onComplete,
}: {
  ref?: Ref<ConverynLogoRevealHandle>
  onComplete?: () => void
}) {
  const logoRef = useRef<SVGSVGElement>(null)
  const timelineRef = useRef<gsap.core.Timeline | null>(null)
  const completeRef = useRef(onComplete)
  const id = useId()

  useLayoutEffect(() => {
    completeRef.current = onComplete
  }, [onComplete])
  useImperativeHandle(
    ref,
    () => ({ replay: () => timelineRef.current?.restart() }),
    [],
  )

  useLayoutEffect(() => {
    const logo = logoRef.current
    if (!logo) return
    const context = gsap.context(() => {
      const paths = logo.querySelectorAll("[data-draw]")
      const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches
      gsap.set(paths, { drawSVG: reducedMotion ? "100%" : "0%", opacity: 1 })
      const timeline = gsap.timeline({
        defaults: { ease: "power2.inOut" },
        onComplete: () => completeRef.current?.(),
      })
      if (!reducedMotion)
        timeline.to(paths, { drawSVG: "100%", duration: 0.62, stagger: 0.045 })
      timeline.to({}, { duration: 0.8 })
      timelineRef.current = timeline
    }, logo)
    return () => {
      timelineRef.current = null
      context.revert()
    }
  }, [])

  return (
    <svg
      ref={logoRef}
      data-logo-fill
      viewBox="0 0 176 64"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="EXP"
      className="relative left-[6px] block h-[72px] w-[198px] max-w-[80vw] overflow-visible"
    >
      <defs>
        <linearGradient
          id={`${id}-accent`}
          gradientUnits="userSpaceOnUse"
          x1="87.9"
          y1="26.7"
          x2="87.9"
          y2="60.4"
        >
          <stop offset="0%" stopColor="#32E2F5" />
          <stop offset="48%" stopColor="#2C91B7" />
          <stop offset="100%" stopColor="#34306E" />
        </linearGradient>
      </defs>

      {/* The source mark uses three floating bars rather than a stemmed E. */}
      <g fill="none" stroke="#262626" strokeLinecap="butt" strokeWidth="7.4">
        <path data-draw opacity="0" d="M4 7 H50" />
        <path data-draw opacity="0" d="M4 32 H50" />
        <path data-draw opacity="0" d="M4 57 H50" />
      </g>

      <defs>
        <mask
          id={`${id}-x-left-reveal`}
          maskUnits="userSpaceOnUse"
          x="54"
          y="-4"
          width="32"
          height="34"
        >
          <path
            data-draw
            opacity="0"
            d="M61 1.5 L79 25.5"
            fill="none"
            stroke="white"
            strokeLinecap="square"
            strokeWidth="14"
          />
        </mask>
        <mask
          id={`${id}-x-right-reveal`}
          maskUnits="userSpaceOnUse"
          x="92"
          y="-4"
          width="32"
          height="34"
        >
          <path
            data-draw
            opacity="0"
            d="M116 1.5 L98 25.5"
            fill="none"
            stroke="white"
            strokeLinecap="square"
            strokeWidth="14"
          />
        </mask>
        <mask
          id={`${id}-x-outer-ribbon-reveal`}
          maskUnits="userSpaceOnUse"
          x="52"
          y="21"
          width="72"
          height="44"
        >
          <path
            data-draw
            opacity="0"
            d="M60.3 60.4 L87.9 28.6 L115.5 60.4"
            fill="none"
            stroke="white"
            strokeLinecap="square"
            strokeLinejoin="miter"
            strokeWidth="8"
          />
        </mask>
        <mask
          id={`${id}-x-inner-ribbon-reveal`}
          maskUnits="userSpaceOnUse"
          x="59"
          y="26"
          width="58"
          height="39"
        >
          <path
            data-draw
            opacity="0"
            d="M66.5 60.4 L87.9 35.1 L109.3 60.4"
            fill="none"
            stroke="white"
            strokeLinecap="square"
            strokeLinejoin="miter"
            strokeWidth="8"
          />
        </mask>
        <mask
          id={`${id}-p-reveal`}
          maskUnits="userSpaceOnUse"
          x="120"
          y="-1"
          width="58"
          height="67"
        >
          <path
            data-draw
            opacity="0"
            d="M130 7 H151.5 C161.5 7 167.8 14.2 167.8 23.5 C167.8 32.8 161.5 40 151.5 40 H130 V56.3"
            fill="none"
            stroke="white"
            strokeLinecap="square"
            strokeLinejoin="round"
            strokeWidth="12"
          />
        </mask>
      </defs>

      {/* The upper X arms taper to the pointed ends in the source mark. */}
      <g fill="#262626">
        <path
          d="M58.5 3.3 H69 L81 18 L76 23.8 Z"
          mask={`url(#${id}-x-left-reveal)`}
        />
        <path
          d="M108 3.3 H118 L100.8 23.8 L95.8 18 Z"
          mask={`url(#${id}-x-right-reveal)`}
        />
      </g>

      {/* Custom ribbon silhouettes preserve the sharp tips and white channel. */}
      <g fill={`url(#${id}-accent)`}>
        <path
          d="M57.8 60.4 L87.9 26.7 L118 60.4 H113 L87.9 30.5 L62.8 60.4 Z"
          mask={`url(#${id}-x-outer-ribbon-reveal)`}
        />
        <path
          d="M64.2 60.4 L87.9 31.8 L111.6 60.4 H107 L87.9 38.3 L68.8 60.4 Z"
          mask={`url(#${id}-x-inner-ribbon-reveal)`}
        />
      </g>

      {/* A single silhouette keeps the P rail, bowl, and square foot exact. */}
      <path
        d="M125.7 3.3 H151.7 C163.2 3.3 171.9 12.1 171.9 23.5 C171.9 34.9 163.2 43.8 151.7 43.8 H134.5 V60.4 H125.7 V36.2 H151.1 C158.6 36.2 163.6 30.8 163.6 23.5 C163.6 16.3 158.6 10.7 151.1 10.7 H125.7 Z"
        fill="#262626"
        mask={`url(#${id}-p-reveal)`}
      />
    </svg>
  )
}
