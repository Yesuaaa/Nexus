"use client"

import Link from "next/link"
import { gsap } from "gsap"
import { useRef, type ReactNode } from "react"
import { ArrowLeft } from "lucide-react"

const servicesPath = "/explore/services"
const duration = 0.4
const navbarColor = "--services-hero-navbar-color"

function copyLayer(
  element: HTMLElement,
  overlay: HTMLElement,
  bounds: DOMRect,
) {
  const layer = document.createElement("div")
  const style = getComputedStyle(element)
  layer.textContent = element.textContent
  layer.dataset.servicesHeroMovingCopy = element.dataset.servicesHeroCopy
  Object.assign(layer.style, {
    position: "absolute",
    left: `${bounds.left}px`,
    top: `${bounds.top}px`,
    width: `${bounds.width}px`,
    color: style.color,
    fontFamily: style.fontFamily,
    fontSize: style.fontSize,
    fontWeight: style.fontWeight,
    letterSpacing: style.letterSpacing,
    lineHeight: style.lineHeight,
    textAlign: style.textAlign,
    textWrap: style.textWrap,
    overflowWrap: style.overflowWrap,
  })
  overlay.append(layer)
  return { layer, fontSize: parseFloat(style.fontSize) }
}

function startServicesHeroTransition(
  link: HTMLAnchorElement | null,
  back = false,
) {
  const root = document.documentElement
  const preference = window.matchMedia("(prefers-reduced-motion: reduce)")
  const origin = link?.closest<HTMLElement>(
    back ? "[data-services-hero-destination]" : "[data-services-hero-origin]",
  )
  const surface = origin?.querySelector<HTMLElement>(
    "[data-services-hero-surface]",
  )
  const navbar = document.querySelector<HTMLElement>(
    "[data-services-hero-navbar]",
  )
  if (
    !window.matchMedia("(min-width: 1025px)").matches ||
    !origin ||
    !surface ||
    !navbar ||
    preference.matches ||
    root.hasAttribute("data-services-hero-animating")
  )
    return

  const bounds = surface.getBoundingClientRect()
  if (bounds.width === 0 || bounds.height === 0) return

  const overlay = document.createElement("div")
  overlay.dataset.servicesHeroOverlay = ""
  overlay.setAttribute("aria-hidden", "true")
  overlay.inert = true
  const navbarBottom = navbar.getBoundingClientRect().bottom
  Object.assign(overlay.style, {
    position: "fixed",
    inset: "0",
    zIndex: "59",
    pointerEvents: "none",
    clipPath: `inset(${Math.max(0, navbarBottom)}px 0 0)`,
  })

  const panel = document.createElement("div")
  panel.dataset.servicesHeroMovingPanel = ""
  const surfaceStyle = getComputedStyle(surface)
  Object.assign(panel.style, {
    position: "absolute",
    left: `${bounds.left}px`,
    top: `${bounds.top}px`,
    width: `${bounds.width}px`,
    height: `${bounds.height}px`,
    backgroundColor: surfaceStyle.backgroundColor,
    border: surfaceStyle.border,
    borderRadius: surfaceStyle.borderRadius,
  })
  overlay.append(panel)

  // The fixed overlay sits above the page's stacking context, so reproduce the
  // navbar shadow above the expanding panel until the handoff is complete.
  const navbarShadow = document.createElement("div")
  Object.assign(navbarShadow.style, {
    position: "absolute",
    top: `${navbarBottom - 1}px`,
    left: "0",
    right: "0",
    height: "1px",
    zIndex: "1",
    boxShadow: "0 4px 16px rgb(7 15 31 / 6%)",
  })
  overlay.append(navbarShadow)

  const sourceCopy = Array.from(
    origin.querySelectorAll<HTMLElement>("[data-services-hero-copy]"),
    (element) => {
      const position = element.getBoundingClientRect()
      return { ...copyLayer(element, overlay, position), position }
    },
  )

  const lifecycle = new AbortController()
  const { signal } = lifecycle
  let handoff: gsap.core.Timeline | undefined
  let frame = 0
  const observer = new MutationObserver(() => {
    if (frame) return
    const destination = document.querySelector<HTMLElement>(
      back ? "[data-services-hero-origin]" : "[data-services-hero-destination]",
    )
    if (!destination) return
    observer.disconnect()
    // Let Next.js restore scroll before measuring the destination copy.
    frame = window.requestAnimationFrame(() => {
      if (!destination.isConnected) {
        cleanup()
        return
      }
      const arrival = gsap.timeline({
        defaults: { duration, ease: "power3.out" },
        onComplete: () => {
          const reveal = back
            ? document.querySelectorAll<HTMLElement>(
                '[data-services-hero-origin] [data-services-hero-return-reveal], [data-services-hero-origin] [data-services-hero-copy="description"], [data-projects-hero-origin] [data-projects-hero-return-copy]',
              )
            : []
          cleanup()
          if (reveal.length && !preference.matches) {
            const animation = gsap.fromTo(
              reveal,
              { opacity: 0, y: 20 },
              {
                opacity: 1,
                y: 0,
                duration: 0.6,
                ease: "power3.out",
                clearProps: "opacity,transform",
                onComplete: () =>
                  preference.removeEventListener("change", stopReveal),
              },
            )
            function stopReveal() {
              if (!preference.matches) return
              animation.progress(1)
            }
            preference.addEventListener("change", stopReveal)
          }
        },
      })
      handoff = arrival
      const targetSurface = destination.querySelector<HTMLElement>(
        "[data-services-hero-surface]",
      )
      const targetBounds = targetSurface?.getBoundingClientRect()
      if (
        !targetSurface ||
        !targetBounds ||
        !targetBounds.width ||
        !targetBounds.height
      ) {
        cleanup()
        return
      }
      arrival
        .to(
          panel,
          {
            x: back ? targetBounds.left - bounds.left : -bounds.left,
            y: back ? targetBounds.top - bounds.top : navbarBottom - bounds.top,
            scaleX: back
              ? targetBounds.width / bounds.width
              : root.clientWidth / bounds.width,
            scaleY: back
              ? targetBounds.height / bounds.height
              : window.innerHeight / bounds.height,
            transformOrigin: "top left",
            borderRadius: back
              ? getComputedStyle(targetSurface).borderRadius
              : 0,
            borderColor: back
              ? getComputedStyle(targetSurface).borderColor
              : "transparent",
          },
          0,
        )
        .to(root, { [navbarColor]: back ? "#f2f5f7" : "#ffffff" }, 0)
      const card = destination.querySelector<HTMLElement>(
        "[data-services-hero-card]",
      )
      if (card) {
        card
          .querySelectorAll<HTMLElement>("[data-services-hero-line]")
          .forEach((line) => {
            const position = line.getBoundingClientRect()
            const layer = document.createElement("div")
            Object.assign(layer.style, {
              position: "absolute",
              left: `${position.left}px`,
              top: `${position.top}px`,
              width: `${position.width}px`,
              height: `${position.height}px`,
              backgroundColor: getComputedStyle(line).backgroundColor,
            })
            overlay.insertBefore(layer, sourceCopy[0]?.layer ?? null)
          })
      }
      for (const source of sourceCopy) {
        const target = destination.querySelector<HTMLElement>(
          `[data-services-hero-copy="${source.layer.dataset.servicesHeroMovingCopy}"]`,
        )
        if (!target) continue

        const position = target.getBoundingClientRect()
        const incoming = copyLayer(target, overlay, position)
        if (source.layer.dataset.servicesHeroMovingCopy === "description") {
          if (back) {
            arrival.to(source.layer, { opacity: 0 }, 0)
            incoming.layer.remove()
            continue
          }
          arrival
            .to(source.layer, { opacity: 0 }, 0)
            .fromTo(
              incoming.layer,
              { y: 20, opacity: 0 },
              { y: 0, opacity: 1 },
              0,
            )
          continue
        }
        const x = position.left - source.position.left
        const y = position.top - source.position.top
        const scale = incoming.fontSize / source.fontSize
        arrival
          .to(
            source.layer,
            { x, y, scale, opacity: 0, transformOrigin: "top left" },
            0,
          )
          .fromTo(
            incoming.layer,
            {
              x: -x,
              y: -y,
              scale: 1 / scale,
              opacity: 0,
              transformOrigin: "top left",
            },
            { x: 0, y: 0, scale: 1, opacity: 1 },
            0,
          )
      }
      const scrollLink = destination.querySelector<HTMLElement>(
        "[data-services-hero-scroll]",
      )
      if (scrollLink) {
        const position = scrollLink.getBoundingClientRect()
        const incoming = scrollLink.cloneNode(true) as HTMLElement
        Object.assign(incoming.style, {
          position: "absolute",
          left: `${position.left}px`,
          top: `${position.top}px`,
          width: `${position.width}px`,
          height: `${position.height}px`,
          margin: "0",
        })
        overlay.append(incoming)
        arrival.fromTo(incoming, { y: 20, opacity: 0 }, { y: 0, opacity: 1 }, 0)
      }
      if (arrival.duration() === 0) cleanup()
    })
  })
  const timeout = window.setTimeout(cleanup, 3500)

  function cleanup() {
    window.clearTimeout(timeout)
    window.cancelAnimationFrame(frame)
    observer.disconnect()
    lifecycle.abort()
    handoff?.kill()
    overlay.remove()
    root.removeAttribute("data-services-hero-animating")
    root.removeAttribute("data-services-hero-returning")
    root.style.removeProperty(navbarColor)
  }

  window.addEventListener("resize", cleanup, { signal })
  window.addEventListener("pagehide", cleanup, { signal })
  window.addEventListener("popstate", cleanup, { signal })
  preference.addEventListener("change", cleanup, { signal })
  root.style.setProperty(navbarColor, getComputedStyle(navbar).backgroundColor)
  root.dataset.servicesHeroAnimating = ""
  if (back) root.dataset.servicesHeroReturning = ""
  document.body.append(overlay)
  observer.observe(document.body, { childList: true, subtree: true })
}

export function ServicesHeroLink({
  children,
  className,
}: {
  children: ReactNode
  className: string
}) {
  const link = useRef<HTMLAnchorElement>(null)

  return (
    <Link
      ref={link}
      href={servicesPath}
      prefetch
      data-services-hero-return-reveal
      className={className}
      onNavigate={() => startServicesHeroTransition(link.current)}
    >
      {children}
    </Link>
  )
}

export function ServicesHeroBackLink() {
  const link = useRef<HTMLAnchorElement>(null)
  return (
    <Link
      ref={link}
      href="/"
      prefetch
      className="relative z-10 mb-5 inline-flex items-center gap-2 text-xs text-(color:--landing-muted) hover:text-[#203f8c] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#203f8c]"
      onNavigate={() => startServicesHeroTransition(link.current, true)}
    >
      <ArrowLeft size={15} aria-hidden="true" />
      Go Back
    </Link>
  )
}
