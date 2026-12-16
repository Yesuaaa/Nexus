import { useCallback, useId, useLayoutEffect, useRef, useState } from "react"
import { gsap } from "gsap"
import { ConverynLogoReveal } from "./converyn-logo-reveal"

type ConverynPageLoaderProps = {
  onExited: () => void
  ariaLabel?: string
}

export function ConverynPageLoader({
  onExited,
  ariaLabel = "Loading EXP Digital Solutions",
}: ConverynPageLoaderProps) {
  const overlayRef = useRef<HTMLDivElement>(null)
  const logoRef = useRef<HTMLDivElement>(null)
  const revealRef = useRef<SVGGElement>(null)
  const maskId = useId()
  const onExitedRef = useRef(onExited)
  const [sequenceComplete, setSequenceComplete] = useState(false)

  useLayoutEffect(() => {
    onExitedRef.current = onExited
  }, [onExited])

  const finishReveal = useCallback(() => setSequenceComplete(true), [])

  useLayoutEffect(() => {
    const overlay = overlayRef.current
    const logo = logoRef.current
    const reveal = revealRef.current
    if (!sequenceComplete || !overlay || !logo || !reveal) return
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches
    if (reducedMotion) {
      onExitedRef.current()
      return
    }
    const progress = { value: 0 }
    const animation = gsap.timeline({
      delay: 0.06,
      onComplete: () => onExitedRef.current(),
    })
    animation.to(logo, { opacity: 0, duration: 0.22, ease: "power2.out" })
    animation.to(progress, {
      value: 1,
      duration: 0.8,
      ease: "power2.inOut",
      onUpdate: () => {
        const diagonal = Math.hypot(overlay.clientWidth, overlay.clientHeight)
        reveal.setAttribute(
          "stroke-width",
          String(progress.value * diagonal * 2),
        )
      },
    })
    return () => {
      animation.kill()
    }
  }, [sequenceComplete])

  return (
    <div
      ref={overlayRef}
      role="status"
      aria-live="polite"
      aria-label={ariaLabel}
      className="fixed inset-0 z-[100] touch-none overflow-hidden overscroll-none"
    >
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 size-full"
      >
        <defs>
          <mask id={maskId} x="0" y="0" width="100%" height="100%">
            <rect width="100%" height="100%" fill="white" />
            <g ref={revealRef} data-x-reveal stroke="black" strokeWidth="0">
              <line x1="0" y1="0" x2="100%" y2="100%" />
              <line x1="100%" y1="0" x2="0" y2="100%" />
            </g>
          </mask>
        </defs>
      </svg>
      <div
        className="absolute inset-0 flex items-center justify-center bg-white"
        style={{ maskImage: `url(#${maskId})` }}
      >
        <div ref={logoRef}>
          <ConverynLogoReveal onComplete={finishReveal} />
        </div>
      </div>
    </div>
  )
}
